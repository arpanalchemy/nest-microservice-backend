import { Module, Global } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserTenantMapService } from './user-tenant-map.service';
import { UserTenantMapController } from './user-tenant-map.controller';
import { UserTenantMap } from './user-tenant-map.entity';

@Global()
@Module({
  imports: [TypeOrmModule.forFeature([UserTenantMap], 'central_db')],
  controllers: [UserTenantMapController],
  providers: [UserTenantMapService],
  exports: [UserTenantMapService],
})
export class UserTenantMapModule {}
