import { Injectable, Inject, OnModuleInit, Logger, NotFoundException, InternalServerErrorException, BadRequestException } from '@nestjs/common';
import { ClientGrpc } from '@nestjs/microservices';
import { Metadata } from '@grpc/grpc-js';
import { firstValueFrom } from 'rxjs';
import createError from 'http-errors';
import { IUserService } from '@libs/interfaces/user-service.interface';
import { TenantService } from '../tenant/tenant.service';
import { CreateUserDto, UpdateUserDto } from '@libs/dto/users';
import { UserTenantMapService } from '../user-tenant-map/user-tenant-map.service';
import { QueryOptions } from '@libs/interfaces/query-options-interface';
import { CognitoService } from '../cognito/cognito.service';

@Injectable()
export class UserService implements OnModuleInit {
  private userService: IUserService;
  private readonly logger = new Logger(UserService.name);

  constructor(
    @Inject(String(process.env.USER_SERVICE_PKG)) private client: ClientGrpc,
    private tenantService: TenantService,
    private userTenantMapService: UserTenantMapService,
    private cognitoService: CognitoService, // Inject CognitoService
  ) {}

  onModuleInit() {
    this.userService = this.client.getService<IUserService>('UserService');
    this.logger.log('UserService initialized with gRPC client');
    this.logger.log(
      `gRPC client service available: ${this.userService ? 'Yes' : 'No'}`,
    );
  }

  private async prepareMetadata(tenantId: string): Promise<Metadata> {
    if (!tenantId) {
      throw createError(400, 'tenantId is required in header');
    }

    const tenant = await this.tenantService.findByTenantId(tenantId);
    if (!tenant) {
      throw createError(404, 'Tenant not found');
    }

    const metadata = new Metadata();
    metadata.add('tenant-id', tenantId);
    metadata.add('db-name', tenant.dbName);
    this.logger.log(
      `Prepared metadata - tenantId: ${tenantId}, dbName: ${tenant.dbName}`,
    );
    return metadata;
  }

  async findNameCounts(tenantId: string) {
    const metadata = await this.prepareMetadata(tenantId);
    return firstValueFrom(
      this.userService.listUsersWithNameCount({}, metadata),
    );
  }

  async create(createUserDto: CreateUserDto, tenantId: string) {
    this.logger.log(
      `Creating user with data: ${JSON.stringify(createUserDto)} for tenant: ${tenantId}`,
    );
    const metadata = await this.prepareMetadata(tenantId);
    this.logger.log('Sending gRPC request to user-service...');
    try {
      const result = await firstValueFrom(
        this.userService.createUser(createUserDto, metadata),
      );
      this.logger.log(
        `User created successfully via gRPC: ${JSON.stringify(result)}`,
      );
      return result;
    } catch (error) {
      this.logger.error(`gRPC call failed: ${error.message}`, error.stack);
      throw error;
    }
  }

  async findAll(tenantId: string, queryOptions: QueryOptions = {} ) {
    const metadata = await this.prepareMetadata(tenantId);
    return firstValueFrom(this.userService.listUsers(queryOptions, metadata));
  }

  async findOne(id: string, tenantId: string) {
    if (!id) {
      throw new BadRequestException('User ID is required');
    }
    
    const metadata = await this.prepareMetadata(tenantId);
    
    try {
      const result = await firstValueFrom(this.userService.getUser({ id }, metadata));
      
      if (!result) {
        throw new NotFoundException('User not found');
      }
      
      return result;
    } catch (error) {
      this.logger.error(`Failed to find user ${id}:`, error);
      if (error instanceof NotFoundException || error instanceof BadRequestException) {
        throw error;
      }
      throw new InternalServerErrorException('Failed to retrieve user');
    }
  }

  async update(id: string, updateUserDto: UpdateUserDto, tenantId: string) {
    const metadata = await this.prepareMetadata(tenantId);
    // Update user in tenant DB
    const updatedUser = await firstValueFrom(
      this.userService.updateUser(
        {
          id, ...updateUserDto
        },
        metadata,
      ),
    );
    
    // If role is updated, update UserTenantMap in central DB
    if (updateUserDto.role) {
      await this.userTenantMapService.repository.update(
        { tenantId, userId: id },
        { role: updateUserDto.role },
      );
    }
    return updatedUser;
  }

