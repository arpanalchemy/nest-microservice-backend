import { SetMetadata } from '@nestjs/common';
import { RateLimitOptions } from '../guards/incoming-rate-limit.guard';

export const RATE_LIMIT_KEY = 'rate_limit';

/**
 * Decorator to apply rate limiting to endpoints
 */
export const RateLimit = (options?: RateLimitOptions) => SetMetadata(RATE_LIMIT_KEY, options);

/**
 * Skip rate limiting for this endpoint
 */
export const SkipRateLimit = () => SetMetadata(RATE_LIMIT_KEY, { skip: true });

/**
 * Apply strict rate limiting (for sensitive endpoints like login)
 */
export const StrictRateLimit = (maxRequests: number = 5, windowMs: number = 60000) =>
  SetMetadata(RATE_LIMIT_KEY, {
    strict: true,
    maxRequests,
    windowMs,
    message: 'Too many attempts. Please try again later.'
  });

/**
 * Apply lenient rate limiting (for general endpoints)
 */
export const LenientRateLimit = (maxRequests: number = 100, windowMs: number = 60000) =>
  SetMetadata(RATE_LIMIT_KEY, {
    lenient: true,
    maxRequests,
    windowMs
  });

/**
 * Apply custom rate limiting configuration
 */
export const CustomRateLimit = (config: {
  maxRequests: number;
  windowMs: number;
  message?: string;
  skipSuccessfulRequests?: boolean;
  skipFailedRequests?: boolean;
}) =>
  SetMetadata(RATE_LIMIT_KEY, {
    custom: true,
    ...config
  });
