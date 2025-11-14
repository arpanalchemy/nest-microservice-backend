import { IsString, IsEmail, IsNotEmpty } from 'class-validator';

export class RequestPasswordResetDto {
    @IsEmail()
    @IsNotEmpty()
    email: string;

    @IsString()
    @IsNotEmpty()
    tenantId: string;
  }

export class PasswordResetLinkDto {
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @IsString()
  @IsNotEmpty()
  passwordResetLink: string;

  @IsString()
  @IsNotEmpty()
  userName: string;
}

export class ConfirmPasswordResetDto {
  @IsString()
  @IsNotEmpty()
  token: string;

  @IsString()
  @IsNotEmpty()
  newPassword: string;

  @IsString()
  @IsNotEmpty()
  tenantId: string;
} 

export class ValidateResetTokenDto {
  @IsString()
  @IsNotEmpty()
  token: string;
}
