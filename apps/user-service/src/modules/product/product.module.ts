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

