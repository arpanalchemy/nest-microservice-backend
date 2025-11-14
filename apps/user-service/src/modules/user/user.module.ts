import { Module } from '@nestjs/common';
import { UserService } from './user.service';
import { UserController } from './user.controller';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { join } from 'path';

@Module({
  imports: [
    ClientsModule.registerAsync([
      {
        name: 'USER_PACKAGE',
        imports: [],
        useFactory: () => {
          return {
            transport: Transport.GRPC,
            options: {
              package: String(process.env.USER_SERVICE_PKG),
              protoPath: join(__dirname, '../../../libs/proto/user.proto'),
              url: process.env.USER_SERVICE_URL,
            },
          };
        },
      },
    ]),
  ],
  controllers: [UserController],
  providers: [UserService],
  exports: [UserService],
})
export class UserModule {}
