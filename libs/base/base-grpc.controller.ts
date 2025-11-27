import { Controller, Logger } from '@nestjs/common';
import { GrpcMethod, RpcException } from '@nestjs/microservices';
import { BaseService, TenantDbOptions } from './base.service';
import { QueryOptions } from '../interfaces/query-options-interface';

/**
 * Base gRPC Controller for microservices
 * Extend this class to automatically get CRUD gRPC methods
 */
export abstract class BaseGrpcController<T extends { id: string | number }> {
  protected readonly logger: Logger;
  protected abstract readonly serviceName: string; // e.g., 'UserService', 'ProductService'
  protected abstract readonly service: BaseService<T>;

  constructor() {
    this.logger = new Logger(this.constructor.name);
  }

  /**
   * Extract tenant information from gRPC metadata
   */
  protected getTenantInfo(metadata: Record<string, any>): TenantDbOptions {
    const tenantId = metadata.internalRepr?.get('tenant-id')?.[0];
    const dbName = metadata.internalRepr?.get('db-name')?.[0];

    if (!tenantId || !dbName) {
      throw new RpcException(
        'Tenant ID and database name are required in metadata',
      );
    }

    return { tenantId, dbName };
  }

  /**
   * Create entity - gRPC method
   * Override this method name in your proto file
   */
  @GrpcMethod()
  async create(createDto: any, metadata: Record<string, any>): Promise<T> {
    this.logger.log(
      `Received create request with data: ${JSON.stringify(createDto)}`,
    );
    const dbOptions = this.getTenantInfo(metadata);
    this.logger.log(
      `Tenant info - tenantId: ${dbOptions.tenantId}, dbName: ${dbOptions.dbName}`,
    );
    return this.service.create(createDto, dbOptions);
  }

  /**
   * Get single entity - gRPC method
   * Override this method name in your proto file
   */
  @GrpcMethod()
  async get(
    data: { id: string },
    metadata: Record<string, any>,
  ): Promise<T | null> {
    const dbOptions = this.getTenantInfo(metadata);
    return this.service.findOne(data.id, dbOptions);
  }

  /**
   * List entities with pagination - gRPC method
   * Override this method name in your proto file
   */
  @GrpcMethod()
  async list(
    queryOptions: QueryOptions,
    metadata: Record<string, any>,
  ): Promise<{
    items: T[];
    total: number;
    page: number;
    limit: number;
    results: number;
  }> {
    const dbOptions = this.getTenantInfo(metadata);
    return this.service.findAll(queryOptions, dbOptions);
  }

  /**
   * Update entity - gRPC method
   * Override this method name in your proto file
   */
  @GrpcMethod()
  async update(
    data: { id: string } & Partial<T>,
    metadata: Record<string, any>,
  ): Promise<T> {
    const dbOptions = this.getTenantInfo(metadata);
    const { id, ...updateDto } = data;
    return this.service.update(id, updateDto as any, dbOptions);
  }

  /**
   * Delete entity - gRPC method
   * Override this method name in your proto file
   */
  @GrpcMethod()
  async delete(
    data: { id: string },
    metadata: Record<string, any>,
  ): Promise<{ success: boolean }> {
    const dbOptions = this.getTenantInfo(metadata);
    await this.service.remove(data.id, dbOptions);
    return { success: true };
  }
}

/**
 * Note: For custom controllers, extend BaseGrpcController directly
 * and override the gRPC method names as needed
 */
