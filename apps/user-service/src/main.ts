import 'reflect-metadata';
import 'dotenv/config';
import * as crypto from 'crypto';
import { NestFactory } from '@nestjs/core';
import { Transport } from '@nestjs/microservices';
import { join } from 'path';
import { AppModule } from './app.module';
import { GrpcExceptionFilter } from '../../../libs/filters/grpc-exception.filter';

// Ensure crypto is available globally
if (!global.crypto) {
  (global as any).crypto = crypto;
}

async function bootstrap() {
  const app = await NestFactory.createMicroservice(AppModule, {
    transport: Transport.GRPC,
    options: {
      package: process.env.USER_SERVICE_PKG,
      protoPath: join(__dirname, '../../../libs/proto/user.proto'),
      url: process.env.USER_SERVICE_URL,
    },
  });

  // Use custom exception filter
  app.useGlobalFilters(
    new GrpcExceptionFilter(String(process.env.USER_SERVICE_PKG)),
  );

  await app.listen();

  const serviceUrl = process.env.USER_SERVICE_URL || 'localhost:50051';
  console.log('\n🚀 ============================================');
  console.log('🚀 User Service (gRPC) is running!');
  console.log('🚀 ============================================');
  console.log(`📍 gRPC Endpoint: ${serviceUrl}`);
  console.log(`📍 Package: ${process.env.USER_SERVICE_PKG || 'user'}`);
  console.log(`📍 Environment: ${process.env.NODE_ENV || 'development'}`);
  console.log('🚀 ============================================\n');
}
bootstrap();
