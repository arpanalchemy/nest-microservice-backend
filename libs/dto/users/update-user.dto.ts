import { ApiProperty, PartialType } from '@nestjs/swagger';
import { IsString, IsOptional, IsIn } from 'class-validator';
import { CreateUserDto } from './create-user.dto';

export class UpdateUserDto extends PartialType(CreateUserDto) {
  @ApiProperty({
    description: 'The name of the user',
    example: 'John Doe',
    required: false,
  })
  @IsString()
  @IsOptional()
  name?: string;

  @ApiProperty({
    description: 'The role of the user (admin or read-only)',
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
