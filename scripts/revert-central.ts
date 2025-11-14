import { centralDataSource } from '../typeorm.config';

async function revertCentral() {
  try {
    console.log('Initializing central database connection...');
    await centralDataSource.initialize();
    
    console.log('Reverting last central database migration...');
    await centralDataSource.undoLastMigration();
    
    console.log('Central database migration reverted successfully!');
  } catch (error) {
    console.error('Error reverting central database migration:', error);
    process.exit(1);
  } finally {
    if (centralDataSource.isInitialized) {
      await centralDataSource.destroy();
    }
  }
}

revertCentral(); 