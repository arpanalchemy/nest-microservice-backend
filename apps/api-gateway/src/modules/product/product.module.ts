import { Module } from '@nestjs/common';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { join } from 'path';
import { ProductController } from './product.controller';
import { ProductService } from './product.service';
import { TenantModule } from '../tenant/tenant.module';
import { UserModule } from '../user/user.module';

@Module({
  imports: [
    ClientsModule.registerAsync([
      {
        name: 'product', // Use the proto package name
        imports: [],
        useFactory: () => ({
          transport: Transport.GRPC,
          options: {
            package: 'product', // Proto package name from product.proto
            protoPath: join(__dirname, './../../../libs/proto/product.proto'),
            url: process.env.USER_SERVICE_URL, // Use same service URL since Product is in user-service
          },
        }),
      },
    ]),
    TenantModule,
    UserModule, // Import UserModule for JwtGuard dependency (UserService)
  ],
  controllers: [ProductController],
  providers: [ProductService],
  exports: [ProductService],
})
export class ProductModule {}
