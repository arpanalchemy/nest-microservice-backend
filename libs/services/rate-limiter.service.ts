import { Injectable, Logger } from '@nestjs/common';

export interface RateLimitConfig {
  maxTokens: number;
  refillRate: number; // tokens per second
  maxConcurrency: number;
}

export interface VendorLimits {
  [vendor: string]: RateLimitConfig;
}

export interface TenantLimits {
  maxConcurrentScans: number;
  maxRequestsPerSecond: number;
}

@Injectable()
export class RateLimiter {
  private readonly logger = new Logger(RateLimiter.name);
  private tokens: number;
  private lastRefill: number;
  private readonly maxTokens: number;
  private readonly refillRate: number;
  private readonly maxConcurrency: number;
  private activeRequests: number = 0;
  private readonly requestQueue: Array<() => void> = [];

  constructor(config: RateLimitConfig) {
    this.maxTokens = config.maxTokens;
    this.refillRate = config.refillRate;
    this.maxConcurrency = config.maxConcurrency;
    this.tokens = config.maxTokens;
    this.lastRefill = Date.now();
  }

  /**
   * Acquire a token for making a request
   */
  async acquire(): Promise<void> {
    // Wait for concurrency slot
    await this.waitForConcurrencySlot();
    
    // Wait for rate limit token
    await this.waitForToken();
    
    // Increment active requests
    this.activeRequests++;
  }

  /**
   * Release a token after request completion
   */
  release(): void {
    this.activeRequests = Math.max(0, this.activeRequests - 1);
    
    // Process next queued request
    if (this.requestQueue.length > 0) {
      const nextRequest = this.requestQueue.shift();
      if (nextRequest) {
        nextRequest();
      }
    }
  }

  /**
   * Wait for an available concurrency slot
   */
  private async waitForConcurrencySlot(): Promise<void> {
    if (this.activeRequests < this.maxConcurrency) {
      return;
    }

    return new Promise<void>((resolve) => {
      this.requestQueue.push(resolve);
    });
  }

  /**
   * Wait for a rate limit token
   */
  private async waitForToken(): Promise<void> {
    this.refill();
    
    if (this.tokens > 0) {
      this.tokens--;
      return;
    }

    // Calculate wait time for next token
    const waitTime = 1000 / this.refillRate;
    await this.sleep(waitTime);
    
    // Recursively wait for token
    return this.waitForToken();
  }

  /**
   * Refill tokens based on time elapsed
   */
  private refill(): void {
    const now = Date.now();
    const timePassed = (now - this.lastRefill) / 1000; // Convert to seconds
    const tokensToAdd = timePassed * this.refillRate;
    
    this.tokens = Math.min(this.maxTokens, this.tokens + tokensToAdd);
    this.lastRefill = now;
  }

  /**
   * Sleep for specified milliseconds
   */
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Get current status
   */
  getStatus() {
    return {
      tokens: this.tokens,
      maxTokens: this.maxTokens,
      activeRequests: this.activeRequests,
      maxConcurrency: this.maxConcurrency,
      queuedRequests: this.requestQueue.length
    };
  }
}

@Injectable()
export class VendorRateLimiterService {
  private readonly logger = new Logger(VendorRateLimiterService.name);
  private readonly rateLimiters: Map<string, RateLimiter> = new Map();
  private readonly defaultLimits: VendorLimits;

  constructor() {
    this.defaultLimits = {
      github: {
        maxTokens: 100,
        refillRate: 100 / 60, // 100 requests per minute
        maxConcurrency: 10
      },
      workday: {
        maxTokens: 30,
        refillRate: 30 / 60, // 30 requests per minute
        maxConcurrency: 5
      },
      hibp: {
        maxTokens: 10,
        refillRate: 10 / 60, // 10 requests per minute
        maxConcurrency: 3
      },
      dehased: {
        maxTokens: 10,
        refillRate: 10 / 60, // 10 requests per minute
        maxConcurrency: 3
      },
      cognito: {
        maxTokens: 200,
        refillRate: 200 / 60, // 200 requests per minute
        maxConcurrency: 15
      },
      dns: {
        maxTokens: 500,
        refillRate: 500 / 60, // 500 requests per minute
        maxConcurrency: 20
      }
    };

    // Initialize rate limiters for all vendors
    this.initializeRateLimiters();
  }

  /**
   * Get rate limiter for a specific vendor
   */
  getRateLimiter(vendor: string): RateLimiter {
    const limiter = this.rateLimiters.get(vendor);
    if (!limiter) {
      this.logger.warn(`No rate limiter found for vendor: ${vendor}, using default`);
      return this.createDefaultRateLimiter();
    }
    return limiter;
  }

  /**
   * Acquire permission to make a request to a vendor
   */
  async acquire(vendor: string): Promise<void> {
    const limiter = this.getRateLimiter(vendor);
    await limiter.acquire();
  }

  /**
   * Release permission after request completion
   */
  release(vendor: string): void {
    const limiter = this.rateLimiters.get(vendor);
    if (limiter) {
      limiter.release();
    }
  }

  /**
   * Get status of all rate limiters
   */
  getAllStatus() {
    const status: Record<string, any> = {};
    for (const [vendor, limiter] of this.rateLimiters) {
      status[vendor] = limiter.getStatus();
    }
    return status;
  }

  /**
   * Initialize rate limiters for all vendors
   */
  private initializeRateLimiters(): void {
    for (const [vendor, config] of Object.entries(this.defaultLimits)) {
      const limiter = new RateLimiter(config);
      this.rateLimiters.set(vendor, limiter);
      this.logger.log(`Initialized rate limiter for ${vendor}: ${config.maxTokens} tokens, ${config.refillRate}/s, ${config.maxConcurrency} concurrency`);
    }
  }

  /**
   * Create a default rate limiter for unknown vendors
   */
  private createDefaultRateLimiter(): RateLimiter {
    return new RateLimiter({
      maxTokens: 50,
      refillRate: 50 / 60,
      maxConcurrency: 5
    });
  }
}

@Injectable()
export class TenantRateLimiterService {
  private readonly logger = new Logger(TenantRateLimiterService.name);
  private readonly tenantLimits: Map<string, TenantLimits> = new Map();
  private readonly defaultTenantLimits: TenantLimits = {
    maxConcurrentScans: 5,
    maxRequestsPerSecond: 10
  };

  /**
   * Get tenant limits (with defaults)
   */
  getTenantLimits(tenantId: string): TenantLimits {
    return this.tenantLimits.get(tenantId) || this.defaultTenantLimits;
  }

  /**
   * Set custom limits for a tenant
   */
  setTenantLimits(tenantId: string, limits: Partial<TenantLimits>): void {
    const currentLimits = this.getTenantLimits(tenantId);
    const newLimits = { ...currentLimits, ...limits };
    this.tenantLimits.set(tenantId, newLimits);
    this.logger.log(`Updated limits for tenant ${tenantId}:`, newLimits);
  }

  /**
   * Check if tenant can make a request
   */
  async canMakeRequest(tenantId: string): Promise<boolean> {
    const limits = this.getTenantLimits(tenantId);
    // This would integrate with your existing request tracking
    // For now, return true - implement based on your needs
    return true;
  }

  /**
   * Get all tenant limits
   */
  getAllTenantLimits(): Record<string, TenantLimits> {
    const result: Record<string, TenantLimits> = {};
    for (const [tenantId, limits] of this.tenantLimits) {
      result[tenantId] = limits;
    }
    return result;
  }
}
