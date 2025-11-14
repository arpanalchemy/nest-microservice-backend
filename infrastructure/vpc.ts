import * as awsx from '@pulumi/awsx';

// Create a VPC
export function createVpc(name: string, environment: string): awsx.ec2.Vpc {
    // Create VPC with DNS settings enabled
    //name: staging-sspm-1-vpc
    //environment: staging
    const vpc = new awsx.ec2.Vpc(`${name}-vpc`, {
        cidrBlock: '10.0.0.0/16',
        numberOfAvailabilityZones: 2,
        natGateways: {
            strategy: 'Single',
        },
        tags: {
            Name: `${name}-vpc`,
            Environment: environment,
        },
        // Enable DNS support and hostnames
        enableDnsHostnames: true,
        enableDnsSupport: true,
    });

    return vpc;
}
