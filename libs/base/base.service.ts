import { Injectable, Logger } from '@nestjs/common';
import { EntityTarget, Repository, DataSource, FindOptionsWhere, FindManyOptions, DeepPartial } from 'typeorm';
import { DatabaseService } from '../database/database.service';
import { QueryOptions } from '../interfaces/query-options-interface';
import { applyPaginationSearchAndSort } from '../utils';
import { formatListResponse } from '../utils';
import { ErrorHandlerService } from '../utils/services/error-handler.service';
import { ResourceNotFoundException } from '../exceptions/grpc-base.exception';

export interface TenantDbOptions {
  tenantId: string;
  dbName: string;
}

export interface BaseServiceOptions<T> {
  /**
   * Fields that can be searched when using the search query parameter
   */
  searchableFields?: string[];
  
  /**
   * Default relations to include when fetching entities
   */
  defaultRelations?: string[];
  
  /**
   * Fields to select by default
   */
  defaultSelect?: string[];
  
  /**
   * Custom filter handler function
   */
  customFilterHandler?: (
    queryBuilder: any,
    filters: Record<string, any>,
    alias: string
  ) => void;
  
  /**
   * Custom sort handler for relationship sorting
   */
  customSortHandler?: (
    queryBuilder: any,
    sortBy: string,
    alias: string
  ) => string | null; // Returns remaining sortBy or null if handled
}

/**
 * Abstract base service class that provides common CRUD operations
 * for multi-tenant microservice architecture
 */
@Injectable()
export abstract class BaseService<T extends { id: string | number }> {
  protected readonly logger: Logger;
  protected abstract readonly MODULE_NAME: string;
  protected abstract readonly entity: EntityTarget<T>;
  
  protected readonly options: BaseServiceOptions<T>;

  constructor(
    protected readonly databaseService: DatabaseService,
    protected readonly errorHandler: ErrorHandlerService,
    options?: Partial<BaseServiceOptions<T>>,
  ) {
    this.logger = new Logger(this.constructor.name);
    this.options = {
      searchableFields: ['name'],
      defaultRelations: [],
      defaultSelect: [],
      ...options,
    };
  }

  /**
   * Get repository for a specific tenant database
   */
  protected async getRepository(
    dbOptions: TenantDbOptions,
  ): Promise<Repository<T>> {
    const connection = await this.databaseService.getTenantConnection(
      dbOptions.tenantId,
      dbOptions.dbName,
    );
    return connection.getRepository<T>(this.entity);
  }

  /**
   * Create a new entity
   */
  async create(
    createDto: DeepPartial<T>,
    dbOptions: TenantDbOptions,
  ): Promise<T> {
    try {
      this.logger.log(
        `Creating ${this.MODULE_NAME} with data: ${JSON.stringify(createDto)} for tenant: ${dbOptions.tenantId}`,
      );
      const repository = await this.getRepository(dbOptions);
      const entity = repository.create(createDto);
      const savedEntity = await repository.save(entity);
      this.logger.log(
        `${this.MODULE_NAME} created successfully: ${JSON.stringify(savedEntity)}`,
      );
      return savedEntity;
    } catch (error) {
      throw this.errorHandler.handle(error, this.MODULE_NAME, 'create');
    }
  }

  /**
   * Find all entities with pagination, search, and sorting
   */
  async findAll(
    queryOptions: QueryOptions = {},
    dbOptions: TenantDbOptions,
  ): Promise<{
    items: T[];
    total: number;
    page: number;
    limit: number;
    results: number;
  }> {
    try {
      const repository = await this.getRepository(dbOptions);
      const alias = repository.metadata.name.toLowerCase();
      const queryBuilder = repository.createQueryBuilder(alias);

      // Select default fields if specified
      if (this.options.defaultSelect && this.options.defaultSelect.length > 0) {
        queryBuilder.select(
          this.options.defaultSelect.map((field) => `${alias}.${field}`),
        );
      }

      // Add default relations
      if (this.options.defaultRelations && this.options.defaultRelations.length > 0) {
        this.options.defaultRelations.forEach((relation) => {
          queryBuilder.leftJoinAndSelect(`${alias}.${relation}`, relation);
        });
      }

      // Apply custom filters if handler is provided
      if (this.options.customFilterHandler && queryOptions.filters) {
        this.options.customFilterHandler(
          queryBuilder,
          queryOptions.filters,
          alias,
        );
      }

      // Handle custom sorting (e.g., for relationships)
      let sortBy: string | undefined = queryOptions.sortBy;
      if (this.options.customSortHandler && sortBy) {
        const result: string | null = this.options.customSortHandler(queryBuilder, sortBy, alias);
        sortBy = result === null ? undefined : result;
      }

      // Apply pagination, search, and sorting
      applyPaginationSearchAndSort(queryBuilder, {
        ...queryOptions,
        sortBy: sortBy || queryOptions.sortBy,
        searchableFields: this.options.searchableFields || [],
      });

      const [items, total] = await queryBuilder.getManyAndCount();
      return formatListResponse(
        items,
        total,
        queryOptions.page || 1,
        queryOptions.limit || total,
      );
    } catch (error) {
      throw this.errorHandler.handle(error, this.MODULE_NAME, 'findAll');
    }
  }

