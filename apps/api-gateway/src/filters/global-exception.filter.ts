import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Response } from 'express';
import { ApiErrorResponse } from '@libs/interfaces/response.interface';

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  catch(exception: any, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest();
    const error = exception.getError?.() || exception;

    // Check if response has already been sent
    if (response.headersSent) {
      return;
    }

    // console.log('error--->', error.response)

    const errorResponse: ApiErrorResponse = {
      status: 'error',
      message: 'Internal server error',
      timestamp: new Date().toISOString(),
      path: request.url,
    };

    // Check if it's an RPC exception
    if (
      error &&
      typeof error === 'object' &&
      'code' in error &&
      'message' in error
    ) {
      // Handle validation errors
      if (error.code === 3) {
        let details = {};
        try {
          details = JSON.parse(error.details);
        } catch (err) {
          errorResponse.message = error.details;
        }

        return response.status(HttpStatus.BAD_REQUEST).json({
          ...errorResponse,
          ...details,
          stack:
            process.env.NODE_ENV === 'development' ? error.stack : undefined,
        });
      }

      // Handle other RPC errors
      const status = this.getHttpStatus(error.code);
      try {
        const details = JSON.parse(error.details);
        return response.status(status).json({
          ...errorResponse,
          ...details,
          stack:
            process.env.NODE_ENV === 'development' ? error.stack : undefined,
        });
      } catch {
        return response.status(status).json({
          ...errorResponse,
          message: error.details,
          stack:
            process.env.NODE_ENV === 'development' ? error.stack : undefined,
        });
      }
    }

    let message: string;
    if (Array.isArray(error.response?.message))
      message = error.response.message.join(', ');
    else
      message =
        error.response?.message || error.message || 'Internal Server Error';

    // Handle HTTP exceptions
    return response
      .status(error.status || HttpStatus.INTERNAL_SERVER_ERROR)
      .json({
        ...errorResponse,
        message,
        stack: process.env.NODE_ENV === 'development' ? error.stack : undefined,
      });
  }

  private getHttpStatus(code: number): number {
    switch (code) {
      case 3: // Validation error
        return HttpStatus.BAD_REQUEST;
      case 5: // Not found
        return HttpStatus.NOT_FOUND;
      case 7: // Permission denied
        return HttpStatus.FORBIDDEN;
      case 16: // Unauthenticated
        return HttpStatus.UNAUTHORIZED;
      default:
        return HttpStatus.INTERNAL_SERVER_ERROR;
    }
  }
}
