import { Injectable, UnauthorizedException } from '@nestjs/common';
import {
  CognitoIdentityProviderClient,
} from '@aws-sdk/client-cognito-identity-provider';
import * as crypto from 'crypto';
import { CognitoService } from './cognito.service';
import { TenantService } from '../tenant/tenant.service';
import { ConfigService } from '@nestjs/config';
import { HttpClientService, VendorRateLimiterService } from '@libs/services';

@Injectable()
export class CognitoSsoService {
  private readonly cognitoClient: CognitoIdentityProviderClient;
  private readonly userPoolId: string;
  private readonly clientId: string;
  private readonly clientSecret: string;
  private readonly region: string;
  private readonly redirectUri: string;
  private readonly cognitoDomain: string;

  constructor(
    public readonly cognitoService: CognitoService,
    private configService: ConfigService,
    private tenantService: TenantService,
    private httpClient: HttpClientService,
    private rateLimiter: VendorRateLimiterService,
  ) {
    this.userPoolId = process.env.AWS_COGNITO_USER_POOL_ID || '';
    this.clientId = process.env.AWS_COGNITO_CLIENT_ID || '';
    this.clientSecret = process.env.AWS_COGNITO_CLIENT_SECRET || '';
    this.region = process.env.AWS_REGION || '';
    this.cognitoDomain =
      process.env.AWS_COGNITO_DOMAIN ||
      `${this.userPoolId}.auth.${this.region}.amazoncognito.com`;
    this.redirectUri =
      process.env.SSO_REDIRECT_URI ||
      'http://localhost:3000/api/auth/sso/callback';

    if (!this.userPoolId || !this.clientId || !this.clientSecret || !this.region) {
      throw new Error('AWS Cognito configuration is missing. Please set all required Cognito environment variables');
    }

    if (!this.clientSecret) {
      throw new Error('AWS_COGNITO_CLIENT_SECRET is not configured');
    }

    if (!this.cognitoDomain) {
      throw new Error('AWS_COGNITO_DOMAIN is not configured');
    }

    this.cognitoClient = new CognitoIdentityProviderClient({
      region: this.region,
    });
  }

  private createCognitoClient(region: string) {
    return new CognitoIdentityProviderClient({ region });
  }

  private generateSecretHash(
    username: string,
    clientSecret: string,
    clientId: string,
  ): string {
    return crypto
      .createHmac('SHA256', clientSecret)
      .update(username + clientId)
      .digest('base64');
  }

  async initiateSsoAuth(
    provider: string,
    tenantId: string,
    invitationToken?: string,
  ) {
    if (!['Google', 'Okta', 'Okta-SAML', 'MicrosoftEntraID'].includes(provider)) {
      throw new Error('Invalid provider');
    }

    const { clientId, cognitoDomain, redirectUri } =
      await this.cognitoService.getTenantCognitoConfig(tenantId);
    const state = this.generateState(invitationToken, tenantId, provider);
    const params = new URLSearchParams({
      client_id: clientId,
      response_type: 'code',
      scope: 'email openid phone',
      redirect_uri: redirectUri,
      identity_provider: provider,
    });
    if (state) {
      params.append('state', state);
    }
    // const authorizationUrl = `${cognitoDomain}/login?${params.toString()}`;
    const authorizationUrl = `${cognitoDomain}/oauth2/authorize?${params.toString()}`;
    return {
      authorizationUrl,
      state,
    };
  }

