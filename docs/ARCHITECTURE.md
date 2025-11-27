# Architecture Diagram

## System Architecture Overview

This document provides a comprehensive architecture diagram of the NestJS Microservice Backend system.

```mermaid
graph TB
    subgraph "External Systems"
        Client[Client Applications<br/>Web/Mobile]
        Cognito[AWS Cognito<br/>Authentication Provider]
    end

    subgraph "API Gateway Layer"
        API[API Gateway<br/>Port: 3000<br/>REST API]
        
        subgraph "API Gateway Modules"
            AuthMod[Auth Module<br/>JWT/Cognito]
            UserMod[User Module<br/>gRPC Client]
            TenantMod[Tenant Module]
            InviteMod[Invitation Module]
            PwdResetMod[Password Reset Module]
            RbacMod[RBAC Module]
            CognitoMod[Cognito Module]
            UserTenantMod[User-Tenant Map Module]
        end
        
        API --> AuthMod
        API --> UserMod
        API --> TenantMod
        API --> InviteMod
        API --> PwdResetMod
        API --> RbacMod
        API --> CognitoMod
        API --> UserTenantMod
    end

    subgraph "Microservices Layer"
        UserSvc[User Service<br/>Port: 50051<br/>gRPC Server]
        
        subgraph "User Service Modules"
            UserSvcMod[User Module<br/>CRUD Operations]
        end
        
        UserSvc --> UserSvcMod
    end

    subgraph "Data Layer"
        CentralDB[(Central Database<br/>PostgreSQL<br/>Tenants, Users,<br/>Invitations,<br/>Password Resets)]
        
        subgraph "Tenant Databases"
            TenantDB1[(Tenant DB 1<br/>PostgreSQL)]
            TenantDB2[(Tenant DB 2<br/>PostgreSQL)]
            TenantDB3[(Tenant DB N<br/>PostgreSQL)]
        end
        
        Redis[(Redis Cache<br/>Rate Limiting<br/>Session Storage)]
    end

    subgraph "Infrastructure Layer"
        VPC[AWS VPC]
        ECS[ECS Cluster]
        ALB[Application Load Balancer]
        ECR[ECR Container Registry]
        RDS[(RDS PostgreSQL)]
        ElastiCache[(ElastiCache Redis)]
    end

    subgraph "Shared Libraries"
        Libs[Shared Libraries<br/>libs/]
        
        subgraph "Library Components"
            Proto[gRPC Proto Definitions]
            Entities[TypeORM Entities]
            DTOs[Data Transfer Objects]
            Guards[Auth & Rate Limit Guards]
            Interceptors[Request/Response Interceptors]
            Filters[Exception Filters]
            Services[Shared Services]
            Utils[Utility Functions]
        end
        
        Libs --> Proto
        Libs --> Entities
        Libs --> DTOs
        Libs --> Guards
        Libs --> Interceptors
        Libs --> Filters
        Libs --> Services
        Libs --> Utils
    end

    %% Client connections
    Client -->|HTTPS/REST| API
    Client -->|OAuth/OIDC| Cognito

    %% API Gateway to Cognito
    API -->|Validate Tokens| Cognito
    CognitoMod -->|User Management| Cognito

    %% API Gateway to User Service
    UserMod -->|gRPC<br/>with Tenant Context| UserSvc

    %% API Gateway to Databases
    API -->|TypeORM Connection| CentralDB
    TenantMod -->|Manage Tenants| CentralDB
    InviteMod -->|Store Invitations| CentralDB
    PwdResetMod -->|Store Reset Tokens| CentralDB
    UserTenantMod -->|User-Tenant Mapping| CentralDB

    %% User Service to Tenant Databases
    UserSvcMod -->|Dynamic Connection<br/>per Tenant| TenantDB1
    UserSvcMod -->|Dynamic Connection<br/>per Tenant| TenantDB2
    UserSvcMod -->|Dynamic Connection<br/>per Tenant| TenantDB3

    %% Redis connections
    API -->|Rate Limiting| Redis
    UserSvc -->|Caching| Redis

    %% Infrastructure connections
    VPC --> ECS
    ECS --> ALB
    ALB --> API
    ECS --> UserSvc
    ECR -->|Container Images| ECS
    ECS -->|Database Connection| RDS
    ECS -->|Cache Connection| ElastiCache

    %% Shared libraries usage
    API -.->|Uses| Libs
    UserSvc -.->|Uses| Libs

    style API fill:#4A90E2,stroke:#2E5C8A,stroke-width:3px,color:#fff
    style UserSvc fill:#50C878,stroke:#2E7D4E,stroke-width:3px,color:#fff
    style CentralDB fill:#FF6B6B,stroke:#C92A2A,stroke-width:2px,color:#fff
    style Redis fill:#FF6B6B,stroke:#C92A2A,stroke-width:2px,color:#fff
    style Cognito fill:#FFA500,stroke:#CC8500,stroke-width:2px,color:#fff
    style VPC fill:#9B59B6,stroke:#6C3483,stroke-width:2px,color:#fff
```

