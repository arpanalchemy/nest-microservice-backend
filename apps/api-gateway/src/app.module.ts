import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller';
import { UserModule } from './modules/user/user.module';
import { TenantModule } from './modules/tenant/tenant.module';
import { Tenant } from './modules/tenant/tenant.entity';
import { UserTenantMap } from './modules/user-tenant-map/user-tenant-map.entity';
import { join } from 'path';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { IncomingRateLimiterService } from '@libs/services/incoming-rate-limiter.service';
import { IncomingRateLimitGuard } from '@libs/guards/incoming-rate-limit.guard';
import { RateLimitCleanupInterceptor } from '@libs/interceptors/rate-limit-cleanup.interceptor';
import { AuthModule } from './modules/auth/auth.module';
import { RbacModule } from './modules/rbac/rbac.module';
import { UtilsModule } from './modules/utils/utils.module';
import { RedisModule } from '@nestjs-modules/ioredis';
import { CognitoModule } from './modules/cognito/cognito.module';
import { UserTenantMapModule } from './modules/user-tenant-map/user-tenant-map.module';
import { InvitationModule } from './modules/invitation/invitation.module';
import { Invitation } from '@libs/entity/invitation.entity';
import { PasswordResetModule } from './modules/password-reset/password-reset.module';
import { PasswordReset } from './modules/password-reset/password-reset.entity';
import { DocsModule } from './modules/docs/docs.module';
import { ProductModule } from './modules/product/product.module';

@Module({
  imports: [
    // Global configuration
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: join(__dirname, './../../../.env'),
      cache: true,
      expandVariables: true,
    }),

    // todo: uncomment this when we have a proper rate limiting configuration
    // // Rate limiting configuration
    // ThrottlerModule.forRoot([
    //   {
    //     ttl: parseInt(process.env.THROTTLE_TTL || '60000'),
    //     limit: parseInt(process.env.THROTTLE_LIMIT || '10'),
    //   },
    // ]),

    TypeOrmModule.forRoot({
      name: 'central_db',
      type: 'postgres',
      host: process.env.POSTGRES_HOST,
      port: process.env.POSTGRES_PORT
        ? parseInt(process.env.POSTGRES_PORT)
        : 5432,
      username: process.env.POSTGRES_USER,
      password: process.env.POSTGRES_PASSWORD,
      database: process.env.POSTGRES_DB,
      ssl: false,
      entities: [Tenant, UserTenantMap, Invitation, PasswordReset],
      synchronize: false,
    }),

    // Redis connection
    RedisModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        type: 'single',
        url: `redis://${process.env.REDIS_HOST}:${process.env.REDIS_PORT}`,
      }),
    }),

    UtilsModule,
    AuthModule,
    RbacModule,
    UserModule,
    TenantModule,
    CognitoModule,
    UserTenantMapModule,
    InvitationModule,
    PasswordResetModule,
    ProductModule,
    DocsModule,
  ],
  controllers: [AppController],
  providers: [
    // Incoming rate limiting services
    IncomingRateLimiterService,

    // Global rate limit guard
    {
      provide: APP_GUARD,
      useClass: IncomingRateLimitGuard,
    },

    // Global rate limit cleanup interceptor
    {
      provide: APP_INTERCEPTOR,
      useClass: RateLimitCleanupInterceptor,
    },
  ],
})
export class AppModule {
  constructor() {
    console.log('this is log from app module (api-gateway)');
  }
}
