import { Injectable, Logger } from '@nestjs/common';

export interface RetryMetrics {
  totalAttempts: number;
  successfulRetries: number;
  failedRetries: number;
  averageDelay: number;
  maxDelay: number;
  retryReasons: Record<string, number>;
}

export interface RateLimitMetrics {
  totalRequests: number;
  rateLimitedRequests: number;
  averageWaitTime: number;
  maxWaitTime: number;
  queueLength: number;
  activeRequests: number;
}

export interface VendorMetrics {
  [vendor: string]: {
    retry: RetryMetrics;
    rateLimit: RateLimitMetrics;
  };
}

export interface TenantMetrics {
  [tenantId: string]: {
    concurrentScans: number;
    requestsPerSecond: number;
    totalRequests: number;
  };
}

@Injectable()
export class MonitoringService {
  private readonly logger = new Logger(MonitoringService.name);
  private vendorMetrics: VendorMetrics = {};
  private tenantMetrics: TenantMetrics = {};
  private globalMetrics = {
    totalHttpRequests: 0,
    totalRetries: 0,
    totalRateLimitedRequests: 0,
    averageResponseTime: 0,
    errorRate: 0
  };

  constructor() {
    // Initialize metrics for all vendors
    this.initializeVendorMetrics();
  }

  /**
   * Record a retry attempt
   */
  recordRetry(vendor: string, attempt: number, delay: number, success: boolean, reason: string): void {
    if (!this.vendorMetrics[vendor]) {
      this.vendorMetrics[vendor] = {
        retry: this.createEmptyRetryMetrics(),
        rateLimit: this.createEmptyRateLimitMetrics()
      };
    }

    const metrics = this.vendorMetrics[vendor].retry;
    metrics.totalAttempts++;
    metrics.averageDelay = (metrics.averageDelay * (metrics.totalAttempts - 1) + delay) / metrics.totalAttempts;
    metrics.maxDelay = Math.max(metrics.maxDelay, delay);
    metrics.retryReasons[reason] = (metrics.retryReasons[reason] || 0) + 1;

    if (success) {
      metrics.successfulRetries++;
    } else {
      metrics.failedRetries++;
    }

    this.globalMetrics.totalRetries++;
    this.logger.debug(`Retry recorded for ${vendor}: attempt ${attempt}, delay ${delay}ms, success: ${success}, reason: ${reason}`);
  }

  /**
   * Record a rate limit event
   */
  recordRateLimit(vendor: string, waitTime: number, queueLength: number, activeRequests: number): void {
    if (!this.vendorMetrics[vendor]) {
      this.vendorMetrics[vendor] = {
        retry: this.createEmptyRetryMetrics(),
        rateLimit: this.createEmptyRateLimitMetrics()
      };
    }

    const metrics = this.vendorMetrics[vendor].rateLimit;
    metrics.totalRequests++;
    metrics.rateLimitedRequests++;
    metrics.averageWaitTime = (metrics.averageWaitTime * (metrics.totalRequests - 1) + waitTime) / metrics.totalRequests;
    metrics.maxWaitTime = Math.max(metrics.maxWaitTime, waitTime);
    metrics.queueLength = queueLength;
    metrics.activeRequests = activeRequests;

    this.globalMetrics.totalRateLimitedRequests++;
    this.logger.debug(`Rate limit recorded for ${vendor}: wait ${waitTime}ms, queue: ${queueLength}, active: ${activeRequests}`);
  }

  /**
   * Record a successful HTTP request
   */
  recordHttpRequest(vendor: string, responseTime: number, tenantId?: string): void {
    if (!this.vendorMetrics[vendor]) {
      this.vendorMetrics[vendor] = {
        retry: this.createEmptyRetryMetrics(),
        rateLimit: this.createEmptyRateLimitMetrics()
      };
    }

    const metrics = this.vendorMetrics[vendor].rateLimit;
    metrics.totalRequests++;
    metrics.averageWaitTime = (metrics.averageWaitTime * (metrics.totalRequests - 1) + responseTime) / metrics.totalRequests;
    metrics.maxWaitTime = Math.max(metrics.maxWaitTime, responseTime);

    this.globalMetrics.totalHttpRequests++;
    this.globalMetrics.averageResponseTime = (this.globalMetrics.averageResponseTime * (this.globalMetrics.totalHttpRequests - 1) + responseTime) / this.globalMetrics.totalHttpRequests;

    if (tenantId) {
      this.recordTenantRequest(tenantId);
    }

    this.logger.debug(`HTTP request recorded for ${vendor}: response time ${responseTime}ms`);
  }

