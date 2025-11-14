import {
  Injectable,
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { Reflector } from '@nestjs/core';
import { IncomingRateLimiterService, RateLimitResult } from '../services/incoming-rate-limiter.service';
import { RATE_LIMIT_KEY } from '../decorators/rate-limit.decorator';

// Extend Express Request type to include rate limiting properties
declare global {
  namespace Express {
    interface Request {
      _rateLimitIp?: string;
    }
  }
}

export interface RateLimitOptions {
  skipSuccessfulRequests?: boolean;
  skipFailedRequests?: boolean;
  skipIf?: (req: Request) => boolean;
  message?: string;
  maxRequests?: number;
  windowMs?: number;
}

@Injectable()
export class IncomingRateLimitGuard implements CanActivate {
  private readonly logger = new Logger(IncomingRateLimitGuard.name);

  constructor(
    private readonly rateLimiter: IncomingRateLimiterService,
    private readonly reflector: Reflector
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const response = context.switchToHttp().getResponse<Response>();
    
    // Get rate limit options from decorator metadata
    const rateLimitOptions = this.reflector.get<RateLimitOptions>(RATE_LIMIT_KEY, context.getHandler());
    
    // Skip if no rate limiting is configured
    if (!rateLimitOptions) {
      return true;
    }
    
    // Skip if explicitly disabled
    if (rateLimitOptions.skipIf && rateLimitOptions.skipIf(request)) {
      return true;
    }

    try {
      const endpoint = this.getEndpoint(request);
      const ip = this.getClientIp(request);
      
      // Extract custom limit from decorator
      const customLimit = rateLimitOptions.maxRequests && rateLimitOptions.windowMs ? {
        maxRequests: rateLimitOptions.maxRequests,
        windowMs: rateLimitOptions.windowMs
      } : undefined;
      
      // Check endpoint rate limit
      const rateLimitResult = await this.rateLimiter.checkEndpointRateLimit(
        endpoint,
        ip,
        customLimit
      );
      
      // Set rate limit headers
      Object.entries(rateLimitResult.headers).forEach(([key, value]) => {
        response.setHeader(key, value);
      });
      
      if (!rateLimitResult.allowed) {
        const message = rateLimitOptions.message || 'Rate limit exceeded. Please try again later.';
        
        this.logger.warn(
          `Rate limit exceeded for ip:${ip} on ${endpoint}`,
          {
            ip,
            endpoint,
            remaining: rateLimitResult.remaining,
            retryAfter: rateLimitResult.retryAfter
          }
        );
        
        throw new HttpException(
          {
            status: 'error',
            message,
            retryAfter: rateLimitResult.retryAfter,
            timestamp: new Date().toISOString(),
          },
          HttpStatus.TOO_MANY_REQUESTS
        );
      }
      
      // Check concurrent request limits
      const concurrentAllowed = await this.rateLimiter.checkConcurrentLimit(ip);
      
      if (!concurrentAllowed) {
        this.logger.warn(
          `Concurrent request limit exceeded for ip:${ip}`,
          { ip, endpoint }
        );
        
        throw new HttpException(
          {
            status: 'error',
            message: 'Too many concurrent requests. Please try again later.',
            timestamp: new Date().toISOString(),
          },
          HttpStatus.TOO_MANY_REQUESTS
        );
      }
      
      // Store IP for cleanup after request completion
      request['_rateLimitIp'] = ip;
      
      return true;
      
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      
      this.logger.error('Rate limiting error:', error);
      
      // In case of rate limiter error, allow the request but log the issue
      return true;
    }
  }


  /**
   * Get client IP address
   */
  private getClientIp(request: Request): string {
    const forwarded = request.headers['x-forwarded-for'] as string;
    if (forwarded) {
      return forwarded.split(',')[0].trim();
    }
    
    const realIp = request.headers['x-real-ip'] as string;
    if (realIp) {
      return realIp;
    }
    
    return request.connection.remoteAddress || request.ip || 'unknown';
  }

  /**
   * Get endpoint path for rate limiting
   */
  private getEndpoint(request: Request): string {
    const baseUrl = request.baseUrl || '';
    const path = request.path || '';
    return `${baseUrl}${path}`.toLowerCase();
  }

  /**
   * Release concurrent request slot (call this after request completion)
   */
  static async releaseConcurrentSlot(
    request: Request,
    rateLimiter: IncomingRateLimiterService
  ): Promise<void> {
    const ip = request['_rateLimitIp'];
    
    if (ip) {
      await rateLimiter.releaseConcurrentSlot(ip);
    }
  }
}
