
import * as dotenv from 'dotenv';
import { DataSource } from 'typeorm';
import { Tenant } from './apps/api-gateway/src/modules/tenant/tenant.entity';
import { AddNewFieldsToSaasAppCredentials1700000000000 } from './migrations/AddNewFieldsToSaasAppCredentials';


dotenv.config();

async function migrateAllTenants() {
    console.log(
       {  host: process.env.POSTGRES_HOST || 'localhost',
        port: Number(process.env.POSTGRES_PORT) || 5432,
        username: process.env.POSTGRES_USER || 'postgres',
        password: process.env.POSTGRES_PASSWORD || 'password',
        database: process.env.POSTGRES_DB || 'sspm_central_db',}
    )

  // Central DB connection (adjust config as needed)
  const centralDb = new DataSource({
    type: 'postgres',
    host: process.env.POSTGRES_HOST || 'localhost',
    port: Number(process.env.POSTGRES_PORT) || 5432,
    username: process.env.POSTGRES_USER || 'postgres',
    password: process.env.POSTGRES_PASSWORD || 'password',
    database: process.env.POSTGRES_DB || 'sspm_central_db',
    entities: [Tenant],
  });
  await centralDb.initialize();
  const tenants = await centralDb.getRepository(Tenant).find();

  for (const tenant of tenants) {
    const tenantDb = new DataSource({
      type: 'postgres',
      host: tenant.dbHost,
      port: tenant.dbPort,
      username: tenant.dbUser,
      password: tenant.dbPassword,
      database: tenant.dbName,
      entities: [],
    });
    await tenantDb.initialize();
    const queryRunner = tenantDb.createQueryRunner();
    try {
      console.log(`Running migration for tenant: ${tenant.name}`);
      const migration = new AddNewFieldsToSaasAppCredentials1700000000000()
      await migration.up(queryRunner);
      console.log(`Migrations applied for tenant: ${tenant.name}`);
    } catch (err) {
      console.error(`Migration failed for tenant: ${tenant.name}`, err);
    } finally {
      await queryRunner.release();
      await tenantDb.destroy();
    }
  }
  await centralDb.destroy();
}

migrateAllTenants().then(() => console.log('All tenant migrations complete.')).catch(console.error); 