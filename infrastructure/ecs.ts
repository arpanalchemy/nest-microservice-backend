import * as pulumi from '@pulumi/pulumi';
import * as aws from '@pulumi/aws';
import * as awsx from '@pulumi/awsx';

export interface EcsConfig {
    name: string;
    environment: string;
    vpc: awsx.ec2.Vpc;
    apiGatewayPort: number;
    userServicePort: number;
}

export function createEcsCluster(config: EcsConfig) {
    // Security group for ECS services - open to all IPs as per requirement
    const ecsSecurityGroup = new aws.ec2.SecurityGroup(`${config.name}-ecs-sg`, {
        vpcId: config.vpc.vpcId,
        description: 'Allow web traffic',
        ingress: [
            {
                protocol: 'tcp',
                fromPort: config.apiGatewayPort,
                toPort: config.apiGatewayPort,
                cidrBlocks: ['0.0.0.0/0'], // Open API Gateway port to all IPs
            },
            {
                protocol: 'tcp',
                fromPort: config.userServicePort,
                toPort: config.userServicePort,
                cidrBlocks: ['0.0.0.0/0'], // Open User Service port to all IPs
            }
        ],
        egress: [{
            protocol: '-1',
            fromPort: 0,
            toPort: 0,
            cidrBlocks: ['0.0.0.0/0'],
        }],
        tags: {
            Name: `${config.name}-ecs-sg`,
            Environment: config.environment,
        },
    });

    // Create ECS cluster
    const cluster = new aws.ecs.Cluster(`${config.name}-cluster`, {
        tags: {
            Name: `${config.name}-cluster`,
            Environment: config.environment,
        },
    });

    // IAM role for ECS task execution
    const taskExecRole = new aws.iam.Role(`${config.name}-task-exec-role`, {
        assumeRolePolicy: JSON.stringify({
            Version: '2012-10-17',
            Statement: [{
                Action: 'sts:AssumeRole',
                Effect: 'Allow',
                Principal: {
                    Service: 'ecs-tasks.amazonaws.com',
                },
            }],
        }),
        managedPolicyArns: [
            'arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy',
        ],
        tags: {
            Name: `${config.name}-task-exec-role`,
            Environment: config.environment,
        },
    });

    // Add CloudWatch logs creation policy to the task execution role
    const cloudwatchLogsPolicy = new aws.iam.RolePolicy(`${config.name}-cloudwatch-logs-policy`, {
        role: taskExecRole.id,
        policy: JSON.stringify({
            Version: '2012-10-17',
            Statement: [{
                Effect: 'Allow',
                Action: [
                    'logs:CreateLogGroup',
                    'logs:CreateLogStream',
                    'logs:PutLogEvents',
                ],
                Resource: '*',
            }],
        }),
    });

    return {
        cluster,
        securityGroup: ecsSecurityGroup,
        taskExecRole,
    };
}

export interface ApiGatewayConfig {
    name: string;
    environment: string;
    vpc: awsx.ec2.Vpc;
    cluster: aws.ecs.Cluster;
    securityGroup: aws.ec2.SecurityGroup;
    taskExecRole: aws.iam.Role;
    apiGatewayPort: number;
    apiGatewayRepoUrl: pulumi.Input<string>;
    userServicePort: number;
    dbHost: pulumi.Output<string>;
    dbPort: pulumi.Output<number>;
    dbName: string;
    dbUsername: string;
    dbPassword: pulumi.Output<string>;
    redisHost: pulumi.Output<string>;
    redisPort: pulumi.Output<number>;
    cognitoUserPoolId?: pulumi.Input<string>;
    cognitoClientId?: pulumi.Input<string>;
    cognitoClientSecret?: pulumi.Input<string>;
    cognitoDomain?: pulumi.Input<string>;
    jwtSecret?: pulumi.Input<string>;
}

