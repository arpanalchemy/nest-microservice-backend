/**
 * Base Module Helper
 * 
 * This file provides utilities and interfaces to help create modules
 * that extend the base CRUD functionality.
 * 
 * Usage:
 * 1. Create your entity in libs/entity/
 * 2. Create your DTOs in libs/dto/
 * 3. Create your service extending BaseService (for microservice)
 * 4. Create your controller extending BaseGrpcController (for microservice)
 * 5. Create your API Gateway service extending BaseApiGatewayService
 * 6. Create your API Gateway controller extending BaseRestController
 * 7. Create your modules following the patterns below
 */

import { Module, DynamicModule } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { join } from 'path';
import { EntityTarget } from 'typeorm';

/**
 * Configuration for creating a microservice module
 */
export interface MicroserviceModuleConfig {
  /**
  . * The entity class
   */
  entity: EntityTarget<any>;
  
  /**
   * The service class (extends BaseService)
   */
  service: any;
  
  /**
   * The controller class (extends BaseGrpcController)
   */
  controller: any;
  
  /**
   * Additional imports for the module
   */
  imports?: any[];
  
  /**
   * Additional providers for the module
   */
  providers?: any[];
  
  /**
   * Additional exports for the module
   */
  exports?: any[];
}

/**
 * Configuration for creating an API Gateway module
 */
export interface ApiGatewayModuleConfig {
  /**
   * The service class (extends BaseApiGatewayService)
   */
  service: any;
  
  /**
   * The controller class (extends BaseRestController)
   */
  controller: any;
  
  /**
   * gRPC package name (from environment variable)
   */
  grpcPackageName: string;
  
  /**
   * Path to proto file (relative to libs/proto/)
   */
  protoPath: string;
  
  /**
   * gRPC service URL (from environment variable)
   */
  grpcServiceUrl: string;
  
  /**
   * Additional imports for the module
   */
  imports?: any[];
  
  /**
   * Additional providers for the module
   */
  providers?: any[];
  
  /**
   * Additional exports for the module
   */
  exports?: any[];
}

/**
 * Helper function to create a microservice module
 * 
 * @example
 * ```typescript
 * @Module(BaseModuleHelper.createMicroserviceModule({
 *   entity: Product,
 *   service: ProductService,
 *   controller: ProductController,
 *   imports: [DatabaseModule],
 * }))
 * export class ProductModule {}
 * ```
 */
export class BaseModuleHelper {
  static createMicroserviceModule(config: MicroserviceModuleConfig): DynamicModule {
    return {
      module: class {},
      imports: [
        ...(config.imports || []),
      ],
      controllers: [config.controller],
      providers: [
        config.service,
        ...(config.providers || []),
      ],
      exports: [
        config.service,
        ...(config.exports || []),
      ],
    };
  }

  /**
   * Helper function to create an API Gateway module
   * 
   * @example
   * ```typescript
   * @Module(BaseModuleHelper.createApiGatewayModule({
   *   service: ProductService,
   *   controller: ProductController,
   *   grpcPackageName: 'PRODUCT_SERVICE_PKG',
   *   protoPath: 'product.proto',
   *   grpcServiceUrl: 'USER_SERVICE_URL',
   *   imports: [TenantModule],
   * }))
   * export class ProductModule {}
   * ```
   */
  static createApiGatewayModule(config: ApiGatewayModuleConfig): DynamicModule {
    return {
      module: class {},
      imports: [
        ClientsModule.registerAsync([
          {
            name: String(process.env[config.grpcPackageName]),
            imports: [],
            useFactory: () => ({
              transport: Transport.GRPC,
              options: {
                package: String(process.env[config.grpcPackageName]),
                protoPath: join(__dirname, `../proto/${config.protoPath}`),
                url: process.env[config.grpcServiceUrl],
              },
            }),
          },
        ]),
        ...(config.imports || []),
      ],
      controllers: [config.controller],
      providers: [
        config.service,
        ...(config.providers || []),
      ],
      exports: [
        config.service,
        ...(config.exports || []),
      ],
    };
  }
}

