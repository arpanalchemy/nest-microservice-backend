# NestJS Microservice Backend Boilerplate

A production-ready NestJS microservice backend template with multi-tenant database architecture, authentication, authorization, and infrastructure-as-code support.

## 🚀 Features

### Platform-Level Scaffolding

- **Multi-Tenant Database Architecture**
  - Central database for tenant management
  - Per-tenant database isolation
  - Automated tenant database migration system
  - TypeORM integration with dynamic connection management

- **Authentication & Authorization**
  - JWT-based authentication
  - AWS Cognito integration
  - Role-Based Access Control (RBAC)
  - User invitation system
  - Password reset functionality
  - SSO support

- **Microservice Architecture**
  - API Gateway (REST API)
  - User Service (gRPC)
  - gRPC communication between services
  - Service discovery configuration

- **Infrastructure & DevOps**
  - Pulumi infrastructure-as-code (AWS)
  - Docker containerization
  - Docker Compose for local development
  - Jenkins CI/CD pipeline
  - ECS deployment configuration
  - ECR container registry setup

- **Core Utilities**
  - Rate limiting (incoming & outgoing)
  - Request/response interceptors
  - Global exception filters
  - Validation pipes
  - Query utilities (pagination, search, sorting)
  - Error handling services
  - HTTP client with retry logic

- **Database & Caching**
  - PostgreSQL (central + tenant databases)
  - Redis integration
  - Migration system (central & tenant)
  - Database connection pooling

## 📁 Project Structure

```
├── apps/
│   ├── api-gateway/          # Main REST API gateway
│   └── user-service/          # User management microservice (gRPC)
├── libs/                      # Shared libraries
│   ├── database/              # Database service & module
│   ├── decorators/            # Custom decorators
│   ├── dto/                   # Data Transfer Objects
│   ├── entity/                # TypeORM entities
│   ├── exceptions/            # Custom exceptions
│   ├── filters/               # Exception filters
│   ├── guards/                # Auth & rate limit guards
│   ├── interceptors/          # Request/response interceptors
│   ├── interfaces/            # TypeScript interfaces
│   ├── pipes/                 # Validation pipes
│   ├── proto/                 # gRPC proto definitions
│   ├── services/              # Shared services
│   └── utils/                 # Utility functions
├── infrastructure/            # Pulumi infrastructure code
├── migrations/
│   ├── central/               # Central DB migrations
│   └── tenant/                # Tenant DB migrations
├── scripts/                   # Migration & utility scripts
└── docker-compose.yml         # Local development setup
```

## 🛠️ Getting Started

### Prerequisites

- Node.js 18+ and npm
- PostgreSQL 14+
- Redis
- Docker & Docker Compose (optional)
- AWS CLI (for infrastructure deployment)

### Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd nest-microservice-backend
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Set up environment variables**
   ```bash
   cp env.example .env
   # Edit .env with your configuration
   ```

4. **Set up databases**
   ```bash
   # Create central database
   createdb central_db
   
   # Start Redis (if using Docker)
   docker-compose up -d redis
   ```

5. **Run migrations**
   ```bash
   # Central database migrations
   npm run migration:run:central
   
   # Tenant migrations are run automatically when tenants are created
   ```

6. **Start services**
   ```bash
   # Development mode (all services)
   npm run dev
   
   # Or start individually
   npm run dev:api-gateway
   npm run dev:user-service
   ```

### Docker Setup

```bash
# Start all services with Docker Compose
docker-compose up -d

# View logs
docker-compose logs -f
```

## 📝 Configuration

### Environment Variables

Key configuration options (see `env.example` for full list):

- **Database**: `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`
- **Redis**: `REDIS_HOST`, `REDIS_PORT`
- **AWS Cognito**: `AWS_COGNITO_USER_POOL_ID`, `AWS_COGNITO_CLIENT_ID`
- **JWT**: `JWT_SECRET`, `JWT_EXPIRATION`
- **Services**: `USER_SERVICE_URL`

### Multi-Tenant Setup

1. Create a tenant via the API or directly in the database
2. Tenant database is automatically created and migrated
3. Tenant-specific data is isolated in separate databases

## 🏗️ Architecture

### Multi-Tenant Database Pattern

- **Central Database**: Stores tenant metadata, users, invitations, password resets
- **Tenant Databases**: Isolated databases per tenant for tenant-specific data
- **Dynamic Connections**: TypeORM connections are created dynamically per tenant

### Microservice Communication

- **API Gateway** ↔ **User Service**: gRPC
- Services communicate via gRPC with tenant context in metadata

### Authentication Flow

1. User authenticates via Cognito or JWT
2. JWT token includes tenant context
3. Guards validate token and extract tenant/user info
4. Services use tenant context for database routing

## 🔧 Development

### Adding a New Module

1. Generate module:
   ```bash
   nest generate module modules/your-module
   nest generate service modules/your-module
   nest generate controller modules/your-module
   ```

2. Add to `app.module.ts` imports

3. Create entity in `libs/entity/` if needed

4. Add migration if schema changes required

### Adding a New Microservice

1. Create new app in `apps/your-service/`
2. Configure in `nest-cli.json`
3. Add gRPC proto definition in `libs/proto/`
4. Update service discovery configuration
5. Add Dockerfile and update docker-compose.yml
6. Update infrastructure code if deploying to AWS

### Database Migrations

**Central Database:**
```bash
npm run migration:generate -- --name YourMigrationName
npm run migration:run:central
```

**Tenant Databases:**
- Migrations are defined in `migrations/tenant/`
- Run automatically when tenant is created
- Can be run manually via `TenantMigrationService`

## 🚢 Deployment

### Infrastructure (Pulumi)

```bash
cd infrastructure
npm install
pulumi up
```

### Docker

```bash
# Build images
docker build -f Dockerfile.api-gateway -t api-gateway .
docker build -f Dockerfile.user-service -t user-service .

# Or use docker-compose
docker-compose build
docker-compose up -d
```

### CI/CD

The project includes a Jenkinsfile for CI/CD pipeline:
- Build and test
- Docker image creation
- ECR push
- ECS deployment

## 📚 Key Libraries & Services

### Platform Modules

- **AuthModule**: JWT authentication, Cognito integration
- **RbacModule**: Role-based access control
- **TenantModule**: Multi-tenant management
- **UserModule**: User CRUD operations
- **InvitationModule**: User invitation system
- **PasswordResetModule**: Password reset flow

### Shared Services

- **DatabaseService**: Multi-tenant database connection management
- **IncomingRateLimiterService**: API rate limiting
- **RateLimiterService**: Outgoing API rate limiting
- **HttpClientService**: HTTP client with retry logic
- **MonitoringService**: Service health monitoring

## 🔒 Security

- JWT token validation
- Role-based access control
- Rate limiting on endpoints
- Input validation via class-validator
- SQL injection protection (TypeORM parameterized queries)
- CORS configuration
- Environment variable security

## 🧪 Testing

```bash
# Unit tests
npm test

# E2E tests
npm run test:e2e

# Coverage
npm run test:cov
```

## 📖 API Documentation

API documentation is available via Swagger when running in development mode:
- API Gateway: `http://localhost:3000/api/docs`

## 🤝 Contributing

1. Create a feature branch
2. Make your changes
3. Add tests
4. Submit a pull request

## 📄 License

[Your License Here]

## 🆘 Support

For issues and questions:
- Check existing documentation
- Review code comments
- Open an issue in the repository

---

**Note**: This is a boilerplate template. Remove domain-specific code and customize for your use case.

