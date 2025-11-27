import { Injectable, Inject } from '@nestjs/common';
import { ClientGrpc } from '@nestjs/microservices';
import { BaseApiGatewayService } from '@libs/base/base-api-gateway.service';
import { TenantService } from '../tenant/tenant.service';
import { CreateProductDto, UpdateProductDto } from '@libs/dto/products';
import { Product } from '@libs/entity/product.entity';

@Injectable()
export class ProductService extends BaseApiGatewayService<Product, CreateProductDto, UpdateProductDto> {
  protected readonly serviceName = 'ProductService';
  protected readonly clientName = 'product'; // Proto package name

  constructor(
    @Inject('product') client: ClientGrpc, // Use the same name as in module
    tenantService: TenantService,
  ) {
    super(client, tenantService);
  }

  // Override method names to match proto file
  protected getCreateMethodName(): string {
    return 'createProduct';
  }

  protected getGetMethodName(): string {
    return 'getProduct';
  }

  protected getListMethodName(): string {
    return 'listProducts';
  }

  protected getUpdateMethodName(): string {
    return 'updateProduct';
  }

  protected getDeleteMethodName(): string {
    return 'deleteProduct';
  }
}

