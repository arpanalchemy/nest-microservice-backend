import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { InvitationController } from './invitation.controller';
import { InvitationService } from './invitation.service';
import { Invitation } from '@libs/entity/invitation.entity';
import { RbacModule } from '../rbac/rbac.module';
import { CognitoModule } from '../cognito/cognito.module';
import { UtilsModule } from '../utils/utils.module';
import { User } from '@libs/entity/user.entity';
import { UserModule } from '../user/user.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Invitation, User], 'central_db'), // TypeORM configuration for the 'Invitation' entity and 'User' entity
    RbacModule, // Role-based access control (RBAC) module
    forwardRef(() => CognitoModule), // Cognito authentication module
    UtilsModule, // Utility functions module
    forwardRef(() => UserModule), // Use forwardRef to break circular dependency
  ],
  controllers: [InvitationController],
  providers: [
    InvitationService,
    // {
    //   provide: 'InvitationRepository',  // Providing the InvitationRepository using the DataSource
    //   useFactory: (dataSource: DataSource) => dataSource.getRepository(Invitation),
    //   inject: [DataSource],
    // },
  ],
  exports: [InvitationService],
})
export class InvitationModule {}