  async exchangeCodeForTokens(code: string, state: string) {
    if (!code) {
      throw new Error('Authorization code is required');
    }
    // Parse tenantId from state
    let tenantId: string | undefined;
    try {
      const decodedState = JSON.parse(
        Buffer.from(state, 'base64').toString('ascii'),
      );
      console.log('Decoded state:', decodedState);
      if (typeof decodedState === 'object' && decodedState.tenantId) {
        tenantId = decodedState.tenantId;
      }
    } catch (e) {
      console.error('Error parsing state:', e);
      throw new UnauthorizedException('Invalid state parameter');
    }
    if (!tenantId) throw new UnauthorizedException('Missing tenantId in state');
    
    console.log('Getting tenant config for tenantId:', tenantId);
    let tenantConfig;
    try {
      tenantConfig = await this.cognitoService.getTenantCognitoConfig(tenantId);
      console.log('Tenant config retrieved:', {
        clientId: tenantConfig.clientId,
        cognitoDomain: tenantConfig.cognitoDomain,
        redirectUri: tenantConfig.redirectUri,
        hasClientSecret: !!tenantConfig.clientSecret
      });
    } catch (error) {
      console.error('Error getting tenant config:', error);
      throw new UnauthorizedException(`Failed to get tenant configuration: ${error.message}`);
    }
    
    const { clientId, clientSecret, cognitoDomain, redirectUri } = tenantConfig;
    const tokenEndpoint = `${cognitoDomain}/oauth2/token`;
    const params = new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: clientId,
      code: code,
      redirect_uri: redirectUri,
    });
    
    console.log('Token exchange request details:', {
      tokenEndpoint,
      clientId,
      redirectUri,
      hasClientSecret: !!clientSecret
    });
    
    const headers: Record<string, string> = {
      'Content-Type': 'application/x-www-form-urlencoded',
    };
    if (clientSecret) {
      const authString = Buffer.from(`${clientId}:${clientSecret}`).toString(
        'base64',
      );
      headers['Authorization'] = `Basic ${authString}`;
    }
    try {
      // Acquire rate limit token for Cognito
      await this.rateLimiter.acquire('cognito');
      
      const response = await this.httpClient.post(tokenEndpoint, params.toString(), {
        headers,
        skipRetry: false, // Allow retries for token exchange
        vendor: 'cognito',
        rateLimiter: this.rateLimiter.getRateLimiter('cognito')
      });

      console.log('Token exchange successful');
      const tokens = response.data;
      return {
        accessToken: tokens.access_token,
        refreshToken: tokens.refresh_token,
        idToken: tokens.id_token,
        expiresIn: tokens.expires_in,
        tokenType: tokens.token_type,
        tenantId,
      };
    } catch (error) {
      console.error('Token exchange error:', error);
      
      // Handle specific HTTP errors
      if (error.response?.status === 400) {
        const errorData = error.response.data;
        throw new UnauthorizedException(
          errorData.error_description || 'Invalid authorization code or request parameters',
        );
      } else if (error.response?.status === 401) {
        throw new UnauthorizedException('Invalid client credentials');
      } else if (error.response?.status === 429) {
        throw new UnauthorizedException('Rate limit exceeded. Please try again later.');
      }
      
      throw new UnauthorizedException('Authentication failed');
    }
  }

  private generateState(
    invitationToken?: string,
    tenantId?: string,
    provider?: string,
  ): string {
    const statePayload: {
      random: string;
      invitationToken?: string;
      tenantId?: string;
      provider?: string;
    } = {
      random: Math.random().toString(36).substring(2, 15),
    };
    if (invitationToken) {
      statePayload.invitationToken = invitationToken;
    }
    if (tenantId) {
      statePayload.tenantId = tenantId;
    }

    if (provider) {
      statePayload.provider = provider;
    }
    return Buffer.from(JSON.stringify(statePayload)).toString('base64');
  }

  /**
   * Get the identity provider name from the idToken parsing
   */
  async getIdentityProvider(idToken: string): Promise<string> {
    try {
      const idTokenPayload = JSON.parse(
        Buffer.from(idToken.split('.')[1], 'base64').toString(),
      );
      const identities = idTokenPayload['identities'];
      if (
        identities &&
        Array.isArray(identities) &&
        identities[0]?.providerName
      ) {
        return identities[0].providerName;
      } else if (idTokenPayload['iss']?.includes('google')) {
        return 'Google';
      } else if (idTokenPayload['iss']?.includes('amazoncognito')) {
        return 'Cognito';
      } else if (idTokenPayload['iss']?.includes('microsoft')) {
        return 'MicrosoftEntraId';
      } else if (idTokenPayload['iss']?.includes('okta')) {
        return 'Okta-SAML';
      }
      return 'unknown';
    } catch (e) {
      console.error('Error parsing idToken for provider:', e);
      return 'unknown';
    }
  }
}
