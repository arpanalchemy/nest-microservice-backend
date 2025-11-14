import { Injectable, UnauthorizedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UserTenantMap } from './user-tenant-map.entity';

@Injectable()
export class UserTenantMapService {
  constructor(
    @InjectRepository(UserTenantMap, 'central_db')
    private readonly userTenantMapRepository: Repository<UserTenantMap>,
  ) {}

  get repository() {
    return this.userTenantMapRepository;
  }

  async createUserTenantMapping(
    tenantId: string,
    userId: string,
    email: string,
    cognitoUserId?: string,
    authMethod?: string,
    role?: string,
  ): Promise<UserTenantMap> {
    // Check if mapping already exists for this email and tenant combination
    const existingMapping = await this.userTenantMapRepository.findOne({
      where: { tenantId, email, active: true },
    });

    if (existingMapping) {
      // Update the existing mapping with new userId and cognitoUserId if provided
      if (userId !== existingMapping.userId || cognitoUserId !== existingMapping.cognitoUserId) {
        await this.userTenantMapRepository.update(
          { id: existingMapping.id },
          { 
            userId, 
            cognitoUserId, 
            authMethod: authMethod || existingMapping.authMethod,
            role: role || existingMapping.role,
            updatedAt: new Date()
          }
        );
        const updatedMapping = await this.userTenantMapRepository.findOne({ where: { id: existingMapping.id } });
        return updatedMapping || existingMapping;
      }
      return existingMapping;
    }

    // Create new mapping
    const mapping = this.userTenantMapRepository.create({
      tenantId,
      userId,
      cognitoUserId,
      email,
      active: true,
      authMethod,
      role,
    });

    return await this.userTenantMapRepository.save(mapping);
  }

  async getUserTenantMapping(
    tenantId: string,
    userId: string,
    active?: boolean
  ): Promise<UserTenantMap | null> {
    return await this.userTenantMapRepository.findOne({
      where: { tenantId, userId, active },
    });
  }

  async deactivateUserTenantMapping(
    tenantId: string,
    userId: string,
  ): Promise<void> {
    await this.userTenantMapRepository.update(
      { tenantId, userId },
      { active: false },
    );
  }

  async getMappingsByTenantId(tenantId: string): Promise<UserTenantMap[]> {
    return await this.userTenantMapRepository.find({
      where: { tenantId, active: true },
    });
  }

  async getMappingsByUserId(userId: string): Promise<UserTenantMap[]> {
    return await this.userTenantMapRepository.find({
      where: { userId, active: true },
    });
  }

  async getTenantIdAndAuthMethodByEmail(email: string): Promise<{ email: string, tenantId: string; authMethod?: string; active: boolean }[]> {
    // Get only active mappings and deduplicate by tenantId
    const mappings = await this.userTenantMapRepository.find({
      where: { email, active: true },
      select: ['tenantId', 'authMethod', 'active', 'email'],
    });

    // Deduplicate by tenantId to prevent duplicate entries
    const uniqueMappings = new Map<string, { email: string, tenantId: string; authMethod?: string; active: boolean }>();
    
    for (const mapping of mappings) {
      if (!uniqueMappings.has(mapping.tenantId)) {
        uniqueMappings.set(mapping.tenantId, {
          email: mapping.email,
          tenantId: mapping.tenantId,
          authMethod: mapping.authMethod,
          active: mapping.active,
        });
      }
    }

    const uniqueMappingsArray = Array.from(uniqueMappings.values());
    
    // Return only the first unique mapping to ensure single object in array
    return uniqueMappingsArray.length > 0 ? [uniqueMappingsArray[0]] : [];
  }

  async findByCognitoUserId(cognitoUserId: string): Promise<UserTenantMap | null> {
    return await this.userTenantMapRepository.findOne({
      where: { cognitoUserId },
    });
  }

  async softDeleteUserTenantMapping(
    tenantId: string,
    userId: string,
  ): Promise<void> {
    // Fetch the current mapping
    const mapping = await this.userTenantMapRepository.findOne({ where: { tenantId, userId } });
    if (!mapping) return;

    // Only update email if not already prefixed
    let newEmail = mapping.email;
    if (!mapping.email.startsWith(`deleted-${mapping.id}-`)) {
      newEmail = `deleted-${mapping.id}-${mapping.email}`;
    }

    await this.userTenantMapRepository.update(
      { tenantId, userId },
      { deletedAt: new Date(), email: newEmail },
    );
  }
}
