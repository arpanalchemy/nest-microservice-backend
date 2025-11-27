import { Controller, UseGuards, Request } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { BaseRestController } from '@libs/base/base-rest.controller';
import { ProductService } from './product.service';
import { Product } from '@libs/entity/product.entity';
import { CreateProductDto, UpdateProductDto } from '@libs/dto/products';
import { JwtGuard } from '../../guards/jwt/jwt.guard';
import { RolesGuard } from '../../guards/roles/roles.guard';
import { Roles } from '../../decorators/roles.decorator';
import { Request as ExpressRequest } from 'express';

@Controller('products')
@ApiTags('products')
@UseGuards(JwtGuard)
export class ProductController extends BaseRestController<Product, CreateProductDto, UpdateProductDto> {
  protected readonly route = 'products';
  protected readonly entityName = 'Product';

  constructor(protected readonly service: ProductService) {
    super();
  }

  // Override update to add admin role requirement
  @UseGuards(JwtGuard, RolesGuard)
  @Roles('admin')
  async update(id: string, updateDto: UpdateProductDto, req: ExpressRequest): Promise<Product> {
    return super.update(id, updateDto, req);
  }

  // Override delete to add admin role requirement
  @UseGuards(JwtGuard, RolesGuard)
  @Roles('admin')
  async remove(id: string, req: ExpressRequest): Promise<{ message: string }> {
    return super.remove(id, req);
  }
}

