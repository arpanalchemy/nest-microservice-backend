import { Injectable, Inject, OnModuleInit, Logger, BadRequestException, NotFoundException, InternalServerErrorException } from '@nestjs/common';
import { ClientGrpc } from '@nestjs/microservices';
import { Metadata } from '@grpc/grpc-js';
import { firstValueFrom } from 'rxjs';
import createError from 'http-errors';
import { QueryOptions } from '../interfaces/query-options-interface';

/**
 * Base service for API Gateway that handles gRPC client communication
 * Extend this class to create services that communicate with microservices
 */
export abstract class BaseApiGatewayService<T, CreateDto, UpdateDto> implements OnModuleInit {
  protected readonly logger: Logger;
  protected abstract readonly serviceName: string; // e.g., 'UserService', 'ProductService'
  protected abstract readonly clientName: string; // Environment variable name for client injection
  protected grpcService: any; // The gRPC service interface

  constructor(
    protected readonly client: ClientGrpc,
    protected readonly tenantService: any, // TenantService to get tenant info
  ) {
    this.logger = new Logger(this.constructor.name);
  }

  onModuleInit() {
    this.grpcService = this.client.getService(this.serviceName);
    this.logger.log(`${this.serviceName} initialized with gRPC client`);
    this.logger.log(
      `gRPC client service available: ${this.grpcService ? 'Yes' : 'No'}`,
    );
  }

  /**
   * Prepare gRPC metadata with tenant information
   */
  protected async prepareMetadata(tenantId: string): Promise<Metadata> {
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

  /**
   * Get the gRPC method name for create operation
   * Override this in your service if method name differs
   */
  protected getCreateMethodName(): string {
    return 'create';
  }

  /**
   * Get the gRPC method name for get operation
   * Override this in your service if method name differs
   */
  protected getGetMethodName(): string {
    return 'get';
  }

  /**
   * Get the gRPC method name for list operation
   * Override this in your service if method name differs
   */
  protected getListMethodName(): string {
    return 'list';
  }

  /**
   * Get the gRPC method name for update operation
   * Override this in your service if method name differs
   */
  protected getUpdateMethodName(): string {
    return 'update';
  }

  /**
   * Get the gRPC method name for delete operation
   * Override this in your service if method name differs
   */
  protected getDeleteMethodName(): string {
    return 'delete';
  }

  /**
   * Create a new entity via gRPC
   */
  async create(createDto: CreateDto, tenantId: string): Promise<T> {
    this.logger.log(
      `Creating ${this.serviceName} with data: ${JSON.stringify(createDto)} for tenant: ${tenantId}`,
    );
    const metadata = await this.prepareMetadata(tenantId);
    this.logger.log('Sending gRPC request...');
    try {
      const methodName = this.getCreateMethodName();
      const result = await firstValueFrom(
        this.grpcService[methodName](createDto, metadata),
      );
      this.logger.log(
        `${this.serviceName} created successfully via gRPC: ${JSON.stringify(result)}`,
      );
      return result as T;
    } catch (error) {
      this.logger.error(`gRPC call failed: ${error.message}`, error.stack);
      throw error;
    }
  }

  /**
   * Find all entities via gRPC
   */
  async findAll(tenantId: string, queryOptions: QueryOptions = {}): Promise<{
    items: T[];
    total: number;
    page: number;
    limit: number;
    results: number;
  }> {
    const metadata = await this.prepareMetadata(tenantId);
    const methodName = this.getListMethodName();
    return firstValueFrom(this.grpcService[methodName](queryOptions, metadata)) as Promise<{
      items: T[];
      total: number;
      page: number;
      limit: number;
      results: number;
    }>;
  }

  /**
   * Find one entity by ID via gRPC
   */
  async findOne(id: string, tenantId: string): Promise<T> {
    if (!id) {
      throw new BadRequestException(`${this.serviceName} ID is required`);
    }

    const metadata = await this.prepareMetadata(tenantId);

    try {
      const methodName = this.getGetMethodName();
      const result = await firstValueFrom(
        this.grpcService[methodName]({ id }, metadata),
      );

      if (!result) {
        throw new NotFoundException(`${this.serviceName} not found`);
      }

      return result as T;
    } catch (error) {
      this.logger.error(`Failed to find ${this.serviceName} ${id}:`, error);
      if (error instanceof NotFoundException || error instanceof BadRequestException) {
        throw error;
      }
      throw new InternalServerErrorException(`Failed to retrieve ${this.serviceName}`);
    }
  }

  /**
   * Update an entity via gRPC
   */
  async update(id: string, updateDto: UpdateDto, tenantId: string): Promise<T> {
    const metadata = await this.prepareMetadata(tenantId);
    const methodName = this.getUpdateMethodName();
    const updatedEntity = await firstValueFrom(
      this.grpcService[methodName](
        {
          id,
          ...updateDto,
        },
        metadata,
      ),
    );
    return updatedEntity as T;
  }

  /**
   * Remove an entity via gRPC
   */
  async remove(id: string, tenantId: string): Promise<{ message: string }> {
    const metadata = await this.prepareMetadata(tenantId);
    const methodName = this.getDeleteMethodName();
    await firstValueFrom(this.grpcService[methodName]({ id }, metadata));
    return { message: `${this.serviceName} deleted successfully.` };
  }
}

