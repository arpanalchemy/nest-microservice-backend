import { IsString, IsNotEmpty, IsUUID, IsEmail } from 'class-validator';

export class CreateUserTenantMappingDto {
  @IsString()
  @IsNotEmpty()
  @IsUUID()
  tenantId: string;

  @IsString()
  @IsNotEmpty()
  @IsUUID()
  userId: string;

  @IsEmail()
  @IsNotEmpty()
  email: string;
}

export class UserTenantMappingResponseDto {
  id: string;
  tenantId: string;
  userId: string;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
  email: string;
}

export class TenantIdAuthMethodResponseDto {
  tenantId: string;
  authMethod?: string;
}
