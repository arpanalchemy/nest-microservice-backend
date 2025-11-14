import { MigrationInterface, QueryRunner, Table } from 'typeorm';

export class CreateInvitationsTable1753862000001 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'invitations',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
          { name: 'email', type: 'varchar', isNullable: false },
          { name: 'tenant_id', type: 'varchar', isNullable: false },
          { name: 'token', type: 'varchar', isNullable: false },
          { name: 'is_used', type: 'boolean', isNullable: false, default: false },
          { name: 'created_at', type: 'timestamp', isNullable: false, default: 'now()' },
          { name: 'updated_at', type: 'timestamp', isNullable: false, default: 'now()' },
          { name: 'name', type: 'varchar', isNullable: false },
          { name: 'invited_by_id', type: 'varchar', isNullable: true },
          { name: 'role', type: 'varchar', isNullable: false, default: "'read-only'" },
          { name: 'inviter_name', type: 'varchar', isNullable: false },
          { name: 'expires_at', type: 'timestamptz', isNullable: false },
          { name: 'deleted_at', type: 'timestamptz', isNullable: true }
        ]
      })
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('invitations');
  }
} 