import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Headers,
  Request,
  Query,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiHeader } from '@nestjs/swagger';
import { Request as ExpressRequest } from 'express';
import {
  StrictRateLimit,
  LenientRateLimit,
} from '../decorators/rate-limit.decorator';
import { QueryOptions } from '../interfaces/query-options-interface';

/**
 * Base REST Controller for API Gateway
 * Extend this class to automatically get CRUD REST endpoints
 *
 * @template T - The entity type
 * @template CreateDto - The DTO for creating entities
 * @template UpdateDto - The DTO for updating entities
 */
export abstract class BaseRestController<T, CreateDto, UpdateDto> {
  protected abstract readonly route: string; // e.g., 'users', 'products'
  protected abstract readonly entityName: string; // e.g., 'User', 'Product'
  protected abstract readonly service: any; // Service that implements gRPC client calls

  /**
   * Get entity name for use in decorators (non-abstract getter)
   */
  protected getEntityName(): string {
    return this.entityName;
  }

  /**
   * Get tenant ID from request (from JWT or header)
   */
  protected getTenantId(
    req: ExpressRequest,
    headers: Record<string, string>,
  ): string {
    // Try to get from JWT user object first
    const user = (req as any).user;
    if (user?.tenantId) {
      return user.tenantId;
    }
    // Fallback to header
    return headers['x-tenant-id'] || '';
  }

  /**
   * Create a new entity
   */
  @Post()
  @ApiOperation({ summary: 'Create a new entity' })
  @ApiHeader({ name: 'x-tenant-id', required: true, description: 'Tenant ID' })
  @ApiResponse({ status: 201, description: 'Entity successfully created.' })
  @ApiResponse({ status: 400, description: 'Bad request.' })
  @ApiResponse({ status: 404, description: 'Tenant not found.' })
  @StrictRateLimit(10, 60000) // 10 creations per minute
  async create(
    @Body() createDto: CreateDto,
    @Headers('x-tenant-id') tenantId: string,
  ): Promise<T> {
    return this.service.create(createDto, tenantId);
  }

  /**
   * Get all entities with pagination, search, and filters
   */
  @Get()
  @ApiOperation({ summary: 'Get all entities' })
  @ApiHeader({ name: 'x-tenant-id', required: true, description: 'Tenant ID' })
  @ApiResponse({ status: 200, description: 'Return all entities.' })
  @ApiResponse({ status: 400, description: 'Bad request.' })
  @ApiResponse({ status: 404, description: 'Tenant not found.' })
  @LenientRateLimit(100, 60000) // 100 requests per minute
  async findAll(
    @Request() req: ExpressRequest,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('search') search?: string,
    @Query('sortBy') sortBy?: string,
    @Query() filters?: Record<string, any>,
  ): Promise<{
    items: T[];
    total: number;
    page: number;
    limit: number;
    results: number;
  }> {
    const tenantId = this.getTenantId(req, {});
    const queryOptions: QueryOptions = {
      page,
      limit,
      search,
      sortBy,
      filters: filters || {},
    };
    return this.service.findAll(tenantId, queryOptions);
  }

  /**
   * Get a single entity by ID
   */
  @Get(':id')
  @ApiOperation({ summary: 'Get an entity by id' })
  @ApiHeader({ name: 'x-tenant-id', required: true, description: 'Tenant ID' })
  @ApiResponse({ status: 200, description: 'Return the entity.' })
  @ApiResponse({ status: 400, description: 'Bad request.' })
  @ApiResponse({ status: 404, description: 'Entity or tenant not found.' })
  @LenientRateLimit(100, 60000) // 100 requests per minute
  async findOne(
    @Param('id') id: string,
    @Headers('x-tenant-id') tenantId: string,
  ): Promise<T> {
    return this.service.findOne(id, tenantId);
  }

  /**
   * Update an entity
   * Note: Add @UseGuards and @Roles decorators in your extending class if needed
   */
  @Patch(':id')
  @ApiOperation({ summary: 'Update an entity' })
  @ApiHeader({ name: 'x-tenant-id', required: true, description: 'Tenant ID' })
  @ApiResponse({ status: 200, description: 'Entity successfully updated.' })
  @ApiResponse({ status: 400, description: 'Bad request.' })
  @ApiResponse({ status: 403, description: 'Forbidden.' })
  @ApiResponse({ status: 404, description: 'Entity or tenant not found.' })
  @StrictRateLimit(20, 60000) // 20 updates per minute
  async update(
    @Param('id') id: string,
    @Body() updateDto: UpdateDto,
    @Request() req: ExpressRequest,
  ): Promise<T> {
    const tenantId = this.getTenantId(req, {});
    return this.service.update(id, updateDto, tenantId);
  }

  /**
   * Delete an entity
   * Note: Add @UseGuards and @Roles decorators in your extending class if needed
   */
  @Delete(':id')
  @ApiOperation({ summary: 'Delete an entity' })
  @ApiHeader({ name: 'x-tenant-id', required: true, description: 'Tenant ID' })
  @ApiResponse({ status: 200, description: 'Entity successfully deleted.' })
  @ApiResponse({ status: 400, description: 'Bad request.' })
  @ApiResponse({ status: 403, description: 'Forbidden.' })
  @ApiResponse({ status: 404, description: 'Entity or tenant not found.' })
  async remove(
    @Param('id') id: string,
    @Request() req: ExpressRequest,
  ): Promise<{ message: string }> {
    const tenantId = this.getTenantId(req, {});
    await this.service.remove(id, tenantId);
    return { message: `${this.getEntityName()} deleted successfully.` };
  }
}

/**
 * Note: For custom controllers, extend BaseRestController directly
 * and add your own decorators (UseGuards, Roles, etc.) as needed
 */
