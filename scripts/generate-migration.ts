import { execSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';

const args = process.argv.slice(2);
const migrationName = args[0];
const type = args[1] || 'tenant'; // 'central' or 'tenant'

if (!migrationName) {
  console.error('❌ Please provide a migration name');
  console.log('Usage: npm run migration:generate <migration-name> [central|tenant]');
  process.exit(1);
}

const timestamp = Date.now();
const migrationFileName = `${timestamp}-${migrationName}.ts`;
const migrationDir = type === 'central' ? 'migrations/central' : 'migrations/tenant';
const migrationPath = path.join(migrationDir, migrationFileName);

// Create migration directory if it doesn't exist
if (!fs.existsSync(migrationDir)) {
  fs.mkdirSync(migrationDir, { recursive: true });
}

const migrationTemplate = `import { MigrationInterface, QueryRunner } from 'typeorm';

export class ${migrationName}${timestamp} implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Add your migration logic here
    // Example:
    // await queryRunner.query(\`CREATE TABLE example (id SERIAL PRIMARY KEY, name VARCHAR(255))\`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Add your rollback logic here
    // Example:
    // await queryRunner.query(\`DROP TABLE example\`);
  }
}
`;

fs.writeFileSync(migrationPath, migrationTemplate);

console.log(`✅ Generated ${type} migration: ${migrationPath}`);
console.log(`📝 Edit the file to add your migration logic`); 