# Quick Start Guide - Base Module System

## What You Get

By extending the base classes, you automatically get:

✅ Full CRUD operations (Create, Read, Update, Delete)  
✅ Pagination, search, and sorting  
✅ Multi-tenant database support  
✅ Relationship handling  
✅ Custom filters  
✅ Error handling  
✅ Rate limiting (REST API)  
✅ Swagger documentation  

## Minimal Setup (5 Steps)

### 1. Entity
```typescript
// libs/entity/product.entity.ts
@Entity('products')
export class Product {
  @PrimaryGeneratedColumn('uuid')
  id!: string;
  
  @Column()
  name!: string;
}
```

### 2. DTOs
```typescript
// libs/dto/products/create-product.dto.ts
export class CreateProductDto {
  @IsString()
  @IsNotEmpty()
  name: string;
}

// libs/dto/products/update-product.dto.ts
export class UpdateProductDto extends PartialType(CreateProductDto) {}
```

### 3. Microservice Service
```typescript
// apps/user-service/src/modules/product/product.service.ts
@Injectable()
export class ProductService extends BaseService<Product> {
  protected readonly MODULE_NAME = 'product';
  protected readonly entity = Product;

  constructor(databaseService: DatabaseService, errorHandler: ErrorHandlerService) {
    super(databaseService, errorHandler, {
      searchableFields: ['name'],
    });
  }
}
```

### 4. Microservice Controller
```typescript
// apps/user-service/src/modules/product/product.controller.ts
@Controller()
export class ProductController extends BaseGrpcController<Product> {
  protected readonly serviceName = 'ProductService';

  constructor(protected readonly service: ProductService) {
    super();
  }

  @GrpcMethod('ProductService', 'Create')
  async create(dto: CreateProductDto, metadata: any) {
    return super.create(dto, metadata);
  }
  // ... repeat for Get, List, Update, Delete
}
```

### 5. API Gateway Service & Controller
```typescript
// apps/api-gateway/src/modules/product/product.service.ts
@Injectable()
export class ProductService extends BaseApiGatewayService<Product, CreateProductDto, UpdateProductDto> {
  protected readonly serviceName = 'ProductService';
  protected readonly clientName = 'PRODUCT_SERVICE_PKG';
  
  constructor(@Inject(String(process.env.PRODUCT_SERVICE_PKG)) client: ClientGrpc, tenantService: TenantService) {
    super(client, tenantService);
  }
}

// apps/api-gateway/src/modules/product/product.controller.ts
@Controller('products')
@ApiTags('products')
export class ProductController extends BaseRestController<Product, CreateProductDto, UpdateProductDto> {
  protected readonly route = 'products';
  protected readonly entityName = 'Product';
  
  constructor(protected readonly service: ProductService) {
    super();
  }
}
```

## That's It! 🎉

You now have:
- `POST /products` - Create
- `GET /products` - List (with pagination, search, filters)
- `GET /products/:id` - Get one
- `PATCH /products/:id` - Update
- `DELETE /products/:id` - Delete

## Important Notes

1. **Register Entity in DatabaseService**: Add your entity to `libs/database/database.service.ts` entities array
2. **Create Proto File**: For gRPC, create a `.proto` file in `libs/proto/`
3. **Environment Variables**: Set `PRODUCT_SERVICE_PKG` and `PRODUCT_SERVICE_URL` in your `.env`

## Customization

See `README.md` for advanced features like:
- Custom filters
- Relationship sorting
- Default relations
- Custom business logic

