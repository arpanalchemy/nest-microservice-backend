import { IsEmail, IsString, IsNotEmpty, IsOptional, IsIn, IsBoolean } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateUserDto {
  @ApiProperty({
    description:
      'The id of the user (optional, for external systems like Cognito)',
    example: 'cognito-abc123',
    required: false,
  })
  @IsString()
  @IsOptional()
  id?: string;

  @ApiProperty({
    description: 'The email of the user',
    example: 'user@example.com',
  })
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @ApiProperty({
    description: 'The name of the user',
    example: 'John Doe',
  })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiProperty({
    description: 'The invitedById of the user',
    example: 'abc123...',
    required: false,
  })
  @IsString()
  @IsOptional()
  invitedById?: string;

  @ApiProperty({
    description: 'The authentication method used for signup (e.g., password, provider)',
    example: 'Password',
    required: false,
  })
  @IsString()
  @IsOptional()
  authMethod?: string;
}

export class UpdateUserDto {
  @ApiProperty({
    description: 'The name of the user',
    example: 'John Doe',
    required: false,
  })
  @IsString()
  @IsOptional()
  name?: string;

  @ApiProperty({
    description: "The role of the user (admin or read-only)",
    example: 'admin',
    required: false,
    enum: ['admin', 'read-only'],
  })
  @IsString()
  @IsOptional()
  @IsIn(['admin', 'read-only'])
  role?: string;

  @ApiProperty({
    description: 'The last activity timestamp of the user',
    example: '2024-06-07T12:34:56.789Z',
    required: false,
    type: String,
    format: 'date-time',
  })
  @IsOptional()
  lastActivity?: Date;

  @ApiProperty({
    description: 'Flag indicating if MFA reset was requested',
    example: false,
    required: false,
    type: Boolean,
  })
  @IsOptional()
  resetMfaRequested?: boolean;

  @ApiProperty({
    description: 'Flag indicating if guide should be shown to the user',
    example: true,
    required: false,
    type: Boolean,
  })
  @IsOptional()
  showGuide?: boolean;
}

export class UserDto {
  @ApiProperty({
    description:
      'The id of the user (optional, for external systems like Cognito)',
    example: 'cognito-abc123',
    required: false,
  })
  @IsString()
  @IsOptional()
  id?: string;

  @ApiProperty({
    description: 'The email of the user',
    example: 'user@example.com',
  })
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @ApiProperty({
    description: 'The name of the user',
    example: 'John Doe',
  })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiProperty({
    description: 'The role of the user',
    example: 'admin',
  })
  @IsString()
  @IsNotEmpty()
  role: string;

  @ApiProperty({
    description: 'The invitedById of the user',
    example: 'cognito-abc123',
    required: false,
  })
  @IsString()
  @IsOptional()
  invitedById?: string;

  @ApiProperty({
    description: 'The invitedBy of the user',
    example: 'John Doe',
    required: false,
  })
  @IsString()
  @IsOptional()
  invitedBy?: UserDto;
}

export class UpdateShowGuideDto {
  @ApiProperty({
    description: 'Flag indicating if guide should be shown to the user',
    example: false,
    type: Boolean,
  })
  @IsBoolean()
  @IsNotEmpty()
  showGuide: boolean;
}