export function createApiGateway(config: ApiGatewayConfig) {
    // Create a load balancer for the API Gateway service using the AWS provider directly
    const lb = new aws.lb.LoadBalancer(`${config.name}-lb`, {
        internal: false,
        loadBalancerType: "application",
        securityGroups: [config.securityGroup.id],
        subnets: config.vpc.publicSubnetIds,
        enableDeletionProtection: false,
        tags: {
            Name: `${config.name}-lb`,
            Environment: config.environment,
        },
    });

    // Create a target group for the API Gateway service
    const apiTargetGroup = new aws.lb.TargetGroup(`${config.name}-api-tg`, {
        port: config.apiGatewayPort,
        protocol: 'HTTP',
        vpcId: config.vpc.vpcId,
        targetType: 'ip',
        healthCheck: {
            path: '/api/health',
            port: String(config.apiGatewayPort),
            interval: 30,
            timeout: 5,
            healthyThreshold: 3,
            unhealthyThreshold: 3,
            matcher: '200',
        },
        tags: {
            Name: `${config.name}-api-tg`,
            Environment: config.environment,
        },
    });

    // Create a listener for the API Gateway service
    const listener = new aws.lb.Listener(`${config.name}-listener`, {
        loadBalancerArn: lb.arn,
        port: 80,
        defaultActions: [{
            type: 'forward',
            targetGroupArn: apiTargetGroup.arn,
        }],
        tags: {
            Name: `${config.name}-listener`,
            Environment: config.environment,
        },
    });

    // Extract the account ID and region from the repository URL
    const repoUrlParts = pulumi.output(config.apiGatewayRepoUrl).apply(url => {
        // URL format: ACCOUNT_ID.dkr.ecr.REGION.amazonaws.com/REPO_NAME
        const parts = url.split('.');
        const accountId = parts[0];
        const region = parts[3];
        return { accountId, region };
    });

    // Create task definition for API Gateway
    const apiGatewayTaskDef = new aws.ecs.TaskDefinition(`${config.name}-api-gateway-task`, {
        family: `${config.name}-api-gateway`,
        cpu: '256',
        memory: '512',
        networkMode: 'awsvpc',
        requiresCompatibilities: ['FARGATE'],
        executionRoleArn: config.taskExecRole.arn,
        containerDefinitions: pulumi.all([
            config.dbHost,
            config.dbPort,
            config.redisHost,
            config.redisPort,
            config.dbPassword,
            pulumi.output(config.jwtSecret || ''),
            repoUrlParts
        ]).apply(([dbHost, dbPort, redisHost, redisPort, dbPassword, jwtSecret, { accountId, region }]) => JSON.stringify([{
            name: 'api-gateway',
            image: '847706400569.dkr.ecr.ap-south-1.amazonaws.com/staging-sspm-api-gateway-repo-855a4d5',
            essential: true,
            portMappings: [{
                containerPort: config.apiGatewayPort,
                hostPort: config.apiGatewayPort,
                protocol: 'tcp',
            }],
            environment: [
                { name: 'NODE_ENV', value: config.environment },
                { name: 'PORT', value: config.apiGatewayPort.toString() },
                { name: 'POSTGRES_HOST', value: dbHost },
                { name: 'POSTGRES_PORT', value: dbPort.toString() },
                { name: 'POSTGRES_USER', value: config.dbUsername },
                { name: 'POSTGRES_PASSWORD', value: dbPassword },
                { name: 'POSTGRES_DB', value: config.dbName },
                { name: 'REDIS_HOST', value: redisHost },
                { name: 'REDIS_PORT', value: redisPort.toString() },
                { name: 'USER_SERVICE_URL', value: `${config.name}-user-service.${config.environment}.local:${config.userServicePort}` },
                { name: 'AWS_REGION', value: region },
                { name: 'AWS_COGNITO_USER_POOL_ID', value: config.cognitoUserPoolId || `${region}_example` },
                { name: 'AWS_COGNITO_CLIENT_ID', value: config.cognitoClientId || 'example-client-id' },
                { name: 'AWS_COGNITO_CLIENT_SECRET', value: config.cognitoClientSecret || '' },
                { name: 'AWS_COGNITO_DOMAIN', value: config.cognitoDomain || '' },
                { name: 'JWT_SECRET', value: jwtSecret || 'CHANGE_ME_IN_PRODUCTION' },
                { name: 'JWT_EXPIRATION', value: '3600' },
                { name: 'FRONTEND_URL', value: `https://${config.name}-lb.${region}.elb.amazonaws.com` },
                { name: 'SSO_REDIRECT_URI', value: `https://${config.name}-lb.${region}.elb.amazonaws.com/auth/sso/callback` },
            ],
            logConfiguration: {
                logDriver: 'awslogs',
                options: {
                    'awslogs-group': `/ecs/${config.name}-api-gateway`,
                    'awslogs-region': region,
                    'awslogs-stream-prefix': 'ecs',
                    'awslogs-create-group': 'true',
                },
            },
        }])),
        tags: {
            Name: `${config.name}-api-gateway-task`,
            Environment: config.environment,
        },
    });

    // Create API Gateway ECS service
    const apiGatewayService = new aws.ecs.Service(`${config.name}-api-gateway`, {
        cluster: config.cluster.arn,
        taskDefinition: apiGatewayTaskDef.arn,
        desiredCount: 1,
        launchType: 'FARGATE',
        networkConfiguration: {
            subnets: config.vpc.publicSubnetIds,
            securityGroups: [config.securityGroup.id],
            assignPublicIp: true,
        },
        loadBalancers: [{
            targetGroupArn: apiTargetGroup.arn,
            containerName: 'api-gateway',
            containerPort: config.apiGatewayPort,
        }],
        tags: {
            Name: `${config.name}-api-gateway`,
            Environment: config.environment,
        },
    });

    return {
        service: apiGatewayService,
        loadBalancer: lb,
        taskDefinition: apiGatewayTaskDef,
    };
}

