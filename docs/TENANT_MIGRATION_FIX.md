# Tenant Migration Fix - Missing Tables Issue

## Problem Identified

The tenant creation process was only running 3 basic migrations from the `migrations/tenant/` folder, but there were additional migrations in the root `migrations/` folder that add important fields to the `saas_app_credentials` table. These migrations were not being run for new tenants, causing missing fields and functionality.

## Missing Migrations

The following migrations were not being applied to new tenant databases:

1. **AddDiscoveryIdToSaasAppCredentials** - Adds `discovery_id` foreign key to `saas_app_credentials`
2. **AddDiscoveryIsConnectedAndSaasAppId** - Adds `isConnected` and `saasAppId` fields to `discovery` table
3. **AddIntegrationManagementFields** - Adds integration management fields to `saas_app_credentials`
4. **AddIsActiveToSaasAppCredentials** - Adds `is_active` field to `saas_app_credentials`
5. **AddNewFieldsToSaasAppCredentials** - Adds multiple fields including `open_issues`, `scan_frequency`, `risk_score`, `tags`, `last_scanned`, `is_active`

## Solution Implemented

### 1. Updated Tenant Migration Service

**File**: `apps/api-gateway/src/modules/tenant/tenant-migration.service.ts`

- Added imports for all missing migration classes
- Updated the programmatic migration method to run all migrations in the correct order
- Added comprehensive logging for each migration step

### 2. Improved Migration Logic

**File**: `apps/api-gateway/src/modules/tenant/tenant-migration.service.ts`

- Switched to use the same approach as the migration scripts (`createTenantDataSource`)
- Uses TypeORM's built-in migration runner to run all migrations in `migrations/tenant/*.ts`
- Automatically creates the `migrations` table and runs all tenant-specific migrations
- Simplified approach that matches the working script implementation
- Added comprehensive logging for each migration step

### 3. Added Missing Migration

**File**: `migrations/tenant/1753861000004-CreateScanHistoryTable.ts`

- Created missing migration for `scan_history` table
- Matches the exact structure of existing tenant databases
- Includes proper foreign key relationships to both `saas_app_credentials` and `users` tables
- Creates `scan_history_type_enum` enum type with values: 'System', 'Manual', 'Scheduled'
- Stores scan history data with user tracking and type classification
- Foreign keys: `FK_scan_history_saas_app_credential_id` and `FK_scan_history_user_id`

### 4. Fixed Table Structure Issues

**File**: `migrations/tenant/1753861000003-CreateSaasAppCredentialsTable.ts`

- Updated to include all 14 columns from the beginning (instead of adding them later)
- Includes all fields: `is_active`, `open_issues`, `scan_frequency`, `risk_score`, `tags`, `last_scanned`
- Matches existing tenant structure exactly

**File**: `migrations/tenant/1753861000004-CreateScanHistoryTable.ts`

- Smart migration that handles both creation and fixing of `scan_history` table
- Detects if table exists with wrong structure and fixes it automatically
- Drops and recreates table with correct 5-column structure if needed
- Includes both foreign key relationships: `FK_scan_history_saas_app_credential_id` and `FK_scan_history_user_id`
- Ensures compatibility with existing tenant structure

## How to Apply the Fix

### For New Tenants
The fix is automatically applied to all new tenants created after the deployment. The migration service now:

1. Uses the same approach as the working migration scripts
2. Runs all migrations in `migrations/tenant/*.ts` folder
3. Automatically creates the `migrations` table
4. Uses TypeORM's built-in migration runner for reliability
5. Provides detailed logging for each migration step

## Expected Results

After applying the fix, each tenant database should have:

### `discovery` table with fields:
- `id` (uuid, primary key)
- `createdAt` (timestamptz)
- `updatedAt` (timestamptz)
- `isConnected` (boolean, default: false)
- `saasAppId` (uuid, nullable)

### `saas_app_credentials` table with fields:
- `id` (uuid, primary key)
- `saas_app_id` (uuid)
- `connection_name` (text, nullable)
- `description` (text, nullable)
- `client_id` (text, nullable)
- `discovery_id` (uuid, nullable) - **NEW**
- `created_at` (timestamptz)
- `updated_at` (timestamptz)
- `is_active` (boolean, default: true) - **NEW**
- `open_issues` (integer, default: 0) - **NEW**
- `scan_frequency` (varchar, default: 'Daily') - **NEW**
- `risk_score` (integer, default: 0) - **NEW**
- `tags` (text[], default: '{}') - **NEW**
- `last_scanned` (timestamp, nullable) - **NEW**

### `scan_history` table with fields:
- `id` (uuid, primary key, default: uuid_generate_v4())
- `user_id` (uuid, nullable)
- `saas_app_credential_id` (uuid, foreign key to saas_app_credentials)
- `type` (varchar, default: 'System'::scan_history_type_enum)
- `created_at` (timestamptz, default: now())

### `users` table with fields:
- `id` (uuid, primary key)
- `email` (varchar, unique)
- `name` (varchar)
- `role` (varchar, default: 'read-only')
- `active` (boolean, default: true)
- `invited_by_id` (uuid, nullable)
- `auth_method` (varchar, nullable)
- `created_at` (timestamptz)
- `updated_at` (timestamptz)
- `deleted_at` (timestamptz, nullable)
- `reset_mfa_requested` (boolean, default: false)
- `last_activity` (timestamp, nullable)
- `show_guide` (boolean, default: true)

## Verification

To verify the fix is working:

1. Create a new tenant through the API
2. Check the tenant database to ensure all tables are created (including `migrations` table)
3. Verify that the tenant database has the same structure as existing tenants
4. Confirm that no "relation already exists" errors occur
5. Check that the `migrations` table is created and populated

## Migration Order

The migrations are run in this specific order to avoid dependency issues:

1. CreateDiscoveryTable
2. CreateUsersTable
3. CreateSaasAppCredentialsTable (with all 14 columns)
4. CreateScanHistoryTable (smart migration that handles both creation and fixing)

**Note**: The root migration files (`AddDiscoveryIdToSaasAppCredentials`, `AddIntegrationManagementFields`, etc.) are no longer needed for new tenants since the `CreateSaasAppCredentialsTable` migration now includes all fields from the beginning.

## Error Handling

- Each migration step is logged for debugging
- If any migration fails, the process stops and provides detailed error information
- Database cleanup is performed if tenant creation fails
- Existing tenant update script includes safety checks for table existence
