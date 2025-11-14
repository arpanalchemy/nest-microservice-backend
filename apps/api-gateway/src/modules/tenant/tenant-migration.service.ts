import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Tenant } from './tenant.entity';

@Injectable()
export class TenantMigrationService {
  private readonly logger = new Logger(TenantMigrationService.name);

  async runMigrationsForTenant(tenant: Tenant): Promise<void> {
    this.logger.log(
      `Running migrations for tenant: ${tenant.name} (${tenant.dbName})`,
    );

    try {
      // Use file-based migration (more reliable in Docker)
      await this.runMigrationsFromFile(tenant);
      this.logger.log(`✅ Migrations completed for tenant: ${tenant.name}`);
    } catch (error) {
      this.logger.error(
        `❌ Migration failed for tenant: ${tenant.name}`,
        error,
      );
      throw error;
    }
  }

  private async runMigrationsFromFile(tenant: Tenant): Promise<void> {
    // Create a simple data source without entities or migrations
    const tenantDataSource = new DataSource({
      type: 'postgres',
      host: tenant.dbHost,
      port: tenant.dbPort,
      username: tenant.dbUser,
      password: tenant.dbPassword,
      database: tenant.dbName,
      entities: [],
      migrations: [],
      synchronize: false,
      logging: false,
    });

    try {
      await tenantDataSource.initialize();
      this.logger.log(`Connected to tenant database: ${tenant.dbName}`);

      // Run migrations manually using raw SQL
      await this.runMigrationsManually(tenantDataSource);
      this.logger.log('All migrations completed successfully');
    } finally {
      if (tenantDataSource.isInitialized) {
        await tenantDataSource.destroy();
      }
    }
  }

  private async runMigrationsManually(dataSource: DataSource): Promise<void> {
    const queryRunner = dataSource.createQueryRunner();

    try {
      await queryRunner.connect();

      // Enable UUID extension for generating UUIDs
      await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

      // Create migrations table if it doesn't exist
      await queryRunner.query(`
        CREATE TABLE IF NOT EXISTS "migrations" (
          "id" SERIAL PRIMARY KEY,
          "timestamp" BIGINT NOT NULL,
          "name" VARCHAR NOT NULL
        )
      `);

      // Check which migrations have already been run
      const executedMigrations = await queryRunner.query(`
        SELECT name FROM "migrations" ORDER BY timestamp
      `);

      const executedNames = executedMigrations.map((m: any) => m.name);

      // Run migrations in order
      // Add your tenant-specific migrations here
      const migrations = [
        { timestamp: 1753861000002, name: 'CreateUsersTable1753861000002' },
      ];

      for (const migration of migrations) {
        if (!executedNames.includes(migration.name)) {
          this.logger.log(`Running migration: ${migration.name}`);
          await this.runMigration(queryRunner, migration);

          // Record migration as executed
          await queryRunner.query(
            `
            INSERT INTO "migrations" (timestamp, name) VALUES ($1, $2)
          `,
            [migration.timestamp, migration.name],
          );

          this.logger.log(`Completed migration: ${migration.name}`);
        } else {
          this.logger.log(
            `Skipping already executed migration: ${migration.name}`,
          );
        }
      }
    } finally {
      await queryRunner.release();
    }
  }

  private async runMigration(
    queryRunner: any,
    migration: { timestamp: number; name: string },
  ): Promise<void> {
    switch (migration.name) {
      case 'CreateUsersTable1753861000002':
        await this.createUsersTable(queryRunner);
        break;
      // Add your custom migration cases here
      default:
        this.logger.warn(`Unknown migration: ${migration.name}`);
    }
  }

  private async createUsersTable(queryRunner: any): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "users" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "email" varchar NOT NULL,
        "name" varchar NOT NULL,
        "role" varchar NOT NULL DEFAULT 'read-only',
        "active" boolean NOT NULL DEFAULT true,
        "invited_by_id" uuid,
        "auth_method" varchar,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        "deleted_at" timestamptz,
        "reset_mfa_requested" boolean NOT NULL DEFAULT false,
        "last_activity" timestamp,
        "show_guide" boolean NOT NULL DEFAULT true,
        CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_users_email" UNIQUE ("email")
      )
    `);

    // Add foreign key constraint
    await queryRunner.query(`
      ALTER TABLE "users" 
      ADD CONSTRAINT "FK_users_invited_by_id" 
      FOREIGN KEY ("invited_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
    `);
  }
}
