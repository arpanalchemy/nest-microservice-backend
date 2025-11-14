import { Injectable, Logger, Inject } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { Tenant } from './tenant.entity';
import { CreateTenantDto } from './tenant.dto';
import { TenantMigrationService } from './tenant-migration.service';
// import { DatabaseService } from '../database/database.service';
// import { KmsService } from '../services/kms.service';

@Injectable()
export class TenantService {
  private tenantConnections = new Map<string, DataSource>();
  private readonly logger = new Logger(TenantService.name);

  constructor(
    @InjectRepository(Tenant, 'central_db')
    private tenantRepository: Repository<Tenant>,
    private tenantMigrationService: TenantMigrationService,
    // private databaseService: DatabaseService,
    // private kmsService: KmsService
  ) {}

  async findAll(): Promise<Tenant[]> {
    return this.tenantRepository.find({
      select: ['id', 'tenantId', 'name', 'dbName', 'createdAt', 'active', 'domain'],
    });
  }

  async findById(id: string): Promise<Tenant | null> {
    // console.log( {id: `${id}`})

    const data = await this.tenantRepository.findOne({
      where: { id },
    });
    // console.log('data--->', data)
    return data;
  }

  findByTenantId(tenantId: string): Promise<Tenant | null> {
    return this.tenantRepository.findOne({
      where: { tenantId },
    });
  }

  async create(createTenantDto: CreateTenantDto): Promise<Tenant> {
    // Generate tenant database name
    const dbName = `tenant_${createTenantDto.name
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '_')}_${Date.now()}`;


    // Create tenant record
    const tenant = new Tenant();
    tenant.id = uuidv4();
    tenant.tenantId = uuidv4();
    tenant.name = createTenantDto.name;
    tenant.dbName = dbName;
    tenant.dbHost = String(process.env.POSTGRES_HOST);
    tenant.dbPort = Number(process.env.POSTGRES_PORT);
    tenant.dbUser = String(process.env.POSTGRES_USER);
    tenant.dbPassword = String(process.env.POSTGRES_PASSWORD);

    // Set Cognito configuration from DTO or environment variables
    tenant.cognitoUserPoolId = createTenantDto.cognitoUserPoolId || process.env.AWS_COGNITO_USER_POOL_ID || '';
    tenant.cognitoClientId = createTenantDto.cognitoClientId || process.env.AWS_COGNITO_CLIENT_ID || '';
    tenant.cognitoClientSecret = createTenantDto.cognitoClientSecret || process.env.AWS_COGNITO_CLIENT_SECRET || '';
    tenant.awsRegion = createTenantDto.awsRegion || process.env.AWS_REGION || '';
    tenant.cognitoDomain = createTenantDto.cognitoDomain || process.env.AWS_COGNITO_DOMAIN || 
      `${tenant.cognitoUserPoolId}.auth.${tenant.awsRegion}.amazoncognito.com`;

    // Validate that all required Cognito configuration is present
    if (!tenant.cognitoUserPoolId || !tenant.cognitoClientId || !tenant.cognitoClientSecret || !tenant.awsRegion || !tenant.cognitoDomain) {
      throw new Error('Tenant Cognito configuration is incomplete. Please provide all required Cognito configuration or ensure environment variables are set.');
    }

    // Log tenant creation (excluding sensitive credentials)
    this.logger.log(`Creating tenant: ${tenant.name} with database: ${tenant.dbName}`);

    // todo: Encrypt database credentials before saving
    // tenant.dbUser = await this.kmsService.encrypt(this.configService.get<string>('POSTGRES_USER', 'postgres'));
    // tenant.dbPassword = await this.kmsService.encrypt(this.configService.get<string>('POSTGRES_PASSWORD', 'postgres'));

    try {
      // Create the physical database
      await this.createTenantDatabase(tenant);
      this.logger.log(`Database created successfully: ${tenant.dbName}`);

      // Run migrations on the new tenant database
      await this.tenantMigrationService.runMigrationsForTenant(tenant);
      this.logger.log(`Migrations completed successfully for: ${tenant.dbName}`);

      // Save tenant in central database
      const savedTenant = await this.tenantRepository.save(tenant);
      this.logger.log(`Tenant saved to central database: ${tenant.name}`);

      return savedTenant;
    } catch (error) {
      this.logger.error(`Failed to create tenant: ${tenant.name}`, error);
      
      // Clean up database if it was created but migration failed
      try {
        await this.cleanupTenantDatabase(tenant);
        this.logger.log(`Cleaned up database after failure: ${tenant.dbName}`);
      } catch (cleanupError) {
        this.logger.error(`Failed to cleanup database: ${tenant.dbName}`, cleanupError);
      }
      
      throw error;
    }
  }

