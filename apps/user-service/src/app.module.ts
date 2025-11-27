import { Module } from '@nestjs/common';
import { UserModule } from './modules/user/user.module';
import { ProductModule } from './modules/product/product.module';
import { ConfigModule } from '@nestjs/config';
import { join } from 'path';
import { DatabaseModule } from '@libs/database/database.module';
import { TestController } from './app.controller';
import { UtilsModule } from '@libs/utils/utils.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: join(__dirname, './../../../.env'),
      cache: true,
      expandVariables: true,
    }),
    UtilsModule,
    UserModule,
    ProductModule,
    DatabaseModule,
  ],
  controllers: [TestController],
})
export class AppModule {
  constructor() {
    console.log('this is log from app module (user-service)');
  }
}
