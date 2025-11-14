import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { verify } from 'jsonwebtoken';
import { Request } from 'express';
import jwkToPem from 'jwk-to-pem';
import axios from 'axios';
import { TokenRevocationService } from '../../modules/utils/token.revocation.service';
import { UserTenantMapService } from '../../modules/user-tenant-map/user-tenant-map.service';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from '../../decorators/public.decorator';
import { UserService } from '../../modules/user/user.service';

// Extend Express Request type
declare global {
  namespace Express {
    interface Request {
      user?: any;
    }
  }
}

@Injectable()
export class JwtGuard implements CanActivate {
  private cognitoIssuer: string | null = null;
  private jwks: any[] = [];
  private jwksLoaded: boolean = false;
  private cognitoEnabled: boolean = false;
  private readonly logger = new Logger(JwtGuard.name);

  constructor(
    private tokenRevocationService: TokenRevocationService,
    private userTenantMapService: UserTenantMapService,
    private reflector: Reflector,
    private userService: UserService, // Inject UserService
  ) {
    const userPoolId = process.env.AWS_COGNITO_USER_POOL_ID;
    const region = process.env.AWS_REGION;

    // Make Cognito optional - only enable if credentials are provided
    if (
      userPoolId &&
      region &&
      userPoolId !== 'your-user-pool-id' &&
      region !== 'your-region'
    ) {
      this.cognitoEnabled = true;
      this.cognitoIssuer = `https://cognito-idp.${region}.amazonaws.com/${userPoolId}`;
      // Load JWKS on startup (non-blocking)
      this.loadJwks().catch((error) => {
        this.logger.warn(
          `JWKS loading failed (Cognito may not be configured): ${error.message}`,
        );
        this.logger.warn(
          'JWT authentication will be disabled until Cognito is properly configured',
        );
      });
    } else {
      this.logger.warn(
        'AWS Cognito not configured - JWT authentication will be disabled',
      );
      this.logger.warn(
        'Set AWS_COGNITO_USER_POOL_ID and AWS_REGION to enable authentication',
      );
    }
  }

  private extractTokenFromCookie(request: Request): string | undefined {
    // Check Authorization header first for testing
    const authHeader = request.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      return authHeader.substring(7);
    }
    // Fall back to cookie
    return request.cookies?.accessToken;
  }

  private async loadJwks() {
    if (!this.cognitoIssuer) {
      return;
    }
    try {
      const response = await axios.get(
        `${this.cognitoIssuer}/.well-known/jwks.json`,
      );
      this.jwks = response.data.keys;
      this.jwksLoaded = true;
      this.logger.log('JWKS loaded successfully');
    } catch (error) {
      this.logger.error('Failed to load JWKS', error);
      // Don't throw - allow app to start without Cognito
      this.logger.warn(
        'Continuing without JWKS - authentication will be disabled',
      );
    }
  }

  private async getPublicKey(kid: string): Promise<string> {
    if (!this.cognitoIssuer) {
      throw new UnauthorizedException('Cognito not configured');
    }
    // Ensure JWKS are loaded before trying to find the key
    if (!this.jwksLoaded) {
      await this.loadJwks();
    }

    const key = this.jwks.find((k: any) => k.kid === kid);
    if (!key) {
      throw new UnauthorizedException('Invalid token');
    }
    return jwkToPem(key);
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    // If Cognito is not enabled, only allow in development mode
    if (!this.cognitoEnabled || !this.cognitoIssuer) {
      const isDevelopment =
        process.env.NODE_ENV === 'development' ||
        process.env.NODE_ENV === 'local';
      if (isDevelopment) {
        this.logger.warn(
          'JWT Guard: Cognito not configured - allowing access (development mode only)',
        );
        return true;
      } else {
        throw new UnauthorizedException(
          'Authentication is required. Cognito is not configured.',
        );
      }
    }

    const request = context.switchToHttp().getRequest<Request>();
    const token = this.extractTokenFromCookie(request);

    if (!token) {
      throw new UnauthorizedException('No token provided');
    }

    // First, check if the token has been revoked
    const isRevoked = await this.tokenRevocationService.isTokenRevoked(token);
    if (isRevoked) {
      throw new UnauthorizedException('Session expired, Login again');
    }

    try {
      // Get the header to extract the kid
      const header = JSON.parse(
        Buffer.from(token.split('.')[0], 'base64').toString(),
      );
      const publicKey = await this.getPublicKey(header.kid);

      const payload = verify(token, publicKey, {
        issuer: this.cognitoIssuer,
        algorithms: ['RS256'],
      });

      // Fetch user-tenant-map by cognitoUserId (payload.sub)
      const cognitoUserId = String(payload.sub);
      if (!cognitoUserId) {
        throw new UnauthorizedException(
          'Invalid token: missing user identifier',
        );
      }
      const userTenantMap =
        await this.userTenantMapService.findByCognitoUserId(cognitoUserId);

      if (
        !userTenantMap &&
        !(
          typeof payload === 'object' &&
          Array.isArray((payload as any)['cognito:groups']) &&
          (payload as any)['cognito:groups'].includes('super-admin')
        )
      ) {
        throw new UnauthorizedException('User not registerd');
      }

      if (userTenantMap?.active === false)
        throw new UnauthorizedException(
          'Your account has been blocked by the admin. Please contact support',
        );

      // Attach user-tenant-map record to request object
      request['user'] = userTenantMap
        ? {
            id: userTenantMap.userId,
            email: userTenantMap.email,
            role: userTenantMap.role,
            tenantId: userTenantMap.tenantId,
            cognitoUserId: userTenantMap.cognitoUserId,
            active: userTenantMap.active,
          }
        : {
            role: 'super-admin',
            cognitoUserId: payload.sub,
          };

      // Update last_activity if userTenantMap exists
      if (userTenantMap) {
        await this.userService.updateLastActivity(
          userTenantMap.userId,
          userTenantMap.tenantId,
          new Date(),
        );
      }

      return true;
    } catch (error) {
      this.logger.error('JWT validation error', error);
      if (error.name == 'TokenExpiredError')
        throw new BadRequestException('Login session expired');
      // throw new UnauthorizedException('Invalid token');
      throw error;
    }
  }
}
