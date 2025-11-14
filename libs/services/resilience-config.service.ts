import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface ResilienceConfig {
  httpClient: {
    timeouts: {
      connect: number;
      tls: number;
      read: number;
    };
    retry: {
      maxRetries: number;
      baseDelay: number;
      maxDelay: number;
      jitter: boolean;
    };
  };
  rateLimiting: {
    vendors: {
      github: { maxTokens: number; refillRate: number; maxConcurrency: number };
      workday: { maxTokens: number; refillRate: number; maxConcurrency: number };
      hibp: { maxTokens: number; refillRate: number; maxConcurrency: number };
      dehased: { maxTokens: number; refillRate: number; maxConcurrency: number };
      cognito: { maxTokens: number; refillRate: number; maxConcurrency: number };
      dns: { maxTokens: number; refillRate: number; maxConcurrency: number };
    };
    tenant: {
      defaultMaxConcurrentScans: number;
      defaultMaxRequestsPerSecond: number;
    };
  };
}

@Injectable()
export class ResilienceConfigService {
  private readonly config: ResilienceConfig;

  constructor(private configService: ConfigService) {
    this.config = {
      httpClient: {
        timeouts: {
          connect: this.configService.get<number>('HTTP_CONNECT_TIMEOUT', 2000),
          tls: this.configService.get<number>('HTTP_TLS_TIMEOUT', 3000),
          read: this.configService.get<number>('HTTP_READ_TIMEOUT', 8000),
        },
        retry: {
          maxRetries: this.configService.get<number>('HTTP_MAX_RETRIES', 3),
          baseDelay: this.configService.get<number>('HTTP_BASE_DELAY', 500),
          maxDelay: this.configService.get<number>('HTTP_MAX_DELAY', 30000),
          jitter: this.configService.get<boolean>('HTTP_JITTER', true),
        },
      },
      rateLimiting: {
        vendors: {
          github: {
            maxTokens: this.configService.get<number>('GITHUB_RATE_LIMIT', 100),
            refillRate: this.configService.get<number>('GITHUB_REFILL_RATE', 100 / 60),
            maxConcurrency: this.configService.get<number>('GITHUB_MAX_CONCURRENCY', 10),
          },
          workday: {
            maxTokens: this.configService.get<number>('WORKDAY_RATE_LIMIT', 30),
            refillRate: this.configService.get<number>('WORKDAY_REFILL_RATE', 30 / 60),
            maxConcurrency: this.configService.get<number>('WORKDAY_MAX_CONCURRENCY', 5),
          },
          hibp: {
            maxTokens: this.configService.get<number>('HIBP_RATE_LIMIT', 10),
            refillRate: this.configService.get<number>('HIBP_REFILL_RATE', 10 / 60),
            maxConcurrency: this.configService.get<number>('HIBP_MAX_CONCURRENCY', 3),
          },
          dehased: {
            maxTokens: this.configService.get<number>('DEHASED_RATE_LIMIT', 10),
            refillRate: this.configService.get<number>('DEHASED_REFILL_RATE', 10 / 60),
            maxConcurrency: this.configService.get<number>('DEHASED_MAX_CONCURRENCY', 3),
          },
          cognito: {
            maxTokens: this.configService.get<number>('COGNITO_RATE_LIMIT', 200),
            refillRate: this.configService.get<number>('COGNITO_REFILL_RATE', 200 / 60),
            maxConcurrency: this.configService.get<number>('COGNITO_MAX_CONCURRENCY', 15),
          },
          dns: {
            maxTokens: this.configService.get<number>('DNS_RATE_LIMIT', 500),
            refillRate: this.configService.get<number>('DNS_REFILL_RATE', 500 / 60),
            maxConcurrency: this.configService.get<number>('DNS_MAX_CONCURRENCY', 20),
          },
        },
        tenant: {
          defaultMaxConcurrentScans: this.configService.get<number>('TENANT_MAX_CONCURRENT_SCANS', 5),
          defaultMaxRequestsPerSecond: this.configService.get<number>('TENANT_MAX_REQUESTS_PER_SECOND', 10),
        },
      },
    };
  }

  getConfig(): ResilienceConfig {
    return this.config;
  }

  getHttpClientConfig() {
    return this.config.httpClient;
  }

  getRateLimitingConfig() {
    return this.config.rateLimiting;
  }

  getVendorConfig(vendor: string) {
    const vendorConfig = this.config.rateLimiting.vendors[vendor as keyof typeof this.config.rateLimiting.vendors];
    if (!vendorConfig) {
      // Return default configuration for unknown vendors
      return {
        maxTokens: 50,
        refillRate: 50 / 60,
        maxConcurrency: 5
      };
    }
    return vendorConfig;
  }

  getTenantConfig() {
    return this.config.rateLimiting.tenant;
  }
}
