import * as pulumi from '@pulumi/pulumi';
import { createVpc } from './vpc';
import { createDatabase, createRedis } from './database';
import { createEcrRepository } from './ecr';
import { createEcsCluster, createApiGateway, createUserService } from './ecs';

// Import configuration
const config = new pulumi.Config();
const environment = config.require('environment');//staging
const dbName = config.require('dbName');//sspm
const dbUsername = config.require('dbUsername');//postgres
const dbPassword = config.requireSecret('dbPassword');//AAABACmtJikcigJx5sniBlQNJ5cbeKbJJmIiFQBWuQPpriuGmBxsc4Dntv/VXrUXCqE=
const apiGatewayPort = config.requireNumber('apiGatewayPort');//3000
const userServicePort = config.requireNumber('userServicePort');//50051

// Optional Cognito configuration
const cognitoUserPoolId = config.get('cognitoUserPoolId');
const cognitoClientId = config.get('cognitoClientId');
const cognitoClientSecret = config.getSecret('cognitoClientSecret');
const cognitoDomain = config.get('cognitoDomain');

// Stack name for resource naming
const stackName = pulumi.getStack();//staging-sspm-1

// Create VPC
const vpc = createVpc(stackName, environment);

// Create Database
const db = createDatabase({
    name: dbName,
    username: dbUsername,
    password: dbPassword,
    vpc: vpc,
    environment: environment,
});

// Create Redis
const redis = createRedis(stackName, environment, vpc);

// Create ECR Repositories
const apiGatewayRepo = createEcrRepository({
    name: `${stackName}-api-gateway`,
    environment: environment,
});

const userServiceRepo = createEcrRepository({
    name: `${stackName}-user-service`,
    environment: environment,
});

// Create ECS Cluster
const ecs = createEcsCluster({
    name: stackName,
    environment: environment,
    vpc: vpc,
    apiGatewayPort: apiGatewayPort,
    userServicePort: userServicePort,
});

// Create User Service first
const userService = createUserService({
    name: stackName,
    environment: environment,
    vpc: vpc,
    cluster: ecs.cluster,
    securityGroup: ecs.securityGroup,
    taskExecRole: ecs.taskExecRole,
    userServicePort: userServicePort,
    userServiceRepoUrl: userServiceRepo.repositoryUrl,
    dbHost: db.instance.address,
    dbPort: db.instance.port,
    dbName: dbName,
    dbUsername: dbUsername,
    dbPassword: dbPassword,
});

// Create API Gateway after User Service
const apiGateway = createApiGateway({
    name: stackName,
    environment: environment,
    vpc: vpc,
    cluster: ecs.cluster,
    securityGroup: ecs.securityGroup,
    taskExecRole: ecs.taskExecRole,
    apiGatewayPort: apiGatewayPort,
    apiGatewayRepoUrl: apiGatewayRepo.repositoryUrl,
    userServicePort: userServicePort,
    dbHost: db.instance.address,
    dbPort: db.instance.port,
    dbName: dbName,
    dbUsername: dbUsername,
    dbPassword: dbPassword,
    redisHost: redis.instance.cacheNodes[0].address,
    redisPort: redis.instance.port,
    cognitoUserPoolId: cognitoUserPoolId,
    cognitoClientId: cognitoClientId,
    cognitoClientSecret: cognitoClientSecret,
    cognitoDomain: cognitoDomain,
});

// Export important outputs
export const vpcId = vpc.vpcId;
export const dbAddress = db.instance.address;
export const dbPort = db.instance.port;
export const redisAddress = redis.instance.cacheNodes[0].address;
export const redisPort = redis.instance.port;
export const apiGatewayUrl = apiGateway.loadBalancer.dnsName;
export const apiGatewayRepoUrl = apiGatewayRepo.repositoryUrl;
export const userServiceRepoUrl = userServiceRepo.repositoryUrl; 