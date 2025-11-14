// Trigger image rebuild: dummy change for CI/CD test
import 'reflect-metadata';
import 'ts-node/register';
import 'dotenv/config';
import * as crypto from 'crypto';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe, RequestMethod } from '@nestjs/common';
import { GlobalExceptionFilter } from './filters/global-exception.filter';
import { ThrottlerExceptionFilter } from './filters/throttler-exception.filter';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { TransformInterceptor } from '@libs/interceptors/transform.interceptor';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { Logger } from '@nestjs/common';

// Ensure crypto is available globally for NestJS Schedule module
if (!global.crypto) {
  (global as any).crypto = crypto;
}

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  logger.log('Starting bootstrap process...');
  const port = process.env.PORT ? parseInt(process.env.PORT) : 3000;
  logger.log(`Creating NestJS application on port ${port}...`);

  try {
    const app = await NestFactory.create(AppModule, {
      logger: ['error', 'warn', 'log', 'debug', 'verbose'],
    });
    logger.log('NestJS application created successfully');

    // Security headers
    app.use(
      helmet({
        contentSecurityPolicy: {
          directives: {
            defaultSrc: ["'self'"],
            styleSrc: ["'self'", "'unsafe-inline'"],
            scriptSrc: ["'self'"],
            imgSrc: ["'self'", 'data:', 'https:'],
          },
        },
        crossOriginEmbedderPolicy: false, // Disable for Swagger UI compatibility
      }),
    );

    app.use(cookieParser());

    // CORS configuration from environment
    const corsOrigins = process.env.CORS_ORIGINS
      ? process.env.CORS_ORIGINS.split(',').map((origin) => origin.trim())
      : [
          'https://staging.d2gbs2lz0yzeev.amplifyapp.com',
          'http://localhost:5173',
          'http://localhost:3000',
          'https://staging.ashva.io',
        ];

    app.enableCors({
      origin: corsOrigins,
      credentials: true,
      methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    });

    // Set global prefix with exclusions for docs
    app.setGlobalPrefix('api', {
      exclude: [
        { path: 'docs', method: RequestMethod.GET },
        { path: 'docs/(.*)', method: RequestMethod.GET },
      ],
    });

    // Global filters
    app.useGlobalFilters(
      new GlobalExceptionFilter(),
      new ThrottlerExceptionFilter(),
    );

    // Global interceptors
    app.useGlobalInterceptors(new TransformInterceptor());

    // Global validation pipe for DTO validation
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: false,
        transform: true,
      }),
    );

    // Swagger configuration
    const config = new DocumentBuilder()
      .setTitle('NestJS Microservice API Gateway')
      .setDescription('The API Gateway documentation')
      .setVersion('1.0')
      .addBearerAuth()
      .build();
    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('api', app, document);

    logger.log('Starting HTTP server...');
    await app.listen(port);

    logger.log('🚀 API Gateway is running!');
    logger.log('🚀 ============================================');
    logger.log(`📍 HTTP Server: http://localhost:${port}`);
    logger.log(`📍 API Base URL: http://localhost:${port}/api`);
    logger.log(`📍 Health Check: http://localhost:${port}/health`);
    logger.log(`📍 API Docs: http://localhost:${port}/api`);
    logger.log(`📍 Environment: ${process.env.NODE_ENV || 'development'}`);
  } catch (error) {
    logger.error('Failed to start application', error);
    logger.error('Error stack:', error.stack);
    process.exit(1);
  }
}

const logger = new Logger('Process');

process.on('unhandledRejection', (reason, promise) => {
  logger.error(`Unhandled Rejection at: ${promise}, reason: ${reason}`);
});

process.on('uncaughtException', (error) => {
  logger.error(`Uncaught Exception: ${error.message}`, error.stack);
  process.exit(1);
});

bootstrap();
