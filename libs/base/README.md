# Base Module System

A comprehensive base module system for NestJS microservice architecture that automatically generates CRUD operations for your entities.

## Overview

This base module system provides:

- **BaseService**: Abstract service class with full CRUD operations and multi-tenant support
- **BaseGrpcController**: Base gRPC controller for microservices
- **BaseRestController**: Base REST controller for API Gateway
- **BaseApiGatewayService**: Base service for API Gateway that handles gRPC client communication
- **BaseModuleHelper**: Utilities for creating modules easily

## Architecture

```
┌─────────────────┐
│   API Gateway    │  (REST API)
│  BaseRestController │
│ BaseApiGatewayService │
└────────┬─────────┘
         │ gRPC
         ▼
┌─────────────────┐
│  Microservice   │  (gRPC)
│ BaseGrpcController │
│   BaseService   │
└────────┬─────────┘
         │
         ▼
    Tenant Database
```

## Quick Start

### Step 1: Create Your Entity

```typescript
// libs/entity/product.entity.ts
import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

@Entity('products')
export class Product {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column()
  name!: string;

  @Column('decimal')
  price!: number;

  @Column({ nullable: true })
  description?: string;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
```

### Step 2: Create Your DTOs

```typescript
// libs/dto/products/create-product.dto.ts
import { IsString, IsNotEmpty, IsNumber, IsOptional } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateProductDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiProperty()
  @IsNumber()
  @IsNotEmpty()
  price: number;

  @ApiProperty({ required: false })
  @IsString()
  @IsOptional()
  description?: string;
}
```

```typescript
// libs/dto/products/update-product.dto.ts
import { PartialType } from '@nestjs/swagger';
import { CreateProductDto } from './create-product.dto';

export class UpdateProductDto extends PartialType(CreateProductDto) {}
```

### Step 3: Create Microservice Service

```typescript
// apps/user-service/src/modules/product/product.service.ts
import { Injectable } from '@nestjs/common';
import { BaseService } from '@libs/base/base.service';
import { DatabaseService } from '@libs/database/database.service';
import { ErrorHandlerService } from '@libs/utils';
import { Product } from '@libs/entity/product.entity';

@Injectable()
export class ProductService extends BaseService<Product> {
  protected readonly MODULE_NAME = 'product';
  protected readonly entity = Product;

  constructor(
    databaseService: DatabaseService,
    errorHandler: ErrorHandlerService,
  ) {
    super(databaseService, errorHandler, {
      searchableFields: ['name', 'description'],
      defaultRelations: [],
      defaultSelect: ['id', 'name', 'price', 'description', 'createdAt', 'updatedAt'],
    });
  }
}
```

### Step 4: Create Microservice Controller

```typescript
// apps/user-service/src/modules/product/product.controller.ts
import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import { BaseGrpcController } from '@libs/base/base-grpc.controller';
import { ProductService } from './product.service';
import { Product } from '@libs/entity/product.entity';
import { CreateProductDto, UpdateProductDto } from '@libs/dto/products';

@Controller()
export class ProductController extends BaseGrpcController<Product> {
  protected readonly serviceName = 'ProductService';

  constructor(protected readonly service: ProductService) {
    super();
  }

  @GrpcMethod('ProductService', 'Create')
  async create(createDto: CreateProductDto, metadata: Record<string, any>) {
    return super.create(createDto, metadata);
  }

  @GrpcMethod('ProductService', 'Get')
  async get(data: { id: string }, metadata: Record<string, any>) {
    return super.get(data, metadata);
  }

  @GrpcMethod('ProductService', 'List')
  async list(queryOptions: any, metadata: Record<string, any>) {
    return super.list(queryOptions, metadata);
  }

  @GrpcMethod('ProductService', 'Update')
  async update(data: { id: string } & UpdateProductDto, metadata: Record<string, any>) {
    return super.update(data, metadata);
  }

  @GrpcMethod('ProductService', 'Delete')
  async delete(data: { id: string }, metadata: Record<string, any>) {
    return super.delete(data, metadata);
  }
}
```

