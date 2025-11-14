import { Module, forwardRef } from '@nestjs/common';
import { RbacService } from './rbac.service';
import { RbacController } from './rbac.controller';
import { CognitoRbacService } from '../cognito/cognito-rbac.service';
import { UserModule } from '../user/user.module';

@Module({
  imports: [forwardRef(() => UserModule)],
  providers: [RbacService, CognitoRbacService],
  controllers: [RbacController],
  exports: [RbacService,],
})
export class RbacModule {}
