import { Controller, Post, Body, UseGuards } from '@nestjs/common';
import { PasswordResetService } from './password-reset.service';
import { RequestPasswordResetDto, ConfirmPasswordResetDto, ValidateResetTokenDto } from './password-reset.dto';
import { JwtGuard } from '../../guards/jwt/jwt.guard';
import { RolesGuard } from '../../guards/roles/roles.guard';
import { Roles } from '../../decorators/roles.decorator';
import { StrictRateLimit, LenientRateLimit } from '@libs/decorators/rate-limit.decorator';

@Controller('password-reset')
export class PasswordResetController {
  constructor(private readonly passwordResetService: PasswordResetService) {}

  @Post('request')
  @StrictRateLimit(3, 300000) // 3 requests per 5 minutes
  async requestPasswordReset(@Body() dto: RequestPasswordResetDto) {
    return this.passwordResetService.requestPasswordReset(dto);
  }


  @UseGuards(JwtGuard, RolesGuard)
  @Roles('admin')
  @Post('request-by-id')
  @StrictRateLimit(5, 60000) // 5 requests per minute (admin only)
  async requestPasswordResetById(@Body() dto: { userId: string, tenantId: string }) {
    return this.passwordResetService.requestPasswordResetById(dto);
  }



  @Post('confirm')
  @StrictRateLimit(3, 300000) // 3 requests per 5 minutes
  async confirmPasswordReset(@Body() dto: ConfirmPasswordResetDto) {
    return this.passwordResetService.resetPassword(dto);
  }

  // Public endpoint to validate reset token
  @Post('validate-token')
  @LenientRateLimit(10, 60000) // 10 requests per minute
  async validateResetPasswordToken(@Body() dto: ValidateResetTokenDto) {
    return this.passwordResetService.validateResetToken(dto.token);
  }
} 