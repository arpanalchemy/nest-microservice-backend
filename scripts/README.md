# Scripts Directory

## Overview

The `scripts` directory contains utility scripts for the SSPM backend application. These scripts automate common development, deployment, and maintenance tasks, providing a consistent and efficient workflow for managing the multi-tenant system.

## Purpose

- **Database Management**: Automated migration and database maintenance scripts
- **Development Workflow**: Local development setup and testing scripts
- **Deployment Automation**: Production deployment and configuration scripts
- **Maintenance Tasks**: Data cleanup, backup, and monitoring scripts
- **Multi-Tenant Operations**: Tenant creation, migration, and management scripts

## Structure

### Database Migration Scripts

#### Generate Migration Script
```typescript
// generate-migration.ts
import { execSync } from 'child_process';
import { join } from 'path';

const migrationName = process.argv[2];
if (!migrationName) {
  console.error('Migration name is required');
  process.exit(1);
}

const timestamp = Date.now();
const fileName = `${timestamp}-${migrationName}.ts`;
const filePath = join(__dirname, '..', 'migrations', fileName);

const template = `import { MigrationInterface, QueryRunner } from 'typeorm';

export class ${migrationName}${timestamp} implements MigrationInterface {
  name = '${migrationName}${timestamp}';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Migration logic here
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Rollback logic here
  }
}
`;

require('fs').writeFileSync(filePath, template);
console.log(`Migration created: ${filePath}`);
```

#### Migrate All Script
```typescript
// migrate-all.ts
import { DataSource } from 'typeorm';
import { TenantService } from '../src/modules/tenant/tenant.service';

async function migrateAll() {
  const dataSource = new DataSource({
    type: 'postgres',
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT),
    username: process.env.DB_USERNAME,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    entities: ['dist/**/*.entity{.ts,.js}'],
    migrations: ['dist/migrations/*{.ts,.js}'],
  });

  try {
    await dataSource.initialize();
    
    // Run central database migrations
    console.log('Running central database migrations...');
    await dataSource.runMigrations();
    
    // Run tenant migrations
    console.log('Running tenant migrations...');
    const tenantService = new TenantService();
    const tenants = await tenantService.getAllTenants();
    
    for (const tenant of tenants) {
      console.log(`Migrating tenant: ${tenant.id}`);
      await tenantService.runMigrationsForTenant(tenant);
    }
    
    console.log('All migrations completed successfully');
  } catch (error) {
    console.error('Migration failed:', error);
    process.exit(1);
  } finally {
    await dataSource.destroy();
  }
}

migrateAll();
```

#### Migrate Central Script
```typescript
// migrate-central.ts
import { DataSource } from 'typeorm';

async function migrateCentral() {
  const dataSource = new DataSource({
    type: 'postgres',
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT),
    username: process.env.DB_USERNAME,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    entities: ['dist/**/*.entity{.ts,.js}'],
    migrations: ['dist/migrations/central/*{.ts,.js}'],
  });

  try {
    await dataSource.initialize();
    console.log('Running central database migrations...');
    await dataSource.runMigrations();
    console.log('Central migrations completed successfully');
  } catch (error) {
    console.error('Central migration failed:', error);
    process.exit(1);
  } finally {
    await dataSource.destroy();
  }
}

migrateCentral();
```

#### Migrate Tenants Script
```typescript
// migrate-tenants.ts
import { TenantService } from '../src/modules/tenant/tenant.service';

async function migrateTenants() {
  const tenantService = new TenantService();
  
  try {
    const tenants = await tenantService.getAllTenants();
    console.log(`Found ${tenants.length} tenants to migrate`);
    
    for (const tenant of tenants) {
      console.log(`Migrating tenant: ${tenant.id} (${tenant.name})`);
      await tenantService.runMigrationsForTenant(tenant);
      console.log(`Tenant ${tenant.id} migrated successfully`);
    }
    
    console.log('All tenant migrations completed successfully');
  } catch (error) {
    console.error('Tenant migration failed:', error);
    process.exit(1);
  }
}

migrateTenants();
```

### Revert Scripts

#### Revert Central Script
```typescript
// revert-central.ts
import { DataSource } from 'typeorm';

async function revertCentral() {
  const dataSource = new DataSource({
    type: 'postgres',
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT),
    username: process.env.DB_USERNAME,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    entities: ['dist/**/*.entity{.ts,.js}'],
    migrations: ['dist/migrations/central/*{.ts,.js}'],
  });

  try {
    await dataSource.initialize();
    console.log('Reverting central database migrations...');
    await dataSource.undoLastMigration();
    console.log('Central migrations reverted successfully');
  } catch (error) {
    console.error('Central migration revert failed:', error);
    process.exit(1);
  } finally {
    await dataSource.destroy();
  }
}

revertCentral();
```