## Communication Flow Diagram

```mermaid
sequenceDiagram
    participant Client
    participant API as API Gateway
    participant Auth as Auth Module
    participant Cognito as AWS Cognito
    participant UserMod as User Module<br/>(API Gateway)
    participant UserSvc as User Service<br/>(gRPC)
    participant CentralDB as Central DB
    participant TenantDB as Tenant DB

    Note over Client,TenantDB: Authentication Flow
    Client->>API: POST /api/auth/login
    API->>Auth: Validate Credentials
    Auth->>Cognito: Authenticate User
    Cognito-->>Auth: JWT Token
    Auth-->>API: Token + User Info
    API-->>Client: JWT Token

    Note over Client,TenantDB: User Creation Flow
    Client->>API: POST /api/users<br/>(with JWT + Tenant Context)
    API->>Auth: Validate JWT Token
    Auth->>Cognito: Verify Token
    Cognito-->>Auth: Token Valid
    Auth-->>API: User + Tenant Info
    API->>UserMod: Create User Request
    UserMod->>UserSvc: gRPC CreateUser<br/>(with Tenant Metadata)
    UserSvc->>CentralDB: Get Tenant DB Info
    CentralDB-->>UserSvc: Tenant DB Name
    UserSvc->>TenantDB: Create User<br/>(Dynamic Connection)
    TenantDB-->>UserSvc: User Created
    UserSvc-->>UserMod: User Response
    UserMod-->>API: User Data
    API-->>Client: 201 Created

    Note over Client,TenantDB: User Query Flow
    Client->>API: GET /api/users<br/>(with JWT + Tenant Context)
    API->>Auth: Validate JWT
    Auth-->>API: Tenant Context
    API->>UserMod: List Users Request
    UserMod->>UserSvc: gRPC ListUsers<br/>(with Tenant Metadata)
    UserSvc->>TenantDB: Query Users<br/>(Tenant-specific DB)
    TenantDB-->>UserSvc: User List
    UserSvc-->>UserMod: Users Response
    UserMod-->>API: User List
    API-->>Client: 200 OK
```

## Database Architecture

```mermaid
erDiagram
    CENTRAL_DB ||--o{ TENANT : manages
    CENTRAL_DB ||--o{ USER_TENANT_MAP : contains
    CENTRAL_DB ||--o{ INVITATION : contains
    CENTRAL_DB ||--o{ PASSWORD_RESET : contains
    
    TENANT ||--|| TENANT_DB : has
    TENANT_DB ||--o{ USER : contains
    
    TENANT {
        string id PK
        string name
        string database_name
        datetime created_at
        datetime updated_at
    }
    
    USER_TENANT_MAP {
        string id PK
        string user_id FK
        string tenant_id FK
        string role
        datetime created_at
    }
    
    INVITATION {
        string id PK
        string email
        string tenant_id FK
        string invited_by_id FK
        string role
        string token
        datetime expires_at
    }
    
    PASSWORD_RESET {
        string id PK
        string user_id FK
        string token
        datetime expires_at
    }
    
    USER {
        string id PK
        string email
        string name
        string role
        bool active
        datetime created_at
    }
```

## Deployment Architecture

