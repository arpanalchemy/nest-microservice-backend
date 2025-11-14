import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThan } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { v4 as uuidv4 } from 'uuid';
import { addHours } from 'date-fns';
import { PasswordReset } from './password-reset.entity';
import {
  RequestPasswordResetDto,
  ConfirmPasswordResetDto,
} from './password-reset.dto';
import { EmailService } from '../utils/email.service';
import { CognitoService } from '../cognito/cognito.service';
import { UserService } from '../user/user.service';
import { console } from 'inspector';

@Injectable()
export class PasswordResetService {
  constructor(
    @InjectRepository(PasswordReset, 'central_db')
    private passwordResetRepository: Repository<PasswordReset>,
    private configService: ConfigService,
    private emailService: EmailService,
    private cognitoService: CognitoService,
    private userService: UserService,
  ) {}

  async requestPasswordResetById(dto: {
    userId: string;
    tenantId: string;
  }): Promise<{ message: string; passwordResetLink: string }> {
    // Fetch user's email by userId using userService
    const user = await this.userService.findOne(dto.userId, dto.tenantId);
    if (!user) {
      throw new NotFoundException('User with this ID does not exist');
    }
    const email = user.email;

    // Generate token and expiry
    const token = uuidv4();
    const expiryHours = parseInt(
      process.env.PASSWORD_RESET_EXPIRY_HOURS || '1',
    );
    const expiresAt = addHours(new Date(), expiryHours);

    // Save password reset record
    const passwordReset = this.passwordResetRepository.create({
      email,
      token,
      expiresAt,
      isUsed: false,
      tenantId: dto.tenantId,
    });
    await this.passwordResetRepository.save(passwordReset);

    // Generate reset link
    const frontendUrl = process.env.FRONTEND_URL;
    const passwordResetLink = `${frontendUrl}/reset-password?token=${token}`;

    // Send email
    await this.emailService.sendPasswordResetEmail({
      email,
      passwordResetLink,
      userName: user.name,
    });

    return {
      message: 'Password reset link sent successfully',
      passwordResetLink,
    };
  }

  async requestPasswordReset(
    dto: RequestPasswordResetDto,
  ): Promise<{ message: string;}> {
    // Check if user exists in Cognito
    let user = await this.cognitoService.userExists(dto.email, dto.tenantId);
    if (!user) {
      throw new NotFoundException('User with this email does not exist');
    }

    // Generate token and expiry
    const token = uuidv4();
    const expiryHours = parseInt(
      process.env.PASSWORD_RESET_EXPIRY_HOURS || '1',
    );
    const expiresAt = addHours(new Date(), expiryHours);

    // Save password reset record
    const passwordReset = this.passwordResetRepository.create({
      email: dto.email,
      token,
      expiresAt,
      isUsed: false,
      tenantId: dto.tenantId,
    });
    await this.passwordResetRepository.save(passwordReset);

    // Generate reset link
    const frontendUrl = process.env.FRONTEND_URL;
    const passwordResetLink = `${frontendUrl}/reset-password?token=${token}`;

    // todo: Send email
    await this.emailService.sendPasswordResetEmail({
      email: dto.email,
      passwordResetLink,
      userName: user,
    });

    // todo: remove the passwordResetLink from the response
    return {
      message: 'Password reset link sent successfully'
    };
  }

  async validateResetToken(token: string): Promise<PasswordReset> {
    const record = await this.passwordResetRepository.findOne({
      where: {
        token,
        isUsed: false,
        expiresAt: MoreThan(new Date()),
      },
    });
    if (!record) {
      throw new BadRequestException('Invalid or expired password reset link');
    }
    return record;
  }

  async resetPassword(
    dto: ConfirmPasswordResetDto,
  ): Promise<{ message: string }> {
    const record = await this.validateResetToken(dto.token);

    // Prevent setting the same password as the current password
    const isSamePassword = await this.cognitoService
      .verifyPassword(record.email, dto.newPassword, dto.tenantId)
      .then(() => true)
      .catch(() => false);
    if (isSamePassword) {
      throw new BadRequestException(
        'New password must be different from the current password.',
      );
    }

    // Update password in Cognito
    await this.cognitoService.updateUserPassword(
      record.email,
      dto.newPassword,
      dto.tenantId,
    );

    // Forcefully log out the user by performing a global sign-out
    await this.cognitoService.forcedGlobalSignOut(record.email, dto.tenantId);

    // Mark token as used
    record.isUsed = true;
    await this.passwordResetRepository.save(record);
    return {
      message:
        'Password has been reset successfully, and user has been logged out',
    };
  }
}
