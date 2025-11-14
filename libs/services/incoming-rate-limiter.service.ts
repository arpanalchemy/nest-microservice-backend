import { Injectable, Logger } from '@nestjs/common';
import { Redis } from 'ioredis';
import { InjectRedis } from '@nestjs-modules/ioredis';

export interface IncomingRateLimitConfig {
  windowMs: number;        // Time window in milliseconds
  maxRequests: number;     // Maximum requests per window
  skipSuccessfulRequests?: boolean;
  skipFailedRequests?: boolean;
  keyGenerator?: (req: any) => string;
}

export interface TenantTier {
  name: string;
  maxRequestsPerMinute: number;
  maxRequestsPerHour: number;
  maxRequestsPerDay: number;
  maxConcurrentRequests: number;
  burstLimit: number;      // Burst requests allowed
}

export interface EndpointLimits {
  [endpoint: string]: {
    windowMs: number;
    maxRequests: number;
    tier?: 'strict' | 'normal' | 'lenient';
  };
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetTime: number;
  retryAfter?: number;
  headers: {
    'X-RateLimit-Limit': string;
    'X-RateLimit-Remaining': string;
    'X-RateLimit-Reset': string;
    'Retry-After'?: string;
  };
}

@Injectable()
export class IncomingRateLimiterService {
  private readonly logger = new Logger(IncomingRateLimiterService.name);
  
  // Simple rate limiting - no tiers, just endpoint-specific limits

  // Endpoint-specific limits
  private readonly endpointLimits: EndpointLimits = {
    '/api/auth/login': { windowMs: 60000, maxRequests: 5, tier: 'strict' },
    '/api/auth/register': { windowMs: 60000, maxRequests: 3, tier: 'strict' },
    '/api/auth/forgot-password': { windowMs: 300000, maxRequests: 3, tier: 'strict' },
    '/api/auth/reset-password': { windowMs: 300000, maxRequests: 3, tier: 'strict' },
    '/api/discovery/scan': { windowMs: 60000, maxRequests: 10, tier: 'normal' },
    '/api/tenant': { windowMs: 60000, maxRequests: 20, tier: 'normal' },
    '/api/user': { windowMs: 60000, maxRequests: 100, tier: 'lenient' },
    '/api/saas-apps': { windowMs: 60000, maxRequests: 50, tier: 'normal' },
    '/api/invitations': { windowMs: 60000, maxRequests: 30, tier: 'normal' }
  };

  // Simple global limits for all users
  private readonly globalLimits = {
    maxRequestsPerMinute: 100,
    maxConcurrentRequests: 10
  };

  constructor(@InjectRedis() private readonly redis: Redis) {}

  /**
   * Check if request is allowed for endpoint-specific rate limiting
   */
  async checkEndpointRateLimit(
    endpoint: string,
    ip: string,
    customLimit?: { maxRequests: number; windowMs: number }
  ): Promise<RateLimitResult> {
    // Use custom limit if provided (from decorator), otherwise use endpoint default
    const windowMs = customLimit?.windowMs || this.endpointLimits[endpoint]?.windowMs || 60000;
    const maxRequests = customLimit?.maxRequests || this.endpointLimits[endpoint]?.maxRequests || this.globalLimits.maxRequestsPerMinute;
    
    const key = this.generateEndpointKey(ip, endpoint, windowMs);
    const current = await this.getCurrentRequests(key, windowMs);
    
    const remaining = Math.max(0, maxRequests - current);
    const resetTime = Date.now() + windowMs;
    
    if (current >= maxRequests) {
      const retryAfter = Math.ceil(windowMs / 1000);
      return {
        allowed: false,
        remaining: 0,
        resetTime,
        retryAfter,
        headers: {
          'X-RateLimit-Limit': maxRequests.toString(),
          'X-RateLimit-Remaining': '0',
          'X-RateLimit-Reset': Math.ceil(resetTime / 1000).toString(),
          'Retry-After': retryAfter.toString()
        }
      };
    }

    // Increment counter
    await this.incrementRequest(key, windowMs);
    
    return {
      allowed: true,
      remaining,
      resetTime,
      headers: {
        'X-RateLimit-Limit': maxRequests.toString(),
        'X-RateLimit-Remaining': remaining.toString(),
        'X-RateLimit-Reset': Math.ceil(resetTime / 1000).toString()
      }
    };
  }

  /**
   * Check concurrent request limits
   */
  async checkConcurrentLimit(ip: string): Promise<boolean> {
    const key = `concurrent:ip:${ip}`;
    const current = await this.redis.get(key);
    
    if (current && parseInt(current) >= this.globalLimits.maxConcurrentRequests) {
      return false;
    }
    
    // Increment concurrent counter
    await this.redis.incr(key);
    await this.redis.expire(key, 300); // 5 minutes expiry
    
    return true;
  }

  /**
   * Release concurrent request slot
   */
  async releaseConcurrentSlot(ip: string): Promise<void> {
    const key = `concurrent:ip:${ip}`;
    await this.redis.decr(key);
  }

  /**
   * Get current request count for a key
   */
  private async getCurrentRequests(key: string, windowMs: number): Promise<number> {
    const current = await this.redis.get(key);
    return current ? parseInt(current) : 0;
  }

  /**
   * Increment request counter with sliding window
   */
  private async incrementRequest(key: string, windowMs: number): Promise<void> {
    const now = Date.now();
    const windowStart = now - (now % windowMs);
    
    await this.redis.multi()
      .incr(key)
      .expire(key, Math.ceil(windowMs / 1000))
      .exec();
  }

  /**
   * Generate Redis key for endpoint-based rate limiting
   */
  private generateEndpointKey(ip: string, endpoint: string, windowMs: number): string {
    const windowStart = Math.floor(Date.now() / windowMs);
    return `rate_limit:${ip}:${endpoint}:${windowStart}`;
  }

  /**
   * Get endpoint-specific limits
   */
  getEndpointLimit(endpoint: string): EndpointLimits[string] | undefined {
    return this.endpointLimits[endpoint];
  }

  /**
   * Get all endpoint limits
   */
  getAllEndpointLimits(): EndpointLimits {
    return this.endpointLimits;
  }

  /**
   * Reset rate limit for a specific IP (admin function)
   */
  async resetRateLimit(ip: string, endpoint?: string): Promise<void> {
    const pattern = endpoint 
      ? `rate_limit:${ip}:${endpoint}:*`
      : `rate_limit:${ip}:*`;
    
    const keys = await this.redis.keys(pattern);
    if (keys.length > 0) {
      await this.redis.del(...keys);
    }
  }

  /**
   * Get rate limit statistics for monitoring
   */
  async getRateLimitStats(): Promise<{
    totalRateLimitKeys: number;
    totalConcurrentRequests: number;
  }> {
    const rateLimitKeys = await this.redis.keys('rate_limit:*');
    const concurrentKeys = await this.redis.keys('concurrent:ip:*');
    
    let totalConcurrentRequests = 0;
    
    if (concurrentKeys.length > 0) {
      const values = await this.redis.mget(...concurrentKeys);
      totalConcurrentRequests = values.reduce((sum, val) => sum + (parseInt(val || '0') || 0), 0);
    }
    
    return {
      totalRateLimitKeys: rateLimitKeys.length,
      totalConcurrentRequests
    };
  }
}
