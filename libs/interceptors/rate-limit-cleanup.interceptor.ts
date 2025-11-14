import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { Request } from 'express';
import { IncomingRateLimiterService } from '../services/incoming-rate-limiter.service';
import { IncomingRateLimitGuard } from '../guards/incoming-rate-limit.guard';


@Injectable()
export class RateLimitCleanupInterceptor implements NestInterceptor {
  private readonly logger = new Logger(RateLimitCleanupInterceptor.name);

  constructor(
    private readonly rateLimiter: IncomingRateLimiterService
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const request = context.switchToHttp().getRequest<Request>();
    
    return next.handle().pipe(
      tap({
        next: () => {
          // Release concurrent request slot on successful completion
          this.releaseConcurrentSlot(request);
        },
        error: (error) => {
          // Release concurrent request slot on error
          this.releaseConcurrentSlot(request);
          
          // Log rate limiting related errors
          if (error.status === 429) {
            this.logger.warn(
              `Rate limit exceeded for request: ${request.method} ${request.path}`,
              {
                ip: this.getClientIp(request),
                tenantId: (request as any).user?.tenantId || 'anonymous',
                error: error.message
              }
            );
          }
        }
      })
    );
  }

  /**
   * Release concurrent request slot
   */
  private releaseConcurrentSlot(request: Request): void {
    try {
      IncomingRateLimitGuard.releaseConcurrentSlot(request, this.rateLimiter);
    } catch (error) {
      this.logger.error('Error releasing concurrent slot:', error);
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
}