/**
 * Interface for module generation options
 */
export interface ModuleGenerationOptions {
  /**
   * Module name (e.g., 'product', 'order')
   */
  moduleName: string;
  
  /**
   * Entity class
   */
  entity: EntityTarget<any>;
  
  /**
   * Create DTO class
   */
  createDto: any;
  
  /**
   * Update DTO class
   */
  updateDto: any;
  
  /**
   * Searchable fields for the entity
   */
  searchableFields?: string[];
  
  /**
   * Default relations to include
   */
  defaultRelations?: string[];
  
  /**
   * Default fields to select
   */
  defaultSelect?: string[];
  
  /**
   * Custom filter handler
   */
  customFilterHandler?: (queryBuilder: any, filters: Record<string, any>, alias: string) => void;
  
  /**
   * Custom sort handler
   */
  customSortHandler?: (queryBuilder: any, sortBy: string, alias: string) => string | null;
  
  /**
   * gRPC service name (for microservice)
   */
  grpcServiceName?: string;
  
  /**
   * gRPC package name env var (for API Gateway)
   */
  grpcPackageName?: string;
  
  /**
   * Proto file path (for API Gateway)
   */
  protoPath?: string;
  
  /**
   * gRPC service URL env var (for API Gateway)
   */
  grpcServiceUrl?: string;
}

/**
 * Template generator for creating module files
 * This provides code templates that can be used to generate module files
 */
export class ModuleTemplateGenerator {
  /**
   * Generate microservice service template
   */
  static generateMicroserviceService(options: ModuleGenerationOptions): string {
    const moduleNameUpper = options.moduleName.charAt(0).toUpperCase() + options.moduleName.slice(1);
    return `import { Injectable } from '@nestjs/common';
import { BaseService, BaseServiceOptions } from '@libs/base/base.service';
import { DatabaseService } from '@libs/database/database.service';
import { ErrorHandlerService } from '@libs/utils';
import { ${moduleNameUpper} } from '@libs/entity/${options.moduleName}.entity';

@Injectable()
export class ${moduleNameUpper}Service extends BaseService<${moduleNameUpper}> {
  protected readonly MODULE_NAME = '${options.moduleName}';
  protected readonly entity = ${moduleNameUpper};

  constructor(
    databaseService: DatabaseService,
    errorHandler: ErrorHandlerService,
  ) {
    super(databaseService, errorHandler, {
      searchableFields: ${JSON.stringify(options.searchableFields || ['name'])},
      defaultRelations: ${JSON.stringify(options.defaultRelations || [])},
      defaultSelect: ${JSON.stringify(options.defaultSelect || [])},
      customFilterHandler: ${options.customFilterHandler ? 'this.customFilterHandler.bind(this)' : 'undefined'},
      customSortHandler: ${options.customSortHandler ? 'this.customSortHandler.bind(this)' : 'undefined'},
    });
  }
  
  ${options.customFilterHandler ? `// Add custom filter logic here if needed` : ''}
  ${options.customSortHandler ? `// Add custom sort logic here if needed` : ''}
}
`;
  }

  /**
   * Generate microservice controller template
   */
  static generateMicroserviceController(options: ModuleGenerationOptions): string {
    const moduleNameUpper = options.moduleName.charAt(0).toUpperCase() + options.moduleName.slice(1);
    const serviceName = options.grpcServiceName || `${moduleNameUpper}Service`;
    return `import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import { BaseGrpcController } from '@libs/base/base-grpc.controller';
import { ${moduleNameUpper}Service } from './${options.moduleName}.service';
import { ${moduleNameUpper} } from '@libs/entity/${options.moduleName}.entity';
import { ${moduleNameUpper}CreateDto, ${moduleNameUpper}UpdateDto } from '@libs/dto/${options.moduleName}';

@Controller()
export class ${moduleNameUpper}Controller extends BaseGrpcController<${moduleNameUpper}> {
  protected readonly serviceName = '${serviceName}';

