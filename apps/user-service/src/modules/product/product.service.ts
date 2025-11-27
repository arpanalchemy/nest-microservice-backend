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
      searchableFields: ['name', 'description', 'sku'],
      defaultRelations: [],
      defaultSelect: [
        'id',
        'name',
        'description',
        'price',
        'sku',
        'stockQuantity',
        'active',
        'createdAt',
        'updatedAt',
      ],
      customFilterHandler: (queryBuilder, filters, alias) => {
        // Custom filter for price range
        if (filters.priceMin) {
          queryBuilder.andWhere(`${alias}.price >= :priceMin`, {
            priceMin: parseFloat(filters.priceMin),
          });
        }
        if (filters.priceMax) {
          queryBuilder.andWhere(`${alias}.price <= :priceMax`, {
            priceMax: parseFloat(filters.priceMax),
          });
        }
        // Filter by active status
        if (filters.active !== undefined && filters.active !== 'undefined') {
          queryBuilder.andWhere(`${alias}.active = :active`, {
            active: filters.active === 'true' || filters.active === '1',
          });
        }
        // Filter by stock quantity
        if (filters.inStock !== undefined && filters.inStock !== 'undefined') {
          if (filters.inStock === 'true' || filters.inStock === '1') {
            queryBuilder.andWhere(`${alias}.stockQuantity > 0`);
          } else {
            queryBuilder.andWhere(`${alias}.stockQuantity = 0`);
          }
        }
      },
    });
  }
}