  async remove(id: string, tenantId: string) {
    // Soft delete in tenant DB via gRPC
    const metadata =  await this.prepareMetadata(tenantId)
    await firstValueFrom(this.userService.deleteUser({ id }, metadata));
    // Delete from AWS Cognito
    // Get mapping to retrieve email or cognitoUserId
    const mapping = await this.userTenantMapService.getUserTenantMapping(tenantId, id);
    if (mapping) {
      // Prefer cognitoUserId if available, else use email
      const cognitoIdentifier = mapping.cognitoUserId || mapping.email;
      if (cognitoIdentifier) {
        try {
          await this.cognitoService.deleteUserFromCognito(cognitoIdentifier, tenantId);
        } catch (err) {
          // Log error but do not block deletion
          this.logger.error(`Failed to delete user from Cognito: ${err.message}`);
        }
      }
    }

    // Soft delete in central DB (UserTenantMap)
    await this.userTenantMapService.softDeleteUserTenantMapping(tenantId, id);
    return { message: 'User deleted successfully.' };
  }

  // Additional business logic methods can be added here
  async findUsersByEmail(email: string, tenantId: string) {
    const metadata = await this.prepareMetadata(tenantId);
    // This would require adding a corresponding method to the gRPC service
    // For now, we'll get all users and filter by email
    const allUsers = await firstValueFrom(
      this.userService.listUsers({}, metadata),
    );
    return allUsers.items?.filter((user) => user.email === email) || [];
  }

  async findActiveUsers(tenantId: string) {
    const metadata = await this.prepareMetadata(tenantId);
    // Since the User entity doesn't have an isActive property,
    // we'll return all users for now. This can be enhanced when the entity is updated
    const allUsers = await firstValueFrom(
      this.userService.listUsers({}, metadata),
    );
    return allUsers.items || [];
  }

  async getUserCount(tenantId: string) {
    const metadata = await this.prepareMetadata(tenantId);
    const allUsers = await firstValueFrom(
      this.userService.listUsers({}, metadata),
    );
    return allUsers.items?.length || 0;
  }

  async toggleActive(userId: string, tenantId: string) {
    const metadata = await this.prepareMetadata(tenantId);
    // Call gRPC to toggle in tenant DB
    await firstValueFrom(this.userService.toggleUserActive({ id: userId }, metadata));
    // Toggle in central DB
    const mapping = await this.userTenantMapService.getUserTenantMapping(tenantId, userId);
    if (mapping) {
      await this.userTenantMapService.repository.update(
        { tenantId, userId },
        { active: !mapping.active },
      );
    }
    return { success: true };
  }

  async updateMfaResetFlag(userId: string, tenantId: string, resetRequested: boolean) {
    if (!userId) {
      throw new BadRequestException('User ID is required');
    }
    
    if (typeof resetRequested !== 'boolean') {
      throw new BadRequestException('Reset requested must be a boolean value');
    }
    
    const metadata = await this.prepareMetadata(tenantId);
    
    try {
      // Update the user via gRPC
      const updateData = { resetMfaRequested: resetRequested };
      const updatedUser = await firstValueFrom(
        this.userService.updateUser(
          {
            id: userId,
            ...updateData
          },
          metadata,
        ),
      );
      
      // Validate gRPC response
      if (!updatedUser) {
        throw new InternalServerErrorException('Failed to update user - no response from user service');
      }
      
      this.logger.log(`MFA reset flag updated for user ${userId} to ${resetRequested}`);
      return updatedUser;
    } catch (error) {
      this.logger.error(`Failed to update MFA reset flag for user ${userId}:`, error);
      
      if (error instanceof BadRequestException || error instanceof InternalServerErrorException) {
        throw error;
      }
      
      throw new InternalServerErrorException('Failed to update MFA reset flag');
    }
  }

  async updateLastActivity(userId: string, tenantId: string, lastActivity: Date) {
    // Only update the last_activity field
    const x =  await this.update(userId, { lastActivity: lastActivity } as any, tenantId);
    console.log(x);
    return x
  }
}
