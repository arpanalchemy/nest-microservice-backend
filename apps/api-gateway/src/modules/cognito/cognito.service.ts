import {
  Injectable,
  BadRequestException,
  UnauthorizedException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import {
  CognitoIdentityProviderClient,
  InitiateAuthCommand,
  SignUpCommand,
  ConfirmSignUpCommand,
  ForgotPasswordCommand,
  ConfirmForgotPasswordCommand,
  ChangePasswordCommand,
  AdminUserGlobalSignOutCommand,
  GlobalSignOutCommand,
  AssociateSoftwareTokenCommand,
  VerifySoftwareTokenCommand,
  SetUserMFAPreferenceCommand,
  RespondToAuthChallengeCommand,
  AuthFlowType,
  ChallengeNameType,
  AdminConfirmSignUpCommand,
  AdminGetUserCommand,
  AdminSetUserPasswordCommand,
  AdminUpdateUserAttributesCommand,
  AdminDeleteUserCommand,
  AdminSetUserMFAPreferenceCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import {
  UserNotFoundException,
  UserNotConfirmedException,
  InvalidPasswordException,
  NotAuthorizedException,
  UsernameExistsException,
  CodeMismatchException,
  ExpiredCodeException,
  LimitExceededException,
  TooManyRequestsException,
  InvalidParameterException,
} from '../auth/exceptions/cognito-exceptions';
import { TokenRevocationService } from '../utils/token.revocation.service';
import * as QRCode from 'qrcode';
import { TenantService } from '../tenant/tenant.service';

@Injectable()
export class CognitoService {
  constructor(
    private tokenRevocationService: TokenRevocationService,
    private tenantService: TenantService,
  ) {}

  public async getTenantCognitoConfig(tenantId: string, overrideRedirectUri?: string) {
    const tenant = await this.tenantService.findByTenantId(tenantId);
    if (!tenant) throw new Error('Tenant not found');
    if (!tenant.cognitoUserPoolId || !tenant.cognitoClientId || !tenant.cognitoClientSecret || !tenant.awsRegion || !tenant.cognitoDomain) {
      throw new Error('Tenant Cognito configuration is incomplete');
    }
    return {
      userPoolId: tenant.cognitoUserPoolId,
      clientId: tenant.cognitoClientId,
      clientSecret: tenant.cognitoClientSecret,
      region: tenant.awsRegion,
      cognitoDomain: tenant.cognitoDomain,
      redirectUri: overrideRedirectUri || process.env.SSO_REDIRECT_URI || 'http://localhost:3000/api/auth/sso/callback',
    };
  }

  private createCognitoClient(region: string) {
    return new CognitoIdentityProviderClient({ region });
  }

  private generateSecretHash(username: string, clientSecret: string, clientId: string): string {
    return crypto
      .createHmac('SHA256', clientSecret)
      .update(username + clientId)
      .digest('base64');
  }

  /**
   * Handle Cognito errors and map them to custom exceptions
   */
  private handleCognitoError(error: any): never {
    console.log('Cognito error details:', {
      name: error.name,
      message: error.message,
      code: error.code,
      statusCode: error.statusCode
    });

    // Map AWS Cognito errors to custom exceptions
    switch (error.name) {
      case 'UsernameExistsException':
        throw new UsernameExistsException();
      case 'InvalidPasswordException':
        throw new InvalidPasswordException();
      case 'InvalidParameterException':
        throw new InvalidParameterException(error.message);
      case 'TooManyRequestsException':
        throw new TooManyRequestsException();
      case 'UserNotFoundException':
        throw new UserNotFoundException();
      case 'UserNotConfirmedException':
        throw new UserNotConfirmedException();
      case 'NotAuthorizedException':
        throw new NotAuthorizedException(error.message);
      case 'CodeMismatchException':
        throw new CodeMismatchException();
      case 'ExpiredCodeException':
        throw new ExpiredCodeException();
      case 'LimitExceededException':
        throw new LimitExceededException();
      default:
        console.log('Unmapped Cognito error - re-throwing original:', error);
        throw error;
    }
  }

 async signUp(
    email: string,
    password: string,
    name: string,
    tenantId: string,
    role: string,
    invitedById: string
  ) {
    const { userPoolId, clientId, clientSecret, region } = await this.getTenantCognitoConfig(tenantId);
    const cognitoClient = this.createCognitoClient(region);
    const params = {
      ClientId: clientId,
      Username: email,
      Password: password,
      SecretHash: this.generateSecretHash(email, clientSecret, clientId),
      UserAttributes: [
        {
          Name: 'email',
          Value: email,
        },
        {
          Name: 'name',
          Value: name,
        },
        {
          Name: 'custom:tenantId',
          Value: tenantId,
        },
        {
          Name: 'custom:role',
          Value: role,
        },
        {
          Name: 'custom:invitedById',
          Value: invitedById || "unknown",
        },
      ],
    };
    try {
      const command = new SignUpCommand(params);
      const result = await cognitoClient.send(command);
      const confirmCommand = new AdminConfirmSignUpCommand({
        UserPoolId: userPoolId,
        Username: email,
      });
      await cognitoClient.send(confirmCommand);
      const mfaSetupResult = await this.initiateMfaSetup(email, password, tenantId);
      return {
        userSub: result.UserSub,
        ...mfaSetupResult,
      };
    } catch (error) {
      this.handleCognitoError(error);
    }
  }
 

  async signIn(email: string, password: string, tenantId: string) {
    const { clientId, clientSecret, region } = await this.getTenantCognitoConfig(tenantId);
    const cognitoClient = this.createCognitoClient(region);
    const params = {
      ClientId: clientId,
      AuthFlow: AuthFlowType.USER_PASSWORD_AUTH,
      AuthParameters: {
        USERNAME: email,
        PASSWORD: password,
        SECRET_HASH: this.generateSecretHash(email, clientSecret, clientId),
      },
    };
    try {
      const command = new InitiateAuthCommand(params);
      const result = await cognitoClient.send(command);
      console.log("result", result)
      if (result.ChallengeName === ChallengeNameType.SOFTWARE_TOKEN_MFA) {
        return {
          challengeName: result.ChallengeName,
          session: result.Session,
          message: 'MFA challenge required. Please provide TOTP code.',
        };
      }
      if (result.ChallengeName === ChallengeNameType.MFA_SETUP) {
        return {
          challengeName: result.ChallengeName,
          session: result.Session,
          message: 'MFA setup required. Please set up TOTP first.',
        };
      }
      return {
        accessToken: result.AuthenticationResult?.AccessToken,
        refreshToken: result.AuthenticationResult?.RefreshToken,
        idToken: result.AuthenticationResult?.IdToken,
      };
    } catch (error) {
      this.handleCognitoError(error);
    }
  }

  async initiateMfaSetup(email: string, password: string, tenantId: string) {
    const signInResult = await this.signIn(email, password, tenantId);
    if (
      signInResult.challengeName === ChallengeNameType.MFA_SETUP &&
      signInResult.session
    ) {
      const { region } = await this.getTenantCognitoConfig(tenantId);
      const cognitoClient = this.createCognitoClient(region);
      const params = {
        Session: signInResult.session,
      };
      try {
        const command = new AssociateSoftwareTokenCommand(params);
        const result = await cognitoClient.send(command);
        const secretCode = result.SecretCode;
        const qrCodeUrl = `otpauth://totp/SSPM:${email}?secret=${secretCode}&issuer=SSPM`;
        const qrCodeBase64 = await QRCode.toDataURL(qrCodeUrl);
        return {
          ...signInResult,
          secretCode,
          qrCodeUrl,
          qrCodeBase64,
          session: result.Session,
          message:
            'User registered and confirmed successfully. Please set up MFA.',
        };
      } catch (error) {
        this.handleCognitoError(error);
      }
    }
    return {
      ...signInResult,
      message: 'User registered and confirmed successfully.',
    };
  }

  async verifyMFASetup(session: string, totpCode: string, email: string, tenantId: string) {
    const { region } = await this.getTenantCognitoConfig(tenantId);
    const cognitoClient = this.createCognitoClient(region);
    const params = {
      Session: session,
      UserCode: totpCode,
    };
    try {
      const command = new VerifySoftwareTokenCommand(params);
      const result = await cognitoClient.send(command);
      if (result.Status === 'SUCCESS' && result.Session) {
        return this.completeMfaSetup(result.Session, totpCode, email, tenantId);
      }
      throw new BadRequestException('Invalid TOTP code');
    } catch (error) {
      if (
        error.name === 'NotAuthorizedException' &&
        error.message &&
        error.message.toLowerCase().includes('session') &&
        error.message.toLowerCase().includes('expired')
      ) {
        return { mfaSessionExpired: true };
      }
      this.handleCognitoError(error);
    }
  }

  async completeMfaSetup(session: string, totpCode: string, email: string, tenantId: string) {
    const { clientId, clientSecret, userPoolId, region } = await this.getTenantCognitoConfig(tenantId);
    const cognitoClient = this.createCognitoClient(region);
    const params = {
      ClientId: clientId,
      ChallengeName: ChallengeNameType.MFA_SETUP,
      Session: session,
      ChallengeResponses: {
        USERNAME: email,
        SOFTWARE_TOKEN_MFA_CODE: totpCode,
        SECRET_HASH: this.generateSecretHash(email, clientSecret, clientId),
      },
    };
    try {
      const command = new RespondToAuthChallengeCommand(params);
      const result = await cognitoClient.send(command);
      if (result.AuthenticationResult?.AccessToken) {
        try {
          const mfaParams = {
            AccessToken: result.AuthenticationResult.AccessToken,
            SoftwareTokenMfaSettings: {
              Enabled: true,
              PreferredMfa: true,
            },
          };
          const mfaCommand = new SetUserMFAPreferenceCommand(mfaParams);
          await cognitoClient.send(mfaCommand);
        } catch (mfaError) {
          console.error('Failed to set MFA preferences:', mfaError);
        }
      }
      const adminGetUserCommand = new AdminGetUserCommand({
        UserPoolId: userPoolId,
        Username: email,
      });
      const userResult = await cognitoClient.send(adminGetUserCommand);
      const cognitoUserId = userResult.UserAttributes?.find(
        (attr) => attr.Name === 'sub',
      )?.Value;
      const tenantIdAttr = userResult.UserAttributes?.find(
        (attr) => attr.Name === 'custom:tenantId',
      )?.Value;
      const userName = userResult.UserAttributes?.find(
        (attr) => attr.Name === 'name',
      )?.Value;
      const userRole = userResult.UserAttributes?.find(
        (attr) => attr.Name === 'custom:role',
      )?.Value;
      const invitedById = userResult.UserAttributes?.find(
        (attr) => attr.Name === 'custom:invitedById',
      )?.Value;


      return {
        cognitoUserId,
        tenantId: tenantIdAttr,
        userName,
        email,
        userRole,
        invitedById,
        accessToken: result.AuthenticationResult?.AccessToken,
        refreshToken: result.AuthenticationResult?.RefreshToken,
        idToken: result.AuthenticationResult?.IdToken,
      };
    } catch (error) {
      this.handleCognitoError(error);
    }
  }

  async verifyMFA(session: string, totpCode: string, email: string, tenantId: string) {
    const { clientId, clientSecret, region } = await this.getTenantCognitoConfig(tenantId);
    const cognitoClient = this.createCognitoClient(region);
    const params = {
      ClientId: clientId,
      ChallengeName: ChallengeNameType.SOFTWARE_TOKEN_MFA,
      Session: session,
      ChallengeResponses: {
        USERNAME: email,
        SOFTWARE_TOKEN_MFA_CODE: totpCode,
        SECRET_HASH: this.generateSecretHash(email, clientSecret, clientId),
      },
    };
    try {
      const command = new RespondToAuthChallengeCommand(params);
      const result = await cognitoClient.send(command);
      return {
        accessToken: result.AuthenticationResult?.AccessToken,
        refreshToken: result.AuthenticationResult?.RefreshToken,
        idToken: result.AuthenticationResult?.IdToken,
      };
    } catch (error) {
      if (
        error.name === 'NotAuthorizedException' &&
        error.message &&
        error.message.toLowerCase().includes('session') &&
        error.message.toLowerCase().includes('expired')
      ) {
        return { mfaSessionExpired: true };
      }
      this.handleCognitoError(error);
    }
  }

  /**
   * Initiate forgot password flow
   */
  async forgotPassword(email: string, tenantId: string) {
    const { clientId, clientSecret, region } = await this.getTenantCognitoConfig(tenantId);
    const cognitoClient = this.createCognitoClient(region);
    try {
      const secretHash = this.generateSecretHash(email, clientSecret, clientId);
      const command = new ForgotPasswordCommand({
        ClientId: clientId,
        Username: email,
        SecretHash: secretHash,
      });
      const response = await cognitoClient.send(command);
      return response;
    } catch (error) {
      this.handleCognitoError(error);
    }
  }

  /**
   * Confirm new password with confirmation code
   */
  async confirmForgotPassword(
    email: string,
    password: string,
    confirmationCode: string,
    tenantId: string,
  ) {
    const { clientId, clientSecret, region } = await this.getTenantCognitoConfig(tenantId);
    const cognitoClient = this.createCognitoClient(region);
    try {
      const secretHash = this.generateSecretHash(email, clientSecret, clientId);
      const command = new ConfirmForgotPasswordCommand({
        ClientId: clientId,
        Username: email,
        Password: password,
        ConfirmationCode: confirmationCode,
        SecretHash: secretHash,
      });
      const response = await cognitoClient.send(command);
      return response;
    } catch (error) {
      this.handleCognitoError(error);
    }
  }

  /**
   * Change user password
   */
  async changePassword(
    email: string,
    currentPassword: string,
    newPassword: string,
    tenantId: string,
    accessToken: string
  ) {
    
    const { region } = await this.getTenantCognitoConfig(tenantId);
    const cognitoClient = this.createCognitoClient(region);
    try {
      const command = new ChangePasswordCommand({
        AccessToken: accessToken,
        PreviousPassword: currentPassword,
        ProposedPassword: newPassword,
      });
      const response = await cognitoClient.send(command);
      return response;
    } catch (error) {
      this.handleCognitoError(error);
    }
  }

  /**
 * Updates a user's password in AWS Cognito User Pool
 * This method synchronizes password changes from custom logic with Cognito
 * 
 * @param email - The username/email of the user in Cognito (must match exactly)
 * @param newPassword - The new password that meets Cognito's password policy requirements
 * @returns Promise<boolean> - Returns true if password update was successful
 * @throws Error if user doesn't exist, password is invalid, or AWS operation fails
 */
  async updateUserPassword(email: string, newPassword: string, tenantId: string): Promise<boolean> {
    const { userPoolId, region } = await this.getTenantCognitoConfig(tenantId);
    const cognitoClient = this.createCognitoClient(region);
    await this.userExists(email, tenantId);
    const setPasswordCommand = new AdminSetUserPasswordCommand({
      UserPoolId: userPoolId,
      Username: email,
      Password: newPassword,
      Permanent: true,
    });
    try {
      await cognitoClient.send(setPasswordCommand);
      return true;
    } catch (error) {
      this.handleCognitoError(error);
    }
  }

  /**
   * Sign out a user from all devices (global sign-out)
   * Handles revoking refresh tokens and stopping new token issuance
   * @param accessToken The user's current access token
   */
  async globalSignOut(accessToken: string, tenantId: string) {
    const { region } = await this.getTenantCognitoConfig(tenantId);
    const cognitoClient = this.createCognitoClient(region);
    try {
      // First, try to decode the token to check if it's from Google SSO
      const tokenPayload = JSON.parse(
        Buffer.from(accessToken.split('.')[1], 'base64').toString(),
      );
      
      // Check if this is a Google SSO token by looking for Google-specific claims
      const isGoogleSsoToken = tokenPayload.identities && 
        Array.isArray(tokenPayload.identities) && 
        tokenPayload.identities.some((identity: any) => identity.providerName === 'Google');
      
      if (isGoogleSsoToken) {
        // For Google SSO tokens, we can't use GlobalSignOutCommand due to scope limitations
        // Instead, we'll just revoke the token and return success
        console.log('Google SSO token detected - using token revocation instead of global signout');
        await this.tokenRevocationService.revokeToken(accessToken);
        return { 
          message: 'Successfully signed out from Google SSO session',
          googleSso: true 
        };
      } else {
        // For regular Cognito tokens, use the normal global signout
        const command = new GlobalSignOutCommand({
          AccessToken: accessToken,
        });
        const response = await cognitoClient.send(command);
        await this.tokenRevocationService.revokeToken(accessToken);
        return response;
      }
    } catch (error) {
      // If the token parsing fails or other errors occur, try the original approach
      console.log('Token parsing failed or error occurred, trying original global signout approach');
      try {
        const command = new GlobalSignOutCommand({
          AccessToken: accessToken,
        });
        const response = await cognitoClient.send(command);
        await this.tokenRevocationService.revokeToken(accessToken);
        return response;
      } catch (fallbackError) {
        // If global signout fails due to scope issues, at least revoke the token
        console.log('Global signout failed, falling back to token revocation only');
        await this.tokenRevocationService.revokeToken(accessToken);
        return { 
          message: 'Token revoked successfully (global signout not available for this token type)',
          fallback: true 
        };
      }
    }
  }

  /**
   * Sign out a user from all devices by admin
   * Only for admin use - requires admin credentials
   * @param username The user's email/username
   */
  async forcedGlobalSignOut(email: string, tenantId: string) {
    const { userPoolId, region } = await this.getTenantCognitoConfig(tenantId);
    const cognitoClient = this.createCognitoClient(region);
    try {
      const command = new AdminUserGlobalSignOutCommand({
        UserPoolId: userPoolId,
        Username: email,
      });
      const response = await cognitoClient.send(command);
      // todo: set the forcedSignOut flag to true for the user
      return response;
    } catch (error) {
      this.handleCognitoError(error);
    }
  }

  /**
   * Refresh a user's access token using a refresh token
   * @param refreshToken The user's refresh token
   * @returns The new access token and refresh token
   */
  async refreshToken(refreshToken: string, tenantId: string) {
    const { clientId, clientSecret, region } = await this.getTenantCognitoConfig(tenantId);
    const cognitoClient = this.createCognitoClient(region);
    try {
      const command = new InitiateAuthCommand({
        AuthFlow: 'REFRESH_TOKEN_AUTH',
        ClientId: clientId,
        AuthParameters: {
          REFRESH_TOKEN: refreshToken,
          SECRET_HASH: clientSecret,
        },
      });
      const response = await cognitoClient.send(command);
      return response;
    } catch (error) {
      this.handleCognitoError(error);
    }
  }

  /**
   * Check if a user exists in Cognito by email
   */
  async userExists(email: string, tenantId: string){
    const { userPoolId, region } = await this.getTenantCognitoConfig(tenantId);
    const cognitoClient = this.createCognitoClient(region);
    try {
      const command = new AdminGetUserCommand({
        UserPoolId: userPoolId,
        Username: email,
      });
      const user = await cognitoClient.send(command);


      return user?.UserAttributes?.[2]?.Value;
    } catch (error) {
      if (error.name === 'UserNotFoundException') {
        return false;
      }
      this.handleCognitoError(error);
    }
  }

  /**
   * Update the custom:tenantId attribute for a user in Cognito
   * @param userId The Cognito user sub (UUID)
   * @param tenantId The tenantId to set as a custom attribute
   */
  async updateTenantIdAttribute(userId: string, tenantId: string): Promise<void> {
    const { userPoolId, region } = await this.getTenantCognitoConfig(tenantId);
    const cognitoClient = this.createCognitoClient(region);
    try {
      const command = new AdminUpdateUserAttributesCommand({
        UserPoolId: userPoolId,
        Username: userId,
        UserAttributes: [
          {
            Name: 'custom:tenantId',
            Value: tenantId,
          },
        ],
      });
      await cognitoClient.send(command);
    } catch (error) {
      this.handleCognitoError(error);
    }
  }

  /**
   * Delete a user from Cognito User Pool by username (email or sub)
   */
  async deleteUserFromCognito(username: string, tenantId: string): Promise<void> {
    const { userPoolId, region } = await this.getTenantCognitoConfig(tenantId);
    const cognitoClient = this.createCognitoClient(region);
    try {
      const command = new AdminDeleteUserCommand({
        UserPoolId: userPoolId,
        Username: username,
      });
      await cognitoClient.send(command);
    } catch (error) {
      this.handleCognitoError(error);
    }
  }

  /**
   * Verifies the password for the current user
   * @param email - user's email
   * @param password - password to verify
   * @param tenantId - tenant id
   * @returns true if password is correct, throws otherwise
   */
  async verifyPassword(email: string, password: string, tenantId: string): Promise<boolean> {
    const { clientId, clientSecret, region } = await this.getTenantCognitoConfig(tenantId);
    const cognitoClient = this.createCognitoClient(region);
    const params = {
      ClientId: clientId,
      AuthFlow: AuthFlowType.USER_PASSWORD_AUTH,
      AuthParameters: {
        USERNAME: email,
        PASSWORD: password,
        SECRET_HASH: this.generateSecretHash(email, clientSecret, clientId),
      },
    };
    try {
      const command = new InitiateAuthCommand(params);
      await cognitoClient.send(command);
      return true;
    } catch (error) {
      if (error.name === 'NotAuthorizedException') {
        throw new BadRequestException('Invalid password');
      }
      this.handleCognitoError(error);
    }
  }

  async resetUserMfa(email: string, tenantId: string): Promise<boolean> {
    const { userPoolId, region } = await this.getTenantCognitoConfig(tenantId);
    const cognitoClient = this.createCognitoClient(region);
    
    try {
      // Verify the user exists
      const userExists = await this.userExists(email, tenantId);
      if (!userExists) {
        throw new Error('User not found in Cognito');
      }

      // Disable MFA for the user using admin privileges
      const command = new AdminSetUserMFAPreferenceCommand({
        UserPoolId: userPoolId,
        Username: email,
        SoftwareTokenMfaSettings: {
          Enabled: false,
          PreferredMfa: false,
        },
      });
      
      await cognitoClient.send(command);
      console.log(`✅ MFA successfully reset for user: ${email} in tenant: ${tenantId}`);
      return true;
    } catch (error) {
      console.error(`❌ Failed to reset MFA for user ${email}:`, error);
      this.handleCognitoError(error);
    }
  }
}
