import * as pulumi from '@pulumi/pulumi';
import * as aws from '@pulumi/aws';
import * as awsx from '@pulumi/awsx';

export interface DatabaseConfig {
    name: string;
    username: string;
    password: pulumi.Output<string>;
    vpc: awsx.ec2.Vpc;
    environment: string;
}

export function createDatabase(config: DatabaseConfig) {
    // Security group for the RDS instance - open to all IPs as per requirement
    const dbSecurityGroup = new aws.ec2.SecurityGroup(`${config.name}-db-sg`, {
        vpcId: config.vpc.vpcId,
        description: 'Allow PostgreSQL access',
        ingress: [
            {
                protocol: 'tcp',
                fromPort: 5432,
                toPort: 5432,
                cidrBlocks: ['0.0.0.0/0'], // Allow from anywhere
            },
            {
                protocol: 'tcp',
                fromPort: 5432,
                toPort: 5432,
                cidrBlocks: ['10.0.0.0/16'], // Allow from VPC CIDR
            }
        ],
        egress: [{
            protocol: '-1',
            fromPort: 0,
            toPort: 0,
            cidrBlocks: ['0.0.0.0/0'],
        }],
        tags: {
            Name: `${config.name}-db-sg`,
            Environment: config.environment,
        },
    });

    // Create RDS subnet group
    const dbSubnetGroup = new aws.rds.SubnetGroup(`${config.name}-db-subnet-group`, {
        subnetIds: config.vpc.publicSubnetIds,
        tags: {
            Name: `${config.name}-db-subnet-group`,
            Environment: config.environment,
        },
    });

    // Create RDS parameter group for PostgreSQL
    const dbParameterGroup = new aws.rds.ParameterGroup(`${config.name}-db-pg`, {
        family: "postgres17",
        description: "Custom parameter group for SSPM PostgreSQL",
        parameters: [
            {
                name: "rds.force_ssl",
                value: "0",
                applyMethod: "pending-reboot"
            }
        ],
        tags: {
            Name: `${config.name}-db-pg`,
            Environment: config.environment,
        },
    });

    // Create RDS instance
    const db = new aws.rds.Instance(`${config.name}-db`, {
        engine: 'postgres',
        engineVersion: '17',
        instanceClass: 'db.t3.micro',
        allocatedStorage: 20,
        dbName: config.name,
        username: config.username,
        password: config.password,
        skipFinalSnapshot: true,
        publiclyAccessible: true,
        vpcSecurityGroupIds: [dbSecurityGroup.id],
        dbSubnetGroupName: dbSubnetGroup.name,
        parameterGroupName: dbParameterGroup.name,
        tags: {
            Name: `${config.name}-db`,
            Environment: config.environment,
        },
    });

    return {
        instance: db,
        securityGroup: dbSecurityGroup,
        parameterGroup: dbParameterGroup,
    };
}

export function createRedis(name: string, environment: string, vpc: awsx.ec2.Vpc) {
    // Security group for Redis - open to all IPs as per requirement
    const redisSecurityGroup = new aws.ec2.SecurityGroup(`${name}-redis-sg`, {
        vpcId: vpc.vpcId,
        description: 'Allow Redis access',
        ingress: [{
            protocol: 'tcp',
            fromPort: 6379,
            toPort: 6379,
            cidrBlocks: ['0.0.0.0/0'], // Open to all IPs
        }],
        egress: [{
            protocol: '-1',
            fromPort: 0,
            toPort: 0,
            cidrBlocks: ['0.0.0.0/0'],
        }],
        tags: {
            Name: `${name}-redis-sg`,
            Environment: environment,
        },
    });

    // Create Redis subnet group
    const redisSubnetGroup = new aws.elasticache.SubnetGroup(`${name}-redis-subnet-group`, {
        subnetIds: vpc.publicSubnetIds,
        tags: {
            Name: `${name}-redis-subnet-group`,
            Environment: environment,
        },
    });

    // Create Redis cluster
    const redis = new aws.elasticache.Cluster(`${name}-redis`, {
        engine: 'redis',
        engineVersion: '6.x',
        nodeType: 'cache.t3.micro',
        numCacheNodes: 1,
        parameterGroupName: 'default.redis6.x',
        port: 6379,
        subnetGroupName: redisSubnetGroup.name,
        securityGroupIds: [redisSecurityGroup.id],
        tags: {
            Name: `${name}-redis`,
            Environment: environment,
        },
    });

    return {
        instance: redis,
        securityGroup: redisSecurityGroup,
    };
}