  private async createTenantDatabase(tenant: Tenant): Promise<void> {
    // Validate database name to prevent SQL injection
    if (!this.isValidDatabaseName(tenant.dbName)) {
      throw new Error(`Invalid database name: ${tenant.dbName}`);
    }

    // Connect to postgres database to create a new database
    const pgConnection = new DataSource({
      type: 'postgres',
      host: tenant.dbHost,
      port: tenant.dbPort,
      username: tenant.dbUser,
      password: tenant.dbPassword,
      database: 'postgres', // Default postgres database
    });

    this.logger.log(`Initializing connection to create tenant database: ${tenant.dbName}`);

    await pgConnection.initialize();

    try {
      // Use PostgreSQL identifier quoting to prevent SQL injection
      // Double quotes escape identifiers in PostgreSQL
      const escapedDbName = `"${tenant.dbName.replace(/"/g, '""')}"`;
      await pgConnection.query(`CREATE DATABASE ${escapedDbName}`);
      this.logger.log(`Created database ${tenant.dbName}`);
    } catch (error) {
      this.logger.error(`Failed to create database ${tenant.dbName}`, error);
      throw error;
    } finally {
      await pgConnection.destroy();
    }
  }

  private isValidDatabaseName(dbName: string): boolean {
    // PostgreSQL database names must:
    // - Only contain alphanumeric characters, underscores, and hyphens
    // - Not start with a number
    // - Be between 1 and 63 characters
    // - Not be a reserved keyword
    const dbNameRegex = /^[a-z_][a-z0-9_-]{0,62}$/i;
    return dbNameRegex.test(dbName) && dbName.length <= 63;
  }

  private async cleanupTenantDatabase(tenant: Tenant): Promise<void> {
    // Validate database name to prevent SQL injection
    if (!this.isValidDatabaseName(tenant.dbName)) {
      throw new Error(`Invalid database name: ${tenant.dbName}`);
    }

    const pgConnection = new DataSource({
      type: 'postgres',
      host: tenant.dbHost,
      port: tenant.dbPort,
      username: tenant.dbUser,
      password: tenant.dbPassword,
      database: 'postgres', // Default postgres database
    });

    try {
      await pgConnection.initialize();
      
      // Use PostgreSQL identifier quoting to prevent SQL injection
      const escapedDbName = `"${tenant.dbName.replace(/"/g, '""')}"`;
      await pgConnection.query(`DROP DATABASE IF EXISTS ${escapedDbName}`);
      this.logger.log(`Dropped database: ${tenant.dbName}`);
    } catch (error) {
      this.logger.error(`Failed to cleanup database: ${tenant.dbName}`, error);
      throw error;
    } finally {
      await pgConnection.destroy();
    }
  }

  // private async initializeTenantSchema(tenant: Tenant): Promise<void> {
  //   try {
  //     // Get connection to tenant database
  //     const connection = await this.databaseService.getConnectionForTenant(tenant.id);

  //     // Synchronize schema
  //     await connection.synchronize();

  //     this.logger.log(`Initialized schema for tenant ${tenant.name}`);
  //   } catch (error) {
  //     this.logger.error(`Failed to initialize schema for tenant ${tenant.name}`, error);
  //     throw error;
  //   }
  // }

  async update(id: string, tenant: Partial<Tenant>): Promise<Tenant | null> {
    // todo: If credentials are being updated, encrypt them
    // if (tenant.dbUser) {
    //   tenant.dbUser = await this.kmsService.encrypt(tenant.dbUser);
    // }
    // if (tenant.dbPassword) {
    //   tenant.dbPassword = await this.kmsService.encrypt(tenant.dbPassword);
    // }

    await this.tenantRepository.update(id, tenant);
    return this.findById(id);
  }

  async delete(id: string): Promise<void> {
    await this.tenantRepository.delete(id);
  }
}
