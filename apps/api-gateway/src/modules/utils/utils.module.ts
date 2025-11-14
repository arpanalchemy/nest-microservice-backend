import { Module, Global } from '@nestjs/common';
import { TokenRevocationService } from './token.revocation.service';
import { EmailService } from './email.service';
import { ConfigModule } from '@nestjs/config';
import { AccessTokenService } from './access-token.service';

@Global()
@Module({
  imports: [ConfigModule],
  providers: [
    TokenRevocationService,
    EmailService,
    AccessTokenService,
  ],
  exports: [
    TokenRevocationService,
    EmailService,
    AccessTokenService,
  ],
})
export class UtilsModule {}