#### Revert Tenants Script
```typescript
// revert-tenants.ts
import { TenantService } from '../src/modules/tenant/tenant.service';

async function revertTenants() {
  const tenantService = new TenantService();
  
  try {
    const tenants = await tenantService.getAllTenants();
    console.log(`Found ${tenants.length} tenants to revert`);
    
    for (const tenant of tenants) {
      console.log(`Reverting tenant: ${tenant.id} (${tenant.name})`);
      await tenantService.revertMigrationsForTenant(tenant);
      console.log(`Tenant ${tenant.id} reverted successfully`);
    }
    
    console.log('All tenant migrations reverted successfully');
  } catch (error) {
    console.error('Tenant migration revert failed:', error);
    process.exit(1);
  }
}

revertTenants();
```

## Features

### Database Management
- Automated migration execution
- Multi-tenant migration support
- Migration rollback capabilities
- Database backup and restore

### Development Workflow
- Local environment setup
- Test data generation
- Development database seeding
- Code quality checks

### Deployment Automation
- Production deployment scripts
- Environment configuration
- Health checks and monitoring
- Rollback procedures

### Maintenance Tasks
- Data cleanup operations
- Performance optimization
- Log analysis and reporting
- System health monitoring

## Usage Patterns

### Running Scripts
```bash
# Generate new migration
npm run script:generate-migration -- CreateNewTable

# Run all migrations
npm run script:migrate-all

# Run central migrations only
npm run script:migrate-central

# Run tenant migrations only
npm run script:migrate-tenants

# Revert migrations
npm run script:revert-central
npm run script:revert-tenants
```

### Development Scripts
```bash
# Setup development environment
npm run script:setup-dev

# Generate test data
npm run script:generate-test-data

# Run code quality checks
npm run script:lint
npm run script:test

# Build application
npm run script:build
```

### Deployment Scripts
```bash
# Deploy to staging
npm run script:deploy-staging

# Deploy to production
npm run script:deploy-production

# Health check
npm run script:health-check

# Rollback deployment
npm run script:rollback
```

### Maintenance Scripts
```bash
# Clean up old data
npm run script:cleanup-data

# Backup databases
npm run script:backup-databases

# Analyze performance
npm run script:analyze-performance

# Generate reports
npm run script:generate-reports
```

## Configuration

### Script Configuration
```typescript
// script-config.ts
export interface ScriptConfig {
  database: {
    host: string;
    port: number;
    username: string;
    password: string;
    name: string;
  };
  tenants: {
    migrationPath: string;
    backupPath: string;
  };
  deployment: {
    staging: {
      url: string;
      environment: string;
    };
    production: {
      url: string;
      environment: string;
    };
  };
}
```

### Environment Variables
```bash
# Database Configuration
DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=postgres
DB_PASSWORD=password
DB_NAME=sspm

# Tenant Configuration
TENANT_MIGRATION_PATH=./migrations/tenant
TENANT_BACKUP_PATH=./backups

# Deployment Configuration
STAGING_URL=https://staging.sspm.com
PRODUCTION_URL=https://sspm.com
```

## Best Practices

### Script Design
- Keep scripts focused and single-purpose
- Use descriptive names and documentation
- Include proper error handling
- Implement logging and monitoring

### Error Handling
- Catch and handle all errors
- Provide meaningful error messages
- Implement rollback procedures
- Log errors for debugging

### Performance
- Optimize database operations
- Use batch processing for large datasets
- Monitor script execution time
- Implement progress reporting

### Security
- Validate all inputs
- Use secure database connections
- Handle sensitive data appropriately
- Implement access controls

## Monitoring and Debugging

### Script Logging
```typescript
// script-logging.ts
export class ScriptLogger {
  static info(message: string, data?: any): void {
    console.log(`[INFO] ${new Date().toISOString()}: ${message}`, data || '');
  }

  static error(message: string, error?: any): void {
    console.error(`[ERROR] ${new Date().toISOString()}: ${message}`, error || '');
  }

  static progress(current: number, total: number): void {
    const percentage = Math.round((current / total) * 100);
    console.log(`[PROGRESS] ${percentage}% (${current}/${total})`);
  }
}
```

### Performance Monitoring
```typescript
// script-performance.ts
export class PerformanceMonitor {
  private startTime: number;

  constructor() {
    this.startTime = Date.now();
  }

  logDuration(operation: string): void {
    const duration = Date.now() - this.startTime;
    console.log(`[PERFORMANCE] ${operation} completed in ${duration}ms`);
  }
}
```

## Troubleshooting

### Common Issues
- Database connection problems
- Migration conflicts
- Permission issues
- Environment configuration problems

### Debugging
- Enable verbose logging
- Check environment variables
- Verify database connectivity
- Test scripts locally

### Recovery
- Restore from backups
- Rollback failed operations
- Fix data inconsistencies
- Re-run successful operations

## Future Enhancements

### Planned Features
- Advanced backup strategies
- Automated testing scripts
- Performance optimization tools
- Monitoring and alerting

### Script Improvements
- Better error handling
- Enhanced logging
- Performance optimization
- Security enhancements 