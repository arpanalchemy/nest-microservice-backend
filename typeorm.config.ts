import { DataSource } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import * as dotenv from 'dotenv';

dotenv.config();

const configService = new ConfigService();

// Central database configuration
export const centralDataSource = new DataSource({
  type: 'postgres',
  host: configService.get('POSTGRES_HOST') || 'localhost',
  port: parseInt(configService.get('POSTGRES_PORT') || '5432'),
  username: configService.get('POSTGRES_USER') || 'postgres',
  password: configService.get('POSTGRES_PASSWORD') || 'postgres',
  database: configService.get('POSTGRES_DB') || 'sspm_central_db',
  entities: [
    'apps/api-gateway/src/modules/tenant/tenant.entity.ts',
    'apps/api-gateway/src/modules/user-tenant-map/user-tenant-map.entity.ts',
    'apps/api-gateway/src/modules/invitation/invitation.entity.ts',
    'apps/api-gateway/src/modules/password-reset/password-reset.entity.ts',
  ],
  migrations: ['migrations/central/*.ts'],
  migrationsTableName: 'migrations',
  synchronize: false,
  logging: true,
});

// Tenant database configuration (template)
export const createTenantDataSource = (tenantConfig: {
  host: string;
  port: number;
  username: string;
  password: string;
  database: string;
}) => {
  return new DataSource({
    type: 'postgres',
    host: tenantConfig.host,
    port: tenantConfig.port,
    username: tenantConfig.username,
    password: tenantConfig.password,
    database: tenantConfig.database,
    entities: [], // No entities needed for migrations only
    migrations: ['migrations/tenant/*.ts'],
    migrationsTableName: 'migrations',
    synchronize: false,
    logging: true,
  });
};

export default centralDataSource; 