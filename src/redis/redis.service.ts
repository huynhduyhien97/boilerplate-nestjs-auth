import { Injectable, OnModuleDestroy, OnModuleInit, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private client: Redis;

  constructor(private readonly configService: ConfigService) {}

  onModuleInit() {
    this.client = new Redis({
      host: this.configService.get<string>('redis.host'),
      port: this.configService.get<number>('redis.port'),
      password: this.configService.get<string>('redis.password') || undefined,
      lazyConnect: true,
    });
    this.client.on('connect', () => this.logger.log('Redis connected ✓'));
    this.client.on('error', (err) => this.logger.error('Redis error', err.message));
  }

  async onModuleDestroy() {
    await this.client.quit();
  }

  async get(key: string): Promise<string | null> {
    return this.client.get(key);
  }

  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    if (ttlSeconds) {
      await this.client.setex(key, ttlSeconds, value);
    } else {
      await this.client.set(key, value);
    }
  }

  async del(...keys: string[]): Promise<void> {
    if (keys.length) await this.client.del(...keys);
  }

  async exists(key: string): Promise<boolean> {
    return (await this.client.exists(key)) === 1;
  }

  // ── Phantom Token ─────────────────────────────────────────────────────────

  async cachePhantomToken(opaqueToken: string, jwt: string, ttl: number) {
    await this.set(`phantom:${opaqueToken}`, jwt, ttl);
  }

  async getPhantomJwt(opaqueToken: string): Promise<string | null> {
    return this.get(`phantom:${opaqueToken}`);
  }

  async invalidatePhantomToken(opaqueToken: string) {
    await this.del(`phantom:${opaqueToken}`);
  }

  // ── JWT Blacklist ──────────────────────────────────────────────────────────

  async blacklistJwt(jti: string, ttl: number) {
    await this.set(`blacklist:${jti}`, '1', ttl);
  }

  async isBlacklisted(jti: string): Promise<boolean> {
    return this.exists(`blacklist:${jti}`);
  }

  // ── Permissions cache ──────────────────────────────────────────────────────

  async invalidatePermissions(userId: string) {
    await this.del(`permissions:${userId}`);
  }
}
