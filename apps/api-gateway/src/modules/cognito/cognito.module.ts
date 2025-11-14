import { Module, forwardRef } from '@nestjs/common';
import { CognitoService } from './cognito.service';
import { CognitoRbacService } from './cognito-rbac.service';
import { CognitoSsoService } from './cognito-sso.service';
import { CognitoSsoController } from './cognito-sso.controller';
import { TokenRevocationService } from '../utils/token.revocation.service';
import { InvitationModule } from '../invitation/invitation.module';
import { UserTenantMapModule } from '../user-tenant-map/user-tenant-map.module';
import { TenantModule } from '../tenant/tenant.module';
import { UserModule } from '../user/user.module';
import {
  HttpClientService,
  VendorRateLimiterService,
  ResilienceConfigService,
  MonitoringService,
} from '@libs/services';

@Module({
  imports: [
    forwardRef(() => InvitationModule),
    UserTenantMapModule,
    forwardRef(() => TenantModule),
    forwardRef(() => UserModule),
  ],
  providers: [
    CognitoService,
    CognitoRbacService,
    CognitoSsoService,
    TokenRevocationService,
    HttpClientService,
    VendorRateLimiterService,
    ResilienceConfigService,
    MonitoringService,
  ],
  exports: [CognitoService, CognitoRbacService, CognitoSsoService],
  controllers: [CognitoSsoController],
})
export class CognitoModule {}