export interface UserServiceConfig {
    name: string;
    environment: string;
    vpc: awsx.ec2.Vpc;
    cluster: aws.ecs.Cluster;
    securityGroup: aws.ec2.SecurityGroup;
    taskExecRole: aws.iam.Role;
    userServicePort: number;
    userServiceRepoUrl: pulumi.Input<string>;
    dbHost: pulumi.Output<string>;
    dbPort: pulumi.Output<number>;
    dbName: string;
    dbUsername: string;
    dbPassword: pulumi.Output<string>;
}

export function createUserService(config: UserServiceConfig) {
    // Extract the account ID and region from the repository URL
    const repoUrlParts = pulumi.output(config.userServiceRepoUrl).apply(url => {
        // URL format: ACCOUNT_ID.dkr.ecr.REGION.amazonaws.com/REPO_NAME
        const parts = url.split('.');
        const accountId = parts[0];
        const region = parts[3];
        return { accountId, region };
    });

    // Create task definition for User Service
    const userServiceTaskDef = new aws.ecs.TaskDefinition(`${config.name}-user-service-task`, {
        family: `${config.name}-user-service`,
        cpu: '256',
        memory: '512',
        networkMode: 'awsvpc',
        requiresCompatibilities: ['FARGATE'],
        executionRoleArn: config.taskExecRole.arn,
        containerDefinitions: pulumi.all([
            config.dbHost,
            config.dbPort,
            config.dbPassword,
            repoUrlParts
        ]).apply(([dbHost, dbPort, dbPassword, { accountId, region }]) => JSON.stringify([{
            name: 'user-service',
            // Use the full repository name that matches what's in Jenkinsfile
            image: '847706400569.dkr.ecr.ap-south-1.amazonaws.com/staging-sspm-user-service-repo-4df483a',
            essential: true,
            portMappings: [{
                containerPort: config.userServicePort,
                hostPort: config.userServicePort,
                protocol: 'tcp',
            }],
            environment: [
                { name: 'NODE_ENV', value: config.environment },
                { name: 'POSTGRES_HOST', value: dbHost },
                { name: 'POSTGRES_PORT', value: dbPort.toString() },
                { name: 'POSTGRES_USER', value: config.dbUsername },
                { name: 'POSTGRES_PASSWORD', value: dbPassword },
                { name: 'POSTGRES_DB', value: config.dbName },
                { name: 'USER_SERVICE_PORT', value: config.userServicePort.toString() },
                { name: 'FRONTEND_URL', value: `https://${config.name}-lb.${region}.elb.amazonaws.com` },
                { name: 'USER_SERVICE_PKG', value: 'user' },
                { name: 'USER_SERVICE_URL', value: `${config.name}-user-service.${config.environment}.local:${config.userServicePort}` },
            ],
            logConfiguration: {
                logDriver: 'awslogs',
                options: {
                    'awslogs-group': `/ecs/${config.name}-user-service`,
                    'awslogs-region': region,
                    'awslogs-stream-prefix': 'ecs',
                    'awslogs-create-group': 'true',
                },
            },
        }])),
        tags: {
            Name: `${config.name}-user-service-task`,
            Environment: config.environment,
        },
    });

    // Create User Service ECS service
    const userService = new aws.ecs.Service(`${config.name}-user-service`, {
        cluster: config.cluster.arn,
        taskDefinition: userServiceTaskDef.arn,
        desiredCount: 1,
        launchType: 'FARGATE',
        networkConfiguration: {
            subnets: config.vpc.publicSubnetIds,
            securityGroups: [config.securityGroup.id],
            assignPublicIp: true, // Assign public IP as per requirement
        },
        tags: {
            Name: `${config.name}-user-service`,
            Environment: config.environment,
        },
    });

    return {
        service: userService,
        taskDefinition: userServiceTaskDef,
    };
}