```mermaid
graph TB
    subgraph "AWS Cloud"
        subgraph "VPC"
            subgraph "Public Subnet"
                ALB[Application Load Balancer<br/>Port 80/443]
            end
            
            subgraph "Private Subnet"
                subgraph "ECS Cluster"
                    APITask[API Gateway Task<br/>Port 3000]
                    UserTask[User Service Task<br/>Port 50051]
                end
                
                subgraph "RDS Subnet"
                    RDS[(RDS PostgreSQL<br/>Multi-AZ)]
                end
                
                subgraph "Cache Subnet"
                    ElastiCache[(ElastiCache Redis<br/>Cluster Mode)]
                end
            end
        end
        
        ECR[ECR Repository<br/>Container Images]
        Cognito[AWS Cognito<br/>User Pool]
        Secrets[AWS Secrets Manager]
    end

    subgraph "CI/CD Pipeline"
        Jenkins[Jenkins Pipeline]
        Build[Build & Test]
        Docker[Docker Build]
        Push[Push to ECR]
        Deploy[ECS Deployment]
    end

    Internet[Internet] -->|HTTPS| ALB
    ALB -->|HTTP| APITask
    APITask -->|gRPC| UserTask
    APITask -->|SQL| RDS
    APITask -->|Redis Protocol| ElastiCache
    APITask -->|OAuth| Cognito
    UserTask -->|SQL| RDS
    UserTask -->|Redis Protocol| ElastiCache
    
    APITask -.->|Read Secrets| Secrets
    UserTask -.->|Read Secrets| Secrets

    Jenkins --> Build
    Build --> Docker
    Docker --> Push
    Push --> ECR
    ECR --> Deploy
    Deploy --> ECS

    style ALB fill:#4A90E2,stroke:#2E5C8A,stroke-width:2px,color:#fff
    style APITask fill:#50C878,stroke:#2E7D4E,stroke-width:2px,color:#fff
    style UserTask fill:#50C878,stroke:#2E7D4E,stroke-width:2px,color:#fff
    style RDS fill:#FF6B6B,stroke:#C92A2A,stroke-width:2px,color:#fff
    style ElastiCache fill:#FF6B6B,stroke:#C92A2A,stroke-width:2px,color:#fff
    style Cognito fill:#FFA500,stroke:#CC8500,stroke-width:2px,color:#fff
```

## Key Components

### API Gateway (Port 3000)
- **Purpose**: Main entry point for all client requests
- **Protocol**: REST API (HTTP/HTTPS)
- **Features**:
  - JWT authentication
  - AWS Cognito integration
  - Role-based access control (RBAC)
  - Rate limiting (incoming)
  - Request/response transformation
  - Global exception handling
  - Swagger documentation

### User Service (Port 50051)
- **Purpose**: User management microservice
- **Protocol**: gRPC
- **Features**:
  - User CRUD operations
  - Multi-tenant database routing
  - Dynamic database connections
  - Tenant context in metadata

### Central Database
- **Purpose**: Stores platform-level data
- **Tables**:
  - `tenants`: Tenant information
  - `user_tenant_map`: User-tenant relationships
  - `invitations`: User invitation tokens
  - `password_resets`: Password reset tokens

### Tenant Databases
- **Purpose**: Isolated data per tenant
- **Tables**:
  - `users`: Tenant-specific users
  - `discovery`: Tenant-specific discovery data
- **Pattern**: One database per tenant
- **Connection**: Dynamic TypeORM connections

### Redis
- **Purpose**: Caching and rate limiting
- **Usage**:
  - API rate limiting (incoming)
  - Outgoing API rate limiting
  - Session storage
  - Temporary data caching

### AWS Cognito
- **Purpose**: Authentication and user management
- **Features**:
  - User authentication
  - JWT token generation
  - SSO support
  - User pool management

## Communication Patterns

### REST API (Client → API Gateway)
- Standard HTTP methods (GET, POST, PUT, DELETE, PATCH)
- JSON request/response format
- JWT tokens in Authorization header
- Tenant context in headers or JWT claims

### gRPC (API Gateway → User Service)
- Protocol Buffers for serialization
- Tenant context in gRPC metadata
- Type-safe service definitions
- Efficient binary protocol

### Database Connections
- **Central DB**: Static TypeORM connection
- **Tenant DBs**: Dynamic connections created on-demand
- Connection pooling per tenant
- Automatic connection cleanup

## Security Layers

1. **Network Security**: VPC isolation, security groups
2. **Authentication**: JWT tokens, AWS Cognito
3. **Authorization**: RBAC with role-based guards
4. **Rate Limiting**: Redis-based rate limiting
5. **Input Validation**: class-validator DTOs
6. **SQL Injection Protection**: TypeORM parameterized queries
7. **CORS**: Configurable CORS policies
8. **Helmet**: Security headers

## Scalability Considerations

- **Horizontal Scaling**: ECS tasks can scale independently
- **Database Scaling**: RDS read replicas, connection pooling
- **Cache Scaling**: ElastiCache cluster mode
- **Load Balancing**: ALB distributes traffic
- **Service Discovery**: ECS service discovery for gRPC

## Monitoring & Observability

- **Logging**: Structured logging with Pino
- **Error Tracking**: Global exception filters
- **Health Checks**: Service health endpoints
- **Metrics**: Service monitoring capabilities


