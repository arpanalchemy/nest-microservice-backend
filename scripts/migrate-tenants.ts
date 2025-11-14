import { DataSource } from 'typeorm';
import { createTenantDataSource } from '../typeorm.config';
import { Tenant } from '../apps/api-gateway/src/modules/tenant/tenant.entity';
import * as dotenv from 'dotenv';

dotenv.config();

export async function migrateTenants() {
  // Connect to central database to get all tenants
  const centralDb = new DataSource({
    type: 'postgres',
    host: process.env.POSTGRES_HOST || 'localhost',
    port: Number(process.env.POSTGRES_PORT) || 5432,
    username: process.env.POSTGRES_USER || 'postgres',
    password: process.env.POSTGRES_PASSWORD || 'postgres',
    database: process.env.POSTGRES_DB || 'sspm_central_db',
    entities: [Tenant],
  });

  try {
    console.log('Connecting to central database...');
    await centralDb.initialize();
    
    const tenants = await centralDb.getRepository(Tenant).find();
    console.log(`Found ${tenants.length} tenants to migrate`);

    for (const tenant of tenants) {
      console.log(`\nMigrating tenant: ${tenant.name} (${tenant.dbName})`);
      
      const tenantDataSource = createTenantDataSource({
        host: tenant.dbHost,
        port: tenant.dbPort,
        username: tenant.dbUser,
        password: tenant.dbPassword,
        database: tenant.dbName,
      });

      try {
        await tenantDataSource.initialize();
        await tenantDataSource.runMigrations();
        console.log(`✅ Migrations completed for tenant: ${tenant.name}`);
      } catch (error) {
        console.error(`❌ Migration failed for tenant: ${tenant.name}`, error);
      } finally {
        if (tenantDataSource.isInitialized) {
          await tenantDataSource.destroy();
        }
      }
    }
    
    console.log('\n🎉 All tenant migrations completed!');
  } catch (error) {
    console.error('Error during tenant migrations:', error);
    process.exit(1);
  } finally {
    if (centralDb.isInitialized) {
      await centralDb.destroy();
    }
  }
}

// Run if called directly
if (require.main === module) {
  migrateTenants();
} 