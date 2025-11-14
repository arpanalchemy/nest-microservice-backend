import {
  Controller,
  Get,
  Query,
  Post,
  Body,
  HttpException,
  HttpStatus,
  Res,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { CognitoSsoService } from './cognito-sso.service';
import { CognitoService } from './cognito.service';
import { Response } from 'express';
import { InvitationService } from '../invitation/invitation.service';
import { UserTenantMapService } from '../user-tenant-map/user-tenant-map.service';
import { UserService } from '../user/user.service';
import { AccessTokenService } from '../utils/access-token.service';
import { status } from '@grpc/grpc-js';

@Controller('auth/sso')
export class CognitoSsoController {
  constructor(
    private readonly cognitoSsoService: CognitoSsoService,
    private readonly cognitoService: CognitoService,
    private readonly invitationService: InvitationService,
    private readonly userTenantMapService: UserTenantMapService,
    private readonly userService: UserService,
    private readonly accessTokenService: AccessTokenService,
  ) {}

  @Get('initiate')
  async initiateSso(
    @Query('provider') provider: string,
    @Query('tenantId') tenantId: string,
    @Query('invitationToken') invitationToken?: string,
  ) {
    try {
      if (!['Google', 'Okta', 'Okta-SAML', 'MicrosoftEntraID'].includes(provider)) {
        throw new HttpException('Invalid provider', HttpStatus.BAD_REQUEST);
      }
      if (!tenantId) {
        throw new HttpException('Missing tenantId', HttpStatus.BAD_REQUEST);
      }
      return await this.cognitoSsoService.initiateSsoAuth(
        provider,
        tenantId,
        invitationToken,
      );
    } catch (error) {
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }

  @Get('callback')
  async handleCallback(
    @Query('code') code: string,
    @Query('state') state: string,
    @Query('error') error: string,
    @Query('error_description') errorDescription: string,
    @Res() res: Response,
  ) {
    console.log('📥 OAuth Callback Received');
    console.log('Code:', code ? `${code.substring(0, 20)}...` : 'MISSING');
    console.log('State:', state);
    console.log('Error:', errorDescription);

    // Handle OAuth errors
    if (error) {
      return {
        success: false,
        error: error,
        error_description: errorDescription,
        message: 'OAuth authentication failed',
      };
    }

    // Validate authorization code
    if (!code) throw new BadRequestException('Authorization code not received');

    try {
      // Exchange code for tokens
      const tokens = await this.cognitoSsoService.exchangeCodeForTokens(
        code,
        state,
      );

      console.log('✅ Token exchange successful');
      console.log(tokens);

      let invitationToken: string | undefined;
      let tenantId: string | undefined;
       
      // Get user info from idToken
       const idTokenPayload = JSON.parse(
        Buffer.from(tokens.idToken.split('.')[1], 'base64').toString(),
      );

      console.log('idTokenPayload--->', idTokenPayload)

      const cognitoUserId = idTokenPayload.sub;
      const email = idTokenPayload.email;
      try {
        const decodedState = JSON.parse(
          Buffer.from(state, 'base64').toString('ascii'),
        );
        if (typeof decodedState === 'object' && decodedState.invitationToken) {
          invitationToken = decodedState.invitationToken;
        }
        if (typeof decodedState === 'object' && decodedState.tenantId) {
          tenantId = decodedState.tenantId;
        }
      } catch (e) {
        console.log('Could not parse state as a base64 encoded JSON object.');
      }

     
      // Get provider from accessToken
      const provider = await this.cognitoSsoService.getIdentityProvider(tokens.idToken);
      console.log('provider--->', provider)

      if (invitationToken && tenantId) {
       try{
         // Invitation flow
         console.log('Invitation token found in state:', invitationToken);
         const invitation = await this.invitationService.validateInvitation(invitationToken);
         const role = invitation.role || 'read-only';

        //  Match the email from the invitation token and 
        // todo
        // if(email !== invitation.email) throw new ForbiddenException('This invitation link is not valid for your account')

          // Check if user already exists (including soft-deleted users)
          const existingUsers = await this.userService.findUsersByEmail(email, tenantId);
          
          if (existingUsers.length > 0) {
            // User exists, check if they are soft-deleted
            const existingUser = existingUsers[0];
            if (existingUser.deletedAt) {
              // User account was deleted/deactivated by admin
              throw new ForbiddenException('Your account was deleted or deactivated. Please contact your administrator.');
            } else {
              // User exists and is active, this shouldn't happen in invitation flow
              throw new BadRequestException('User already exists and is active');
            }
          }

          // Create new user
          const userData = {
            email,
            name: invitation.name || email.split('@')[0], // Use userName from Cognito or fallback to email prefix
            role,
            invitedById: invitation.invitedById,
            authMethod: provider,
          };

          const user = await this.userService.create(userData, tenantId);
          console.log(`✅ User created successfully:`, user);
    
           await this.userTenantMapService.createUserTenantMapping(
             tenantId,
             user.id,
             email,
             cognitoUserId,
             provider,
             role,
           );
          
           // Save the tenantId as custom:tenantId attribute in Cognito
           await this.cognitoService.updateTenantIdAttribute(cognitoUserId, tenantId);
        
         // Mark invitation as used after successful Cognito sign up
         await this.invitationService.markInvitationAsUsed(invitationToken);
       }
       catch(err){
          // Delete user from Cognito
          await this.cognitoService.deleteUserFromCognito(cognitoUserId, tenantId);
          throw err
        }
      } else {
        if (!email) throw new BadRequestException('Email not found in idToken');
        
        // Check if user already exists (including soft-deleted users) for direct SSO signup
        const existingUsers = await this.userService.findUsersByEmail(email, tenantId!);
        
        if (existingUsers.length > 0) {
          // User exists, check if they are soft-deleted
          const existingUser = existingUsers[0];
          if (existingUser.deletedAt) {
            // User account was deleted/deactivated by admin
            throw new ForbiddenException('Your account was deleted or deactivated. Please contact your administrator.');
          } else {
            // User exists and is active, proceed with normal login flow
            // Find user-tenant-map entry by email
            const mappings = await this.userTenantMapService.getTenantIdAndAuthMethodByEmail(email);
            // Find mapping for this tenantId (from token)
            const mapping =
              mappings.find(m => m.tenantId === tenantId && m.email === email)
            
            if (!mapping) {
              throw new BadRequestException('User is not registered for this tenant');
            }

            // Compare authMethod
            if (mapping.authMethod !== provider) {
              // Delete user from Cognito
              // await this.cognitoService.deleteUserFromCognito(cognitoUserId, tenantId || mapping.tenantId);
              // todo : singout the accessToken
              throw new BadRequestException(`Authentication method mismatch. Please continue with ${mapping.authMethod}`);
            } else if (!mapping.active) {
              throw new ForbiddenException('Your account has been blocked by the admin. Please contact support');
            }
          }
        } else {
          // User doesn't exist, this shouldn't happen for direct SSO without invitation
          throw new BadRequestException('User is not registered for this tenant. Please use invitation link to sign up.');
        }
      }

      // // Set tokens as HTTP-only cookies
      // if (!tenantId) {
      //   throw new BadRequestException('tenantId is required');
      // }
      // const tokenId = await this.accessTokenService.storeTokens({
      //   accessToken: tokens.accessToken,
      //   idToken: tokens.idToken,
      //   refreshToken: tokens.refreshToken,
      //   tenantId,
      // });
       // Set cookies
    res.cookie('accessToken', tokens.accessToken, { httpOnly: true, secure: true,sameSite: 'none' });
    res.cookie('idToken', tokens.idToken, { httpOnly: true, secure: true,sameSite: 'none' });
    res.cookie('refreshToken', tokens.refreshToken, { httpOnly: true, secure: true,sameSite: 'none' });
    res.cookie('tenantId', tenantId, { httpOnly: true, secure: true,sameSite: 'none' });


      return res.json({ status: 'success', message: "User authorized successfully" });
      // return res.redirect(`https://staging.d2gbs2lz0yzeev.amplifyapp.com/register/sso/callback?tokenId=${tokenId}`);
    } catch (error) {
      console.error('❌ Token exchange failed:', error);
      throw error;
    }
  }

  @Get('cookie-retrieve')
  async cookieRetrieve(@Query('tokenId') tokenId: string, @Res() res: Response) {
    if (!tokenId) throw new BadRequestException('tokenId is required');
    const record = await this.accessTokenService.getAndDelete(tokenId);
    if (!record) throw new ForbiddenException('Token not found or already used');

    // Set cookies
    res.cookie('accessToken', record.accessToken, { httpOnly: true, secure: true,sameSite: 'none' });
    res.cookie('idToken', record.idToken, { httpOnly: true, secure: true,sameSite: 'none' });
    res.cookie('refreshToken', record.refreshToken, { httpOnly: true, secure: true,sameSite: 'none' });
    res.cookie('tenantId', record.tenantId, { httpOnly: true, secure: true,sameSite: 'none' });

    return res.json({ message: 'success' });
  }
}