  /**
   * Record tenant-specific metrics
   */
  recordTenantRequest(tenantId: string): void {
    if (!this.tenantMetrics[tenantId]) {
      this.tenantMetrics[tenantId] = {
        concurrentScans: 0,
        requestsPerSecond: 0,
        totalRequests: 0
      };
    }

    this.tenantMetrics[tenantId].totalRequests++;
    this.logger.debug(`Tenant request recorded for ${tenantId}: total ${this.tenantMetrics[tenantId].totalRequests}`);
  }

  /**
   * Update tenant concurrent scans
   */
  updateTenantConcurrentScans(tenantId: string, count: number): void {
    if (!this.tenantMetrics[tenantId]) {
      this.tenantMetrics[tenantId] = {
        concurrentScans: 0,
        requestsPerSecond: 0,
        totalRequests: 0
      };
    }

    this.tenantMetrics[tenantId].concurrentScans = count;
    this.logger.debug(`Tenant concurrent scans updated for ${tenantId}: ${count}`);
  }

  /**
   * Get metrics for a specific vendor
   */
  getVendorMetrics(vendor: string) {
    return this.vendorMetrics[vendor] || {
      retry: this.createEmptyRetryMetrics(),
      rateLimit: this.createEmptyRateLimitMetrics()
    };
  }

  /**
   * Get metrics for a specific tenant
   */
  getTenantMetrics(tenantId: string) {
    return this.tenantMetrics[tenantId] || {
      concurrentScans: 0,
      requestsPerSecond: 0,
      totalRequests: 0
    };
  }

  /**
   * Get all vendor metrics
   */
  getAllVendorMetrics(): VendorMetrics {
    return { ...this.vendorMetrics };
  }

  /**
   * Get all tenant metrics
   */
  getAllTenantMetrics(): TenantMetrics {
    return { ...this.tenantMetrics };
  }

  /**
   * Get global metrics
   */
  getGlobalMetrics() {
    return { ...this.globalMetrics };
  }

  /**
   * Get comprehensive metrics summary
   */
  getMetricsSummary() {
    return {
      global: this.getGlobalMetrics(),
      vendors: this.getAllVendorMetrics(),
      tenants: this.getAllTenantMetrics(),
      timestamp: new Date().toISOString()
    };
  }

  /**
   * Reset all metrics
   */
  resetMetrics(): void {
    this.vendorMetrics = {};
    this.tenantMetrics = {};
    this.globalMetrics = {
      totalHttpRequests: 0,
      totalRetries: 0,
      totalRateLimitedRequests: 0,
      averageResponseTime: 0,
      errorRate: 0
    };
    this.initializeVendorMetrics();
    this.logger.log('All metrics have been reset');
  }

  /**
   * Initialize empty retry metrics
   */
  private createEmptyRetryMetrics(): RetryMetrics {
    return {
      totalAttempts: 0,
      successfulRetries: 0,
      failedRetries: 0,
      averageDelay: 0,
      maxDelay: 0,
      retryReasons: {}
    };
  }

  /**
   * Initialize empty rate limit metrics
   */
  private createEmptyRateLimitMetrics(): RateLimitMetrics {
    return {
      totalRequests: 0,
      rateLimitedRequests: 0,
      averageWaitTime: 0,
      maxWaitTime: 0,
      queueLength: 0,
      activeRequests: 0
    };
  }

  /**
   * Initialize metrics for all known vendors
   */
  private initializeVendorMetrics(): void {
    const vendors = ['github', 'workday', 'hibp', 'dehased', 'cognito', 'dns'];
    for (const vendor of vendors) {
      this.vendorMetrics[vendor] = {
        retry: this.createEmptyRetryMetrics(),
        rateLimit: this.createEmptyRateLimitMetrics()
      };
    }
  }

  /**
   * Log metrics summary periodically
   */
  logMetricsSummary(): void {
    const summary = this.getMetricsSummary();
    this.logger.log('Metrics Summary:', JSON.stringify(summary, null, 2));
  }
}
