import { Injectable, Logger } from '@nestjs/common';
import axios, { AxiosInstance, AxiosRequestConfig, AxiosResponse } from 'axios';
import { RateLimiter } from './rate-limiter.service';
import { MonitoringService } from './monitoring.service';

export interface RetryConfig {
  maxRetries: number;
  baseDelay: number;
  maxDelay: number;
  jitter: boolean;
}

export interface TimeoutConfig {
  connectTimeout: number;
  tlsTimeout: number;
  readTimeout: number;
}

export interface HttpClientConfig {
  timeouts: TimeoutConfig;
  retry: RetryConfig;
  rateLimiter?: RateLimiter;
}

export interface RequestOptions extends AxiosRequestConfig {
  skipRetry?: boolean;
  skipRateLimit?: boolean;
  vendor?: string;
  rateLimiter?: RateLimiter;
}

@Injectable()
export class HttpClientService {
  private readonly logger = new Logger(HttpClientService.name);
  private readonly defaultConfig: HttpClientConfig;

  constructor(private monitoringService?: MonitoringService) {
    this.defaultConfig = {
      timeouts: {
        connectTimeout: 2000, // 2s
        tlsTimeout: 3000,     // 3s
        readTimeout: 8000     // 8s for high-volume endpoints
      },
      retry: {
        maxRetries: 3,
        baseDelay: 500,
        maxDelay: 30000,
        jitter: true
      }
    };
  }

  /**
   * Create an axios instance with configured timeouts
   */
  createAxiosInstance(config?: Partial<HttpClientConfig>): AxiosInstance {
    const mergedConfig = { ...this.defaultConfig, ...config };
    
    return axios.create({
      timeout: mergedConfig.timeouts.readTimeout,
      headers: {
        'User-Agent': 'SSPM-Backend/1.0',
        'Accept': 'application/json',
        'Content-Type': 'application/json'
      }
    });
  }

  /**
   * Make an HTTP request with retry logic, rate limiting, and timeouts
   */
  async request<T = any>(
    config: AxiosRequestConfig,
    options: RequestOptions = {}
  ): Promise<AxiosResponse<T>> {
    const { skipRetry = false, skipRateLimit = false, vendor, ...axiosConfig } = options;
    const mergedConfig = { ...config, ...axiosConfig };

    // Apply rate limiting if configured
    if (!skipRateLimit && options.rateLimiter) {
      await options.rateLimiter.acquire();
    }

    // Apply retry logic if enabled
    if (!skipRetry) {
      return this.executeWithRetry(mergedConfig, 1, options);
    }

    return this.executeRequest(mergedConfig);
  }

  /**
   * Execute request with exponential backoff retry logic
   */
  private async executeWithRetry<T = any>(
    config: AxiosRequestConfig,
    attempt: number = 1,
    options: RequestOptions = {}
  ): Promise<AxiosResponse<T>> {
    try {
      return await this.executeRequest<T>(config);
    } catch (error) {
      // Don't retry on client errors (4xx except 429)
      if (this.shouldNotRetry(error, attempt)) {
        throw error;
      }

      if (attempt >= this.defaultConfig.retry.maxRetries) {
        this.logger.error(`Max retries (${this.defaultConfig.retry.maxRetries}) exceeded`, {
          url: config.url,
          method: config.method,
          error: error.message
        });
        throw error;
      }

      const delay = this.calculateBackoffDelay(attempt);
      const reason = this.getRetryReason(error);
      
      // Record retry attempt
      if (this.monitoringService) {
        this.monitoringService.recordRetry(
          options.vendor || 'unknown',
          attempt,
          delay,
          false, // We don't know if it will succeed yet
          reason
        );
      }
      
      this.logger.warn(`Request failed, retrying in ${delay}ms (attempt ${attempt}/${this.defaultConfig.retry.maxRetries})`, {
        url: config.url,
        method: config.method,
        error: error.message,
        status: error.response?.status,
        reason
      });

      await this.sleep(delay);
      return this.executeWithRetry<T>(config, attempt + 1, options);
    }
  }

  /**
   * Execute the actual HTTP request
   */
  private async executeRequest<T = any>(config: AxiosRequestConfig): Promise<AxiosResponse<T>> {
    const axiosInstance = this.createAxiosInstance();
    return axiosInstance.request<T>(config);
  }

  /**
   * Determine if we should not retry based on error type and attempt count
   */
  private shouldNotRetry(error: any, attempt: number): boolean {
    // Don't retry if we've exceeded max attempts
    if (attempt >= this.defaultConfig.retry.maxRetries) {
      return true;
    }

    // Don't retry on client errors (4xx) except 429 (rate limit)
    if (error.response?.status >= 400 && error.response?.status < 500) {
      return error.response.status !== 429;
    }

    // Don't retry on certain error types
    if (error.code === 'ENOTFOUND' || error.code === 'ECONNREFUSED') {
      return true;
    }

    return false;
  }

  /**
   * Calculate exponential backoff delay with jitter
   */
  private calculateBackoffDelay(attempt: number): number {
    const { baseDelay, maxDelay, jitter } = this.defaultConfig.retry;
    
    // Exponential backoff: base * 2^attempt
    let delay = baseDelay * Math.pow(2, attempt - 1);
    
    // Apply jitter: add random(0..baseDelay)
    if (jitter) {
      delay += Math.random() * baseDelay;
    }
    
    // Cap at maxDelay
    return Math.min(delay, maxDelay);
  }

  /**
   * Sleep for specified milliseconds
   */
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Convenience method for GET requests
   */
  async get<T = any>(url: string, options: RequestOptions = {}): Promise<AxiosResponse<T>> {
    return this.request<T>({ method: 'GET', url }, options);
  }

  /**
   * Convenience method for POST requests
   */
  async post<T = any>(url: string, data?: any, options: RequestOptions = {}): Promise<AxiosResponse<T>> {
    return this.request<T>({ method: 'POST', url, data }, options);
  }

  /**
   * Convenience method for PUT requests
   */
  async put<T = any>(url: string, data?: any, options: RequestOptions = {}): Promise<AxiosResponse<T>> {
    return this.request<T>({ method: 'PUT', url, data }, options);
  }

  /**
   * Convenience method for DELETE requests
   */
  async delete<T = any>(url: string, options: RequestOptions = {}): Promise<AxiosResponse<T>> {
    return this.request<T>({ method: 'DELETE', url }, options);
  }

  /**
   * Get retry reason from error
   */
  private getRetryReason(error: any): string {
    if (error.response?.status === 429) {
      return 'rate_limit';
    } else if (error.response?.status >= 500) {
      return 'server_error';
    } else if (error.code === 'ECONNRESET' || error.code === 'ETIMEDOUT') {
      return 'network_error';
    } else if (error.code === 'ENOTFOUND') {
      return 'dns_error';
    }
    return 'unknown';
  }

  /**
   * Record successful HTTP request
   */
  private recordSuccess(vendor: string, responseTime: number, tenantId?: string): void {
    if (this.monitoringService) {
      this.monitoringService.recordHttpRequest(vendor, responseTime, tenantId);
    }
  }
}
