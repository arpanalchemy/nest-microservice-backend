
import { Injectable, ForbiddenException, NotFoundException, BadRequestException, InternalServerErrorException, Logger } from '@nestjs/common';
import { CognitoService } from '../cognito/cognito.service';
import { RbacService } from './../rbac/rbac.service';
import { UserTenantMapService } from '../user-tenant-map/user-tenant-map.service';
import { UserService } from '../user/user.service';
import { GlobalSignOutDto, ChangePasswordDto } from './dto/auth-dto';
import { InvitationService } from '../invitation/invitation.service';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly cognitoService: CognitoService,
    private readonly rbacService: RbacService,
    private readonly userTenantMapService: UserTenantMapService,
    private readonly userService: UserService,
    private readonly invitationService: InvitationService,
  ) {}

  async signUp(
    password: string,
    invitationToken: string,
  ) {
    // fetch the invitation token to get the email, tenantId and role
    const invitation = await this.invitationService.validateInvitation(invitationToken);
    if (!invitation.tenantId) {
      throw new BadRequestException('Invitation is missing tenantId');
    }
    const result = await this.cognitoService.signUp(invitation.email, password, invitation.name, invitation.tenantId, invitation.role, invitation.invitedById || 'unknown');

    if(result?.userSub){
      // Mark invitation as used after successful Cognito sign up
      await this.invitationService.markInvitationAsUsed(invitationToken);
      
      try {
        const {email, name, role, tenantId, invitedById} = invitation;
        const authMethod = 'Password'
        // Add user to the user service database
        const userData = {
          email,
          name: name || email.split('@')[0], // Use userName from Cognito or fallback to email prefix
          role,
          invitedById,
          authMethod,
        };

        const user = await this.userService.create(userData, tenantId);
        this.logger.log(`User created successfully: ${user.id}`);

      
        // Add the user in the cognito user group
        await this.assignUserRoleRole(email, role);

        // Create user-tenant mapping in the central database
        await this.userTenantMapService.createUserTenantMapping(
          tenantId,
          user.id,
          email,
          result.userSub,
          authMethod,
          role,
        );
        this.logger.log(
          `User-tenant mapping created for userId: ${user.id}, tenantId: ${tenantId}`,
        );
      } catch (error) {
        this.logger.error('Failed to create user-tenant mapping', error);
      }
    
        
      
    }
    
    
    return result;
  }

  async signIn(email: string, password: string, tenantId: string) {
    email = email.toLowerCase();
    const result = await this.cognitoService.signIn(email, password, tenantId);
    
    return result;
  }

  /**
   * Verify MFA setup and complete user onboarding
   * This method:
   * 1. Verifies the MFA setup with Cognito
   * 2. Creates user-tenant mapping in central database
   * 3. Assigns default role to the user
   * 4. Creates user record in the user service database
   *
   * @param session - MFA setup session token
   * @param totpCode - TOTP code from authenticator app
   * @param email - User's email address
   * @param tenantId - User's tenant ID
   * @returns Authentication result with tokens
   */
  async verifyMFASetup(session: string, totpCode: string, email: string, tenantId: string,) {
    email = email.toLowerCase();
    const result = await this.cognitoService.verifyMFASetup(
      session,
      totpCode,
      email,
      tenantId,
    );
    // If result does not have cognitoUserId, tenantId, or userName, return as is (e.g., mfaSessionExpired)
    if (!('cognitoUserId' in result && 'tenantId' in result && 'userName' in result)) {
      return result;
    }
    const cognitoUserId = result.cognitoUserId;
    const tenantIdResult = result.tenantId;
    const userName = result.userName;
    const userRole = result.userRole;
    const invitedById = result.invitedById;
    delete result.cognitoUserId;
    delete result.tenantId;
    delete result.userName;


    // if (tenantIdResult) {
    //   try {
    //     // Add user to the user service database
    //     const userData = {
    //       // id: userId,
    //       email: email,
    //       name: userName || email.split('@')[0], // Use userName from Cognito or fallback to email prefix
    //       role: userRole,
    //       invitedById
    //     };

    //     console.log(
    //       `🔍 About to call userService.create with data:`,
    //       userData,
    //       `tenantId:`,
    //       tenantIdResult,
    //     );
    //     const user = await this.userService.create(userData, tenantIdResult);
    //     console.log(`✅ User created successfully:`, user);

    //     // Create user-tenant mapping in the central database
    //     await this.assignUserRoleRole(email, userRole);
    //     await this.userTenantMapService.createUserTenantMapping(
    //       tenantIdResult,
    //       user.id,
    //       email,
    //       cognitoUserId,
    //       'Password',
    //       userRole,
    //     );
    //     console.log(
    //       `✅ User-tenant mapping created for userId: ${user.id}, tenantId: ${tenantIdResult}`,
    //     );
    //   } catch (error) {
    //     console.error('❌ Failed to create user-tenant mapping:', error);
    //     // Don't fail the MFA setup if mapping creation fails
    //   }
    // }

   

    return result;
  }

  async verifyMFA(session: string, totpCode: string, email: string, tenantId: string) {
    email = email.toLowerCase();
    return this.cognitoService.verifyMFA(session, totpCode, email, tenantId);
  }

  async initiateMfaSetup(email: string, password: string, tenantId: string){
    email = email.toLowerCase();
    return this.cognitoService.initiateMfaSetup(email, password, tenantId)
  }

  async forgotPassword(email: string, tenantId: string) {
    email = email.toLowerCase();
    return this.cognitoService.forgotPassword(email, tenantId);
  }

  async confirmForgotPassword(
    email: string,
    password: string,
    confirmationCode: string,
    tenantId: string,
  ) {
    email = email.toLowerCase();
    return this.cognitoService.confirmForgotPassword(
      email,
      password,
      confirmationCode,
      tenantId,
    );
  }

  async changePassword(changePasswordDto: ChangePasswordDto, tenantId: string, accessToken: string) {
    const { email, currentPassword, newPassword } = changePasswordDto;

    // Prevent setting the same password as the current password
    const isSamePassword = await this.cognitoService.verifyPassword(email, newPassword, tenantId).then(() => true).catch(() => false);
    if (isSamePassword) {
      throw new BadRequestException('New password must be different from the current password.');
    }

    const result = await this.cognitoService.changePassword(
      email,
      currentPassword,
      newPassword,
      tenantId,
      accessToken
    );

    // Forcefully log out the user by performing a global sign-out
    await this.cognitoService.forcedGlobalSignOut(email, tenantId);

    return result;
  }

  async assignUserRoleRole(email: string, role?: string) {
    email = email.toLowerCase();
    // Default role is typically "read-only"
    await this.rbacService.assignRoleToUser(email, role || 'read-only');
  }

  async globalSignOut(accessToken: string, tenantId: string) {
    return this.cognitoService.globalSignOut(accessToken, tenantId);
  }

  async forcedGlobalSignOut(email: string, tenantId: string) {
    email = email.toLowerCase();
    return this.cognitoService.forcedGlobalSignOut(email, tenantId);
  }

  async refreshToken(refreshToken: string, tenantId: string) {
    return this.cognitoService.refreshToken(refreshToken, tenantId);
  }

  async verifyPassword(email: string, password: string, tenantId: string): Promise<boolean> {
    email = email.toLowerCase();
    return this.cognitoService.verifyPassword(email, password, tenantId);
  }

  async resetUserMfa(adminUserId: string, targetUserId: string, tenantId: string, adminTenantId: string) {
    try {
      // Validate tenant details
      if (!tenantId || !adminTenantId) {
        throw new BadRequestException('Invalid tenant information');
      }

      // Validate admin and target user are in the same tenant
      if (tenantId !== adminTenantId) {
        throw new ForbiddenException('Cannot reset MFA for users in different tenants');
      }

      // Get target user details
      const targetUser = await this.userService.findOne(targetUserId, tenantId);
      if (!targetUser) {
        throw new NotFoundException('Target user not found');
      }

      this.logger.log(`Admin ${adminUserId} initiating MFA reset for user ${targetUserId} (${targetUser.email})`);

      // Reset MFA in Cognito
      await this.cognitoService.resetUserMfa(targetUser.email, tenantId);

      // Update the user record to set resetMfaRequested flag
      await this.userService.updateMfaResetFlag(targetUserId, tenantId, true);

      this.logger.log(`MFA reset completed for user ${targetUserId}`);
      return { 
        success: true, 
        message: `MFA reset initiated for user ${targetUser.email}` 
      };
    } catch (error) {
      this.logger.error(`MFA reset failed for user ${targetUserId}`, error);
      // Re-throw known exceptions
      if (error instanceof BadRequestException || 
          error instanceof ForbiddenException || 
          error instanceof NotFoundException) {
        throw error;
      }
      // For any other error, throw an internal server error
      throw new InternalServerErrorException('Failed to process MFA reset');
    }
  }
}
