import { Controller, Get } from '@nestjs/common';
import { Public } from './decorators/public.decorator';

@Controller()
export class AppController {
  private readonly startTime = Date.now();

  @Public()
  @Get('health')
  healthCheck() {
    const env = process.env.NODE_ENV;
    const userServiceUrl = process.env.USER_SERVICE_URL;
    const dbHost = process.env.POSTGRES_HOST;
    const redisHost = process.env.REDIS_HOST;

    // Calculate uptime
    const uptimeMs = Date.now() - this.startTime;
    const uptimeSeconds = Math.floor(uptimeMs / 1000);
    const hours = Math.floor(uptimeSeconds / 3600);
    const minutes = Math.floor((uptimeSeconds % 3600) / 60);
    const seconds = uptimeSeconds % 60;

    const uptimeFormatted = `${hours}h ${minutes}m ${seconds}s`;

    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      uptime: uptimeFormatted,
      uptimeMs: uptimeMs,
      environment: env,
      connections: {
        userService: userServiceUrl,
        database: dbHost,
        redis: redisHost,
      },
    };
  }
}
