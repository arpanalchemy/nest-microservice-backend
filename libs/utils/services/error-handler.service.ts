import { Injectable, Logger } from '@nestjs/common';
import { GrpcBaseException, ResourceInternalException } from '@libs/exceptions/grpc-base.exception';

@Injectable()
export class ErrorHandlerService {
  private readonly logger = new Logger(ErrorHandlerService.name);

  handle(error: any, moduleName: string, methodName: string) {
    if (error instanceof GrpcBaseException) {
      return error;
    }
    this.logger.error(`Error in ${methodName}:`, error);
    return new ResourceInternalException(
      `Failed to process request: ${error.message}`,
      moduleName,
    );
  }
}

// Utility function for non-injectable contexts
export function handleServiceError(error: any, moduleName: string, methodName: string) {
  if (error instanceof GrpcBaseException) {
    throw error;
  }
  // Replace with your preferred logger if needed
  // eslint-disable-next-line no-console
  console.error(`Error in ${methodName}:`, error);
  throw new ResourceInternalException(
    `Failed to process request: ${error.message}`,
    moduleName,
  );
} 