### Step 5: Create Microservice Module

```typescript
// apps/user-service/src/modules/product/product.module.ts
import { Module } from '@nestjs/common';
import { ProductService } from './product.service';
import { ProductController } from './product.controller';
import { DatabaseModule } from '@libs/database/database.module';
import { UtilsModule } from '@libs/utils/utils.module';

@Module({
  imports: [DatabaseModule, UtilsModule],
  controllers: [ProductController],
  providers: [ProductService],
  exports: [ProductService],
})
export class ProductModule {}
```

### Step 6: Create API Gateway Service

```typescript
// apps/api-gateway/src/modules/product/product.service.ts
import { Injectable, Inject } from '@nestjs/common';
import { ClientGrpc } from '@nestjs/microservices';
import { BaseApiGatewayService } from '@libs/base/base-api-gateway.service';
import { TenantService } from '../tenant/tenant.service';
import { CreateProductDto, UpdateProductDto } from '@libs/dto/products';
import { Product } from '@libs/entity/product.entity';

@Injectable()
export class ProductService extends BaseApiGatewayService<Product, CreateProductDto, UpdateProductDto> {
  protected readonly serviceName = 'ProductService';
  protected readonly clientName = 'PRODUCT_SERVICE_PKG';

  constructor(
    @Inject(String(process.env.PRODUCT_SERVICE_PKG)) client: ClientGrpc,
    tenantService: TenantService,
  ) {
    super(client, tenantService);
  }
}
```

### Step 7: Create API Gateway Controller

```typescript
// apps/api-gateway/src/modules/product/product.controller.ts
import { Controller, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { BaseRestController } from '@libs/base/base-rest.controller';
import { ProductService } from './product.service';
import { Product } from '@libs/entity/product.entity';
import { CreateProductDto, UpdateProductDto } from '@libs/dto/products';
import { JwtGuard } from '../../guards/jwt/jwt.guard';
import { RolesGuard } from '../../guards/roles/roles.guard';
import { Roles } from '../../decorators/roles.decorator';

@Controller('products')
@ApiTags('products')
@UseGuards(JwtGuard)
export class ProductController extends BaseRestController<Product, CreateProductDto, UpdateProductDto> {
  protected readonly route = 'products';
  protected readonly entityName = 'Product';

  constructor(protected readonly service: ProductService) {
    super();
  }

  // Override update and delete to add admin role requirement
  @UseGuards(JwtGuard, RolesGuard)
  @Roles('admin')
  async update(id: string, updateDto: UpdateProductDto, req: any): Promise<Product> {
    return super.update(id, updateDto, req);
  }

  @UseGuards(JwtGuard, RolesGuard)
  @Roles('admin')
  async remove(id: string, req: any): Promise<{ message: string }> {
    return super.remove(id, req);
  }
}
```

### Step 8: Create API Gateway Module

```typescript
// apps/api-gateway/src/modules/product/product.module.ts
import { Module } from '@nestjs/common';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { join } from 'path';
import { ProductController } from './product.controller';
import { ProductService } from './product.service';
import { TenantModule } from '../tenant/tenant.module';

@Module({
  imports: [
    ClientsModule.registerAsync([
      {
        name: String(process.env.PRODUCT_SERVICE_PKG),
        imports: [],
        useFactory: () => ({
          transport: Transport.GRPC,
          options: {
            package: String(process.env.PRODUCT_SERVICE_PKG),
            protoPath: join(__dirname, './../../../libs/proto/product.proto'),
            url: process.env.PRODUCT_SERVICE_URL,
          },
        }),
      },
    ]),
    TenantModule,
  ],
  controllers: [ProductController],
  providers: [ProductService],
  exports: [ProductService],
})
export class ProductModule {}
```

## Advanced Features

### Custom Filters

