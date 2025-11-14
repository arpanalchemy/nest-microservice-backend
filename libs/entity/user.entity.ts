import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  OneToMany,
  JoinColumn,
  DeleteDateColumn,
} from 'typeorm';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'email', unique: true })
  email!: string;

  @Column({ name: 'name' })
  name!: string;

  @Column({ name: 'role', default: 'read-only' })
  role!: string;

  @Column({ name: 'auth_method', type: 'varchar', nullable: true })
  authMethod?: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;

  @Column({ name: 'active', default: true })
  active!: boolean;

  @Column({ name: 'last_activity', type: 'timestamp', nullable: true })
  lastActivity?: Date;

  @Column({ name: 'reset_mfa_requested', default: false })
  resetMfaRequested!: boolean;

  @Column({ name: 'show_guide', default: true })
  showGuide!: boolean;

  @DeleteDateColumn({ name: 'deleted_at', type: 'timestamptz', nullable: true })
  deletedAt?: Date;

  // Self-relation: the user who invited this user
  @ManyToOne(() => User, (user) => user.invitedUsers, { nullable: true })
  @JoinColumn({ name: 'invited_by_id' })
  invitedBy?: User;

  @Column({ name: 'invited_by_id', nullable: true })
  invitedById?: string;

  // Inverse self-relation: users invited by this user
  @OneToMany(() => User, (user) => user.invitedBy)
  invitedUsers?: User[];
}
