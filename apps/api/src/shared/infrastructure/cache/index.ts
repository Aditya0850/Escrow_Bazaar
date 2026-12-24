/**
 * Cache Infrastructure
 * Redis client with connection management
 */

import Redis from 'ioredis';
import { getConfig } from '../../../config/schema';

declare global {
  var redis: Redis | undefined;
}

export function createRedisClient(): Redis {
  const config = getConfig();

  const client = new Redis(config.redisUrl, {
    maxRetriesPerRequest: 3,
    retryStrategy: (times) => {
      if (times > 3) return null;
      return Math.min(times * 200, 2000);
    },
    lazyConnect: true,
  });

  client.on('error', (error) => {
    console.error('Redis connection error:', error);
  });

  client.on('connect', () => {
    console.log('Redis connected');
  });

  client.connect().catch((error) => {
    console.error('Failed to connect to Redis:', error);
  });

  return client;
}

export const redis = global.redis || createRedisClient();

if (process.env.NODE_ENV !== 'production') {
  global.redis = redis;
}

export async function disconnectRedis(): Promise<void> {
  await redis.quit();
}

export default redis;