  /**
   * Find one entity by ID
   */
  async findOne(
    id: string | number,
    dbOptions: TenantDbOptions,
    options?: FindManyOptions<T>,
  ): Promise<T | null> {
    try {
      const repository = await this.getRepository(dbOptions);
      
      const findOptions: FindManyOptions<T> = {
        where: { id } as FindOptionsWhere<T>,
        relations: this.options.defaultRelations || [],
        select: this.options.defaultSelect as any,
        ...options,
      };

      const entity = await repository.findOne(findOptions);
      return entity || null;
    } catch (error) {
      throw this.errorHandler.handle(error, this.MODULE_NAME, 'findOne');
    }
  }

  /**
   * Update an entity
   */
  async update(
    id: string | number,
    updateDto: DeepPartial<T>,
    dbOptions: TenantDbOptions,
  ): Promise<T> {
    try {
      const entity = await this.findOne(id, dbOptions);
      if (!entity) {
        throw new ResourceNotFoundException(
          this.MODULE_NAME,
          String(id),
          this.MODULE_NAME,
        );
      }

      const updatedEntity = {
        ...entity,
        ...updateDto,
        updatedAt: new Date(),
      };

      const repository = await this.getRepository(dbOptions);
      await repository.save(updatedEntity);
      return this.findOne(id, dbOptions) as Promise<T>;
    } catch (error) {
      throw this.errorHandler.handle(error, this.MODULE_NAME, 'update');
    }
  }

  /**
   * Soft delete an entity (if DeleteDateColumn exists)
   * Otherwise performs hard delete
   */
  async remove(
    id: string | number,
    dbOptions: TenantDbOptions,
  ): Promise<void> {
    try {
      const entity = await this.findOne(id, dbOptions);
      if (!entity) {
        throw new ResourceNotFoundException(
          this.MODULE_NAME,
          String(id),
          this.MODULE_NAME,
        );
      }

      const repository = await this.getRepository(dbOptions);
      const metadata = repository.metadata;

      // Check if entity has soft delete column
      const hasDeletedAt = metadata.columns.some(
        (col) => col.propertyName === 'deletedAt',
      );

      if (hasDeletedAt) {
        // Soft delete
        await repository.update(id, {
          deletedAt: new Date(),
        } as any);
      } else {
        // Hard delete
        await repository.delete(id);
      }
    } catch (error) {
      throw this.errorHandler.handle(error, this.MODULE_NAME, 'remove');
    }
  }

  /**
   * Find entities by custom criteria
   */
  async findBy(
    criteria: FindOptionsWhere<T>,
    dbOptions: TenantDbOptions,
    options?: FindManyOptions<T>,
  ): Promise<T[]> {
    try {
      const repository = await this.getRepository(dbOptions);
      return repository.find({
        where: criteria,
        relations: this.options.defaultRelations || [],
        ...options,
      });
    } catch (error) {
      throw this.errorHandler.handle(error, this.MODULE_NAME, 'findBy');
    }
  }

  /**
   * Count entities
   */
  async count(
    criteria?: FindOptionsWhere<T>,
    dbOptions?: TenantDbOptions,
  ): Promise<number> {
    try {
      if (!dbOptions) {
        throw new Error('dbOptions is required for count operation');
      }
      const repository = await this.getRepository(dbOptions);
      return repository.count(criteria ? { where: criteria } : undefined);
    } catch (error) {
      throw this.errorHandler.handle(error, this.MODULE_NAME, 'count');
    }
  }
}

