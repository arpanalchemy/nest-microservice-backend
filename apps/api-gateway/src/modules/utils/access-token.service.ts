import { Global, Injectable } from '@nestjs/common';
import { InjectRedis } from '@nestjs-modules/ioredis';
import { Redis } from 'ioredis';
import { v4 as uuidv4 } from 'uuid';

export interface AccessTokenRecord {
  accessToken: string;
  idToken: string;
  refreshToken: string;
  tenantId: string;
}

@Global()
@Injectable()
export class AccessTokenService {
  private readonly TTL_SECONDS = 300; // 5 minutes

  constructor(@InjectRedis() private readonly redis: Redis) {}

  async storeTokens(record: AccessTokenRecord): Promise<string> {
    const tokenId = uuidv4();
    const redisKey = `access_token:${tokenId}`;
    await this.redis.hmset(redisKey, {
      accessToken: record.accessToken,
      idToken: record.idToken,
      refreshToken: record.refreshToken,
      tenantId: record.tenantId,
    });
    await this.redis.expire(redisKey, this.TTL_SECONDS);
    return tokenId;
  }

  async getAndDelete(tokenId: string): Promise<AccessTokenRecord | null> {
    const redisKey = `access_token:${tokenId}`;
    const data = await this.redis.hgetall(redisKey);
    if (!data || !data.accessToken) {
      return null;
    }
    // Delete the record after fetching
    await this.redis.del(redisKey);
    return {
      accessToken: data.accessToken,
      idToken: data.idToken,
      refreshToken: data.refreshToken,
      tenantId: data.tenantId,
    };
  }
} 