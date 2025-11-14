import { migrateCentral } from './migrate-central';
import { migrateTenants } from './migrate-tenants';

async function migrateAll() {
  try {
    console.log('🚀 Starting migration process...\n');
    
    // First migrate central database
    console.log('📊 Migrating central database...');
    await migrateCentral();
    
    // Then migrate all tenant databases
    console.log('\n🏢 Migrating tenant databases...');
    await migrateTenants();
    
    console.log('\n🎉 All migrations completed successfully!');
  } catch (error) {
    console.error('❌ Migration process failed:', error);
    process.exit(1);
  }
}

// Run if called directly
if (require.main === module) {
  migrateAll();
} 