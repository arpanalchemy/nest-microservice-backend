import { Entity, Column, PrimaryGeneratedColumn } from 'typeorm';

@Entity('tenants')
export class Tenant {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'name' })
  name: string;

  @Column({ name: 'db_host' })
  dbHost: string;

  @Column({ name: 'db_port' })
  dbPort: number;

  @Column({ name: 'db_name', unique: true })
  dbName: string;

  @Column({ name: 'db_user', type: 'text' })
  dbUser: string;

  @Column({ name: 'db_password', type: 'text' })
  dbPassword: string;

  @Column({ name: 'active', default: true })
  active: boolean;

  @Column({
    name: 'created_at',
    type: 'timestamptz',
    default: () => 'CURRENT_TIMESTAMP',
  })
  createdAt: Date;

  @Column({
    name: 'updated_at',
    type: 'timestamptz',
    default: () => 'CURRENT_TIMESTAMP',
  })
  updatedAt: Date;

  @Column({ name: 'tenant_id', type: 'uuid', unique: true, nullable: true })
  tenantId: string;

  @Column({ name: 'cognito_user_pool_id', type: 'text', nullable: true })
  cognitoUserPoolId: string;

  @Column({ name: 'cognito_client_id', type: 'text', nullable: true })
  cognitoClientId: string;

  @Column({ name: 'cognito_client_secret', type: 'text', nullable: true })
  cognitoClientSecret: string;

  @Column({ name: 'aws_region', type: 'text', nullable: true })
  awsRegion: string;

  @Column({ name: 'cognito_domain', type: 'text', nullable: true })
  cognitoDomain: string;

  @Column({ name: 'domain', type: 'text', nullable: true })
  domain: string;
}
