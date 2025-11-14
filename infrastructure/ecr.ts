import * as aws from '@pulumi/aws';

export interface EcrConfig {
    name: string;
    environment: string;
}

export function createEcrRepository(config: EcrConfig) {
    return new aws.ecr.Repository(`${config.name}-repo`, {
        tags: {
            Name: `${config.name}-repo`,
            Environment: config.environment,
        },
    });
}
