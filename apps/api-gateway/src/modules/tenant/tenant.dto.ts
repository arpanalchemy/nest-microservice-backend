import { IsString, IsNotEmpty, IsUUID, IsOptional } from 'class-validator';
import { PartialType } from '@nestjs/mapped-types';
import { ApiProperty } from '@nestjs/swagger';

export class CreateTenantDto {
  @ApiProperty({
    description: 'The name of the tenant',
    example: 'Acme Corporation',
  })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiProperty({ description: 'Database host', example: 'localhost', required: false })
  @IsString()
  @IsOptional()
  dbHost?: string;

  @ApiProperty({ description: 'Database port', example: 5432, required: false })
  @IsOptional()
  dbPort?: number;

  @ApiProperty({ description: 'Database name', example: 'acme_db', required: false })
  @IsString()
  @IsOptional()
  dbName?: string;

  @ApiProperty({ description: 'Database user', example: 'postgres', required: false })
  @IsString()
  @IsOptional()
  dbUser?: string;

  @ApiProperty({ description: 'Database password', example: 'Test@123', required: false })
  @IsString()
  @IsOptional()
  dbPassword?: string;

  @ApiProperty({ description: 'Active status', example: true, required: false })
  @IsOptional()
  active?: boolean;

  @IsUUID()
  @IsOptional()
  tenantId?: string;

  @ApiProperty({ description: 'Cognito User Pool ID', example: 'us-east-1_XXXX', required: false })
  @IsString()
  @IsOptional()
  cognitoUserPoolId?: string;

  @ApiProperty({ description: 'Cognito Client ID', example: 'xxxxxxxx', required: false })
  @IsString()
  @IsOptional()
  cognitoClientId?: string;

  @ApiProperty({ description: 'Cognito Client Secret', example: 'xxxxxxxx', required: false })
  @IsString()
  @IsOptional()
  cognitoClientSecret?: string;

  @ApiProperty({ description: 'AWS Region', example: 'us-east-1', required: false })
  @IsString()
  @IsOptional()
  awsRegion?: string;

  @ApiProperty({
    description: 'The custom Cognito domain for the tenant',
    example: 'acme-corp.auth.us-east-1.amazoncognito.com',
    required: false,
  })
  @IsString()
  @IsOptional()
  cognitoDomain?: string;
}

export class UpdateTenantDto extends PartialType(CreateTenantDto) {}