  constructor(protected readonly service: ${moduleNameUpper}Service) {
    super();
  }

  @GrpcMethod('${serviceName}', 'Create')
  async create(createDto: ${moduleNameUpper}CreateDto, metadata: Record<string, any>) {
    return super.create(createDto, metadata);
  }

  @GrpcMethod('${serviceName}', 'Get')
  async get(data: { id: string }, metadata: Record<string, any>) {
    return super.get(data, metadata);
  }

  @GrpcMethod('${serviceName}', 'List')
  async list(queryOptions: any, metadata: Record<string, any>) {
    return super.list(queryOptions, metadata);
  }

  @GrpcMethod('${serviceName}', 'Update')
  async update(data: { id: string } & ${moduleNameUpper}UpdateDto, metadata: Record<string, any>) {
    return super.update(data, metadata);
  }

  @GrpcMethod('${serviceName}', 'Delete')
  async delete(data: { id: string }, metadata: Record<string, any>) {
    return super.delete(data, metadata);
  }
}
`;
  }

  /**
   * Generate API Gateway service template
   */
  static generateApiGatewayService(options: ModuleGenerationOptions): string {
    const moduleNameUpper = options.moduleName.charAt(0).toUpperCase() + options.moduleName.slice(1);
    const clientName = options.grpcPackageName || `${moduleNameUpper.toUpperCase()}_SERVICE_PKG`;
    return `import { Injectable, Inject } from '@nestjs/common';
import { ClientGrpc } from '@nestjs/microservices';
import { BaseApiGatewayService } from '@libs/base/base-api-gateway.service';
import { TenantService } from '../tenant/tenant.service';
import { ${moduleNameUpper}CreateDto, ${moduleNameUpper}UpdateDto } from '@libs/dto/${options.moduleName}';
import { ${moduleNameUpper} } from '@libs/entity/${options.moduleName}.entity';

@Injectable()
export class ${moduleNameUpper}Service extends BaseApiGatewayService<${moduleNameUpper}, ${moduleNameUpper}CreateDto, ${moduleNameUpper}UpdateDto> {
  protected readonly serviceName = '${options.grpcServiceName || `${moduleNameUpper}Service`}';
  protected readonly clientName = '${clientName}';

  constructor(
    @Inject(String(process.env.${clientName})) client: ClientGrpc,
    tenantService: TenantService,
  ) {
    super(client, tenantService);
  }
}
`;
  }

  /**
   * Generate API Gateway controller template
   */
  static generateApiGatewayController(options: ModuleGenerationOptions): string {
    const moduleNameUpper = options.moduleName.charAt(0).toUpperCase() + options.moduleName.slice(1);
    return `import { Controller, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { BaseRestController } from '@libs/base/base-rest.controller';
import { ${moduleNameUpper}Service } from './${options.moduleName}.service';
import { ${moduleNameUpper} } from '@libs/entity/${options.moduleName}.entity';
import { ${moduleNameUpper}CreateDto, ${moduleNameUpper}UpdateDto } from '@libs/dto/${options.moduleName}';
import { JwtGuard } from '../../guards/jwt/jwt.guard';

@Controller('${options.moduleName}s')
@ApiTags('${options.moduleName}s')
@UseGuards(JwtGuard)
export class ${moduleNameUpper}Controller extends BaseRestController<${moduleNameUpper}, ${moduleNameUpper}CreateDto, ${moduleNameUpper}UpdateDto> {
  protected readonly route = '${options.moduleName}s';
  protected readonly entityName = '${moduleNameUpper}';

  constructor(protected readonly service: ${moduleNameUpper}Service) {
    super();
  }
}
`;
  }
}

