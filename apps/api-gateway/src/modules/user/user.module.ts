import { Module, forwardRef } from '@nestjs/common';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { join } from 'path';
import { UserController } from './user.controller';
import { UserService } from './user.service';
import { TenantModule } from '../tenant/tenant.module';
import { UserTenantMapModule } from '../user-tenant-map/user-tenant-map.module';
import { CognitoModule } from '../cognito/cognito.module';

@Module({
  imports: [
    ClientsModule.registerAsync([
      {
        name: String(process.env.USER_SERVICE_PKG),
        imports: [],
        useFactory: () => ({
          transport: Transport.GRPC,
          options: {
            package: String(process.env.USER_SERVICE_PKG),
            protoPath: join(__dirname, './../../../libs/proto/user.proto'),
            url: process.env.USER_SERVICE_URL,
          },
        }),
      },
    ]),
    TenantModule,
    UserTenantMapModule,
    forwardRef(() => CognitoModule), // Use forwardRef to break circular dependency
  ],
  controllers: [UserController],
  providers: [UserService],
  exports: [UserService],
})
export class UserModule {}
