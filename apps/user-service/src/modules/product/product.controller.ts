import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import { BaseGrpcController } from '@libs/base/base-grpc.controller';
import { ProductService } from './product.service';
import { Product } from '@libs/entity/product.entity';
import { CreateProductDto, UpdateProductDto } from '@libs/dto/products';
import { QueryOptions } from '@libs/interfaces/query-options-interface';

@Controller()
export class ProductController extends BaseGrpcController<Product> {
  protected readonly serviceName = 'ProductService';

  constructor(protected readonly service: ProductService) {
    super();
  }

  @GrpcMethod('ProductService', 'CreateProduct')
  async create(
    createDto: CreateProductDto,
    metadata: Record<string, any>,
  ): Promise<Product> {
    return super.create(createDto, metadata);
  }

  @GrpcMethod('ProductService', 'GetProduct')
  async get(
    data: { id: string },
    metadata: Record<string, any>,
  ): Promise<Product | null> {
    return super.get(data, metadata);
  }

  @GrpcMethod('ProductService', 'ListProducts')
  async list(
    queryOptions: QueryOptions,
    metadata: Record<string, any>,
  ): Promise<{
    items: Product[];
    total: number;
    page: number;
    limit: number;
    results: number;
  }> {
    return super.list(queryOptions, metadata);
  }

  @GrpcMethod('ProductService', 'UpdateProduct')
  async update(
    data: { id: string } & UpdateProductDto,
    metadata: Record<string, any>,
  ): Promise<Product> {
    return super.update(data, metadata);
  }

  @GrpcMethod('ProductService', 'DeleteProduct')
  async delete(
    data: { id: string },
    metadata: Record<string, any>,
  ): Promise<{ success: boolean }> {
    return super.delete(data, metadata);
  }
}
