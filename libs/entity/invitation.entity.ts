import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
} from 'typeorm';

@Entity('invitations')
export class Invitation {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'email' })
  email!: string;

  @Column({ name: 'tenant_id' })
  tenantId!: string;

  @Column({ name: 'token' })
  token!: string;

  @Column({ name: 'is_used', default: false })
  isUsed!: boolean;

  @Column({ name: 'name' })
  name!: string;

  @Column({ name: 'invited_by_id', nullable: true })
  invitedById?: string;

  @Column({ name: 'role', default: 'read-only' })
  role!: string;

  @Column({ name: 'inviter_name' })
  inviterName!: string;

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt!: Date;

  @CreateDateColumn({ name: 'created_at', type: 'timestamp' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamp' })
  updatedAt!: Date;

  @DeleteDateColumn({ name: 'deleted_at', type: 'timestamptz', nullable: true })
  deletedAt?: Date;
}