```typescript
// In your service constructor
super(databaseService, errorHandler, {
  searchableFields: ['name', 'description'],
  customFilterHandler: (queryBuilder, filters, alias) => {
    if (filters.priceMin) {
      queryBuilder.andWhere(`${alias}.price >= :priceMin`, { 
        priceMin: filters.priceMin 
      });
    }
    if (filters.priceMax) {
      queryBuilder.andWhere(`${alias}.price <= :priceMax`, { 
        priceMax: filters.priceMax 
      });
    }
  },
});
```

### Custom Sorting (Relationships)

```typescript
// In your service constructor
super(databaseService, errorHandler, {
  customSortHandler: (queryBuilder, sortBy, alias) => {
    // Handle relationship sorting
    if (sortBy.startsWith('category:')) {
      const order = sortBy.split(':')[1] === 'DESC' ? 'DESC' : 'ASC';
      queryBuilder.leftJoin(`${alias}.category`, 'category');
      queryBuilder.addOrderBy('category.name', order);
      return null; // Return null to indicate handled
    }
    return sortBy; // Return original for default handling
  },
});
```

### Default Relations

```typescript
super(databaseService, errorHandler, {
  defaultRelations: ['category', 'tags'], // Auto-join these relations
  defaultSelect: ['id', 'name', 'price'], // Only select these fields
});
```

## API Endpoints

Once set up, you automatically get:

### REST API (API Gateway)

- `POST /products` - Create a product
- `GET /products` - List all products (with pagination, search, filters)
- `GET /products/:id` - Get a product by ID
- `PATCH /products/:id` - Update a product
- `DELETE /products/:id` - Delete a product

### Query Parameters

- `page` - Page number (default: 1)
- `limit` - Items per page (default: 10)
- `search` - Search term (searches in searchableFields)
- `sortBy` - Sort field and order (e.g., `name:ASC`, `price:DESC`)
- Custom filters as query parameters

### Example Requests

```bash
# Get all products with pagination
GET /products?page=1&limit=20

# Search products
GET /products?search=laptop

# Sort products
GET /products?sortBy=price:DESC

# Filter products
GET /products?priceMin=100&priceMax=1000

# Combine all
GET /products?page=1&limit=10&search=laptop&sortBy=price:ASC&priceMin=100
```

## Relationships

To include relationships in your queries:

1. Define the relationship in your entity:

```typescript
@ManyToOne(() => Category, category => category.products)
@JoinColumn({ name: 'category_id' })
category?: Category;
```

2. Add to defaultRelations:

```typescript
super(databaseService, errorHandler, {
  defaultRelations: ['category'],
});
```

3. The relationship will be automatically included in all queries.

## Error Handling

All errors are automatically handled by the `ErrorHandlerService`. The base service catches exceptions and converts them to appropriate gRPC/REST errors.

## Rate Limiting

Rate limiting is built into the base REST controller:
- Create: 10 requests per minute (strict)
- FindAll: 100 requests per minute (lenient)
- FindOne: 100 requests per minute (lenient)
- Update: 20 requests per minute (strict)
- Delete: No rate limit (but requires admin role)

Override these in your controller if needed.

## Best Practices

1. **Always define searchableFields** - This enables search functionality
2. **Use defaultRelations sparingly** - Only include frequently needed relations
3. **Override methods when needed** - The base classes are designed to be extended
4. **Add custom validation** - Use DTOs with class-validator decorators
5. **Document your API** - Use Swagger decorators in your DTOs

## Troubleshooting

### Issue: Relations not loading

**Solution**: Make sure you've added the relation to `defaultRelations` in your service constructor.

### Issue: Search not working

**Solution**: Ensure the fields you're searching are in the `searchableFields` array.

### Issue: Custom filters not applying

**Solution**: Check that your `customFilterHandler` is properly defined and the filter keys match your query parameters.

## Next Steps

- Add authentication/authorization guards
- Implement soft deletes (already supported if entity has `deletedAt` column)
- Add custom business logic methods
- Extend with additional endpoints as needed

