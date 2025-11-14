import { IsEmail, IsString, IsOptional, IsEnum, IsArray, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

export enum UserRole {
  ADMIN = 'admin',
  READ_ONLY = 'read-only',
  EDITOR = 'editor',
}

export class CreateInvitationDto {
  @IsEmail()
  email!: string;

  @IsString()
  name!: string;

  @IsEnum(UserRole)
  role!: UserRole;

  @IsString()
  tenantId!: string;
}

export class CreateBulkInvitationDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateInvitationDto)
  invitations!: CreateInvitationDto[];

  @IsString()
  tenantId!: string;
}

export class UpdateInvitationDto {
  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsEnum(UserRole)
  role?: UserRole;
}

