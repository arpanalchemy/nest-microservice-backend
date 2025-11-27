# Product Module Implementation Example

This document shows a complete implementation example of the base module system using a **Product** module.

## Files Created

### 1. Entity
- `libs/entity/product.entity.ts` - Product entity with TypeORM decorators

### 2. DTOs
- `libs/dto/products/create-product.dto.ts` - Create DTO with validation
- `libs/dto/products/update-product.dto.ts` - Update DTO extending Create DTO
- `libs/dto/products/index.ts` - DTO exports

### 3. Microservice (user-service)
- `apps/user-service/src/modules/product/product.service.ts` - Extends `BaseService`
- `apps/user-service/src/modules/product/product.controller.ts` - Extends `BaseGrpcController`
- `apps/user-service/src/modules/product/product.module.ts` - Module configuration

### 4. API Gateway
- `apps/api-gateway/src/modules/product/product.service.ts` - Extends `BaseApiGatewayService`
- `apps/api-gateway/src/modules/product/product.controller.ts` - Extends `BaseRestController`
- `apps/api-gateway/src/modules/product/product.module.ts` - Module configuration

### 5. Proto File
- `libs/proto/product.proto` - gRPC service definition

### 6. Database Service Update
- Updated `libs/database/database.service.ts` to include Product entity

## Key Features Demonstrated

### 1. Custom Filters
The Product service shows how to implement custom filters:
```typescript
customFilterHandler: (queryBuilder, filters, alias) => {
  // Price range filtering
  if (filters.priceMin) {
    queryBuilder.andWhere(`${alias}.price >= :priceMin`, {
      priceMin: parseFloat(filters.priceMin),
    });
  }
  // Active status filtering
  if (filters.active !== undefined) {
    queryBuilder.andWhere(`${alias}.active = :active`, {
      active: filters.active === 'true' || filters.active === '1',
    });
  }
  // Stock quantity filtering
  if (filters.inStock !== undefined) {
    if (filters.inStock === 'true' || filters.inStock === '1') {
      queryBuilder.andWhere(`${alias}.stockQuantity > 0`);
    }
  }
}
```

### 2. Searchable Fields
```typescript
searchableFields: ['name', 'description', 'sku']
```

### 3. Default Field Selection
```typescript
defaultSelect: [
  'id', 'name', 'description', 'price', 'sku',
  'stockQuantity', 'active', 'createdAt', 'updatedAt'
]
```

### 4. Role-Based Access Control
The API Gateway controller shows how to add role-based access:
```typescript
@UseGuards(JwtGuard, RolesGuard)
@Roles('admin')
async update(id: string, updateDto: UpdateProductDto, req: ExpressRequest) {
  return super.update(id, updateDto, req);
}
```

### 5. Custom gRPC Method Names
The Product service shows how to override gRPC method names:
```typescript
protected getCreateMethodName(): string {
  return 'createProduct';
}
```

## API Endpoints Generated

Once implemented, you automatically get these REST endpoints:

- `POST /products` - Create a product
- `GET /products` - List products (with pagination, search, filters)
- `GET /products/:id` - Get a product by ID
- `PATCH /products/:id` - Update a product (admin only)
- `DELETE /products/:id` - Delete a product (admin only)

## Example API Calls

### Create Product
```bash
POST /products
Headers:
  x-tenant-id: tenant-123
  Authorization: Bearer <token>
Body:
{
  "name": "Laptop",
  "description": "High-performance laptop",
  "price": "999.99",
  "sku": "LAPTOP-001",
  "stockQuantity": 100,
  "active": true
}
```

### List Products with Filters
```bash
GET /products?page=1&limit=20&search=laptop&priceMin=500&priceMax=1500&active=true&inStock=true
Headers:
  x-tenant-id: tenant-123
  Authorization: Bearer <token>
```

### Get Product by ID
```bash
GET /products/{id}
Headers:
  x-tenant-id: tenant-123
  Authorization: Bearer <token>
```

### Update Product
```bash
PATCH /products/{id}
Headers:
  x-tenant-id: tenant-123
  Authorization: Bearer <token>
Body:
{
  "name": "Laptop Pro",
  "price": "1299.99"
}
```

### Delete Product
```bash
DELETE /products/{id}
Headers:
  x-tenant-id: tenant-123
  Authorization: Bearer <token>
```

## Query Parameters

### Pagination
- `page` - Page number (default: 1)
- `limit` - Items per page (default: 10)

### Search
- `search` - Search term (searches in: name, description, sku)

### Sorting
- `sortBy` - Sort field and order (e.g., `name:ASC`, `price:DESC`)

### Custom Filters
- `priceMin` - Minimum price
- `priceMax` - Maximum price
- `active` - Filter by active status (true/false)
- `inStock` - Filter by stock availability (true/false)

## Environment Variables

Add these to your `.env` file:

```env
PRODUCT_SERVICE_PKG=product
PRODUCT_SERVICE_URL=localhost:50051
```

## Database Migration

You'll need to create a migration for the products table:

```typescript
// migrations/tenant/XXXXXX-CreateProductsTable.ts
export class CreateProductsTable1234567890 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'products',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            default: 'uuid_generate_v4()',
          },
          {
            name: 'name',
            type: 'varchar',
          },
          {
            name: 'description',
            type: 'text',
            isNullable: true,
          },
          {
            name: 'price',
            type: 'decimal',
            precision: 10,
            scale: 2,
          },
          {
            name: 'sku',
            type: 'varchar',
            isUnique: true,
            isNullable: true,
          },
          {
            name: 'stock_quantity',
            type: 'int',
            default: 0,
          },
          {
            name: 'active',
            type: 'boolean',
            default: true,
          },
          {
            name: 'created_at',
            type: 'timestamptz',
            default: 'now()',
          },
          {
            name: 'updated_at',
            type: 'timestamptz',
            default: 'now()',
          },
          {
            name: 'deleted_at',
            type: 'timestamptz',
            isNullable: true,
          },
        ],
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('products');
  }
}
```

## Testing

You can test the implementation using:

1. **Postman/Insomnia** - For REST API testing
2. **gRPC Client** - For direct microservice testing
3. **Swagger UI** - Available at `/api/docs` (if configured)

## Next Steps

1. Create the database migration
2. Add the migration to your migration scripts
3. Test the endpoints
4. Add any custom business logic as needed
5. Extend with additional endpoints if required

## Notes

- The Product entity uses soft deletes (has `deletedAt` column)
- All operations are tenant-isolated
- Rate limiting is automatically applied
- Swagger documentation is automatically generated
- Error handling is built-in

