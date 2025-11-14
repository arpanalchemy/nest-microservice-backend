import { Delete } from '@nestjs/common';
import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
} from 'typeorm';

@Entity('user_tenant_mappings')
export class UserTenantMap {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column({ name: 'user_id' })
  userId: string;

  @Column({ name: 'cognito_user_id', nullable : true })
  cognitoUserId: string;


  @Column({ name: 'active', default: true })
  active: boolean;

  @Column({ name: 'email' })
  email: string;

  @Column({ name: 'auth_method', type: 'varchar', nullable: true })
  authMethod?: string;

  @Column({ name: 'role', type: 'varchar', nullable: true })
  role?: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @DeleteDateColumn({ name: 'deleted_at', type: 'timestamptz', nullable: true })
  deletedAt?: Date;
}
