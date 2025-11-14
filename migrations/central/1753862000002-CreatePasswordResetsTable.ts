import { MigrationInterface, QueryRunner, Table } from 'typeorm';

export class CreatePasswordResetsTable1753862000002 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'password_resets',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
          { name: 'email', type: 'varchar', length: '255', isNullable: false },
          { name: 'token', type: 'varchar', length: '255', isNullable: false },
          { name: 'isUsed', type: 'boolean', isNullable: false, default: false },
          { name: 'tenant_id', type: 'varchar', isNullable: false },
          { name: 'expiresAt', type: 'timestamptz', isNullable: false },
          { name: 'createdAt', type: 'timestamp', isNullable: false, default: 'now()' }
        ],
        uniques: [
          { name: 'UQ_password_resets_token', columnNames: ['token'] }
        ]
      })
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('password_resets');
  }
} 