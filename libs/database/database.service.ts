import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { User } from '../entity/user.entity';
import { Product } from '../entity/product.entity';

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  private readonly logger = new Logger(DatabaseService.name);
  private tenantConnections = new Map<string, DataSource>();

  async getTenantConnection(
    tenantId: string,
    tenantDbName: string,
  ): Promise<DataSource> {
    // Check if connection already exists
    if (this.tenantConnections.has(tenantId)) {
      const connection = this.tenantConnections.get(tenantId);
      if (connection?.isInitialized) {
        return connection;
      }
    }

    // Create new connection
    const connection = new DataSource({
      type: 'postgres',
      name: `tenant_${tenantId}`,
      host: process.env.POSTGRES_HOST || 'localhost',
      port: process.env.POSTGRES_PORT
        ? parseInt(process.env.POSTGRES_PORT)
        : 5432,
      username: process.env.POSTGRES_USER || 'postgres',
      password: process.env.POSTGRES_PASSWORD || 'postgres',
      database: tenantDbName,
      entities: [User, Product], // Add your tenant-specific entities here
      synchronize: false,
    });

    try {
      await connection.initialize();
      this.tenantConnections.set(tenantId, connection);
      this.logger.log(`Created new database connection for tenant ${tenantId}`);
      return connection;
    } catch (error) {
      this.logger.error(
        `Failed to create database connection for tenant ${tenantId}`,
        error,
      );
      throw error;
    }
  }

  async onModuleDestroy() {
    // Close all tenant connections when the module is destroyed
    for (const [tenantId, connection] of this.tenantConnections.entries()) {
      if (connection.isInitialized) {
        await connection.destroy();
        this.logger.log(`Closed database connection for tenant ${tenantId}`);
      }
    }
    this.tenantConnections.clear();
  }
}
