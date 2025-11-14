import { ApiProperty } from '@nestjs/swagger';

export class UserCountResponseDto {
  @ApiProperty({ description: 'Total number of users' })
  count: number;
}

export class UserSearchResponseDto {
  @ApiProperty({ description: 'Array of users matching the search criteria' })
  users: any[];
}

export class UserNameCountResponseDto {
  @ApiProperty({ description: 'User name' })
  name: string;

  @ApiProperty({ description: 'Count of users with this name' })
  count: number;
}

export class CurrentUserResponseDto {
  @ApiProperty({ description: 'User ID' })
  id: string;

  @ApiProperty({ description: 'User email' })
  email: string;

  @ApiProperty({ description: 'User role' })
  role: string;

  @ApiProperty({ description: 'Tenant ID' })
  tenantId: string;

  @ApiProperty({ description: 'Cognito User ID' })
  cognitoUserId: string;

  @ApiProperty({ description: 'User active status' })
  active: boolean;

  @ApiProperty({ description: 'Show guide flag', required: false })
  showGuide?: boolean;

  @ApiProperty({ description: 'User last active date', required: false })
  lastActive?: Date;

  @ApiProperty({ description: 'User name', required: false })
  name?: string;

  @ApiProperty({ description: 'User creation date', required: false })
  createdAt?: Date;

  @ApiProperty({ description: 'User last update date', required: false })
  updatedAt?: Date;

  @ApiProperty({ description: 'User who invited this user', required: false })
  invitedBy?: string;

  @ApiProperty({ description: 'ID of user who invited this user', required: false })
  invitedById?: string;
}
