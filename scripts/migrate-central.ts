import { centralDataSource } from '../typeorm.config';

export async function migrateCentral() {
  try {
    console.log('Initializing central database connection...');
    await centralDataSource.initialize();
    
    console.log('Running central database migrations...');
    await centralDataSource.runMigrations();
    
    console.log('Central database migrations completed successfully!');
  } catch (error) {
    console.error('Error running central database migrations:', error);
    process.exit(1);
  } finally {
    if (centralDataSource.isInitialized) {
      await centralDataSource.destroy();
    }
  }
}

// Run if called directly
if (require.main === module) {
  migrateCentral();
} 