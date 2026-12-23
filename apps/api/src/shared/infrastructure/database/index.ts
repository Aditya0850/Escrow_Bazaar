/**
 * Database Infrastructure
 * Prisma client with connection management
 */

import { PrismaClient } from '@escrow-pigeon/api/generated/prisma';
import { getConfig } from '../../../config/schema';

declare global {
  var prisma: PrismaClient | undefined;
}

export function createPrismaClient(): PrismaClient {
  const config = getConfig();

  const client = new PrismaClient({
    log: config.nodeEnv === 'development' ? ['query', 'error', 'warn'] : ['error'],
    datasources: {
      db: {
        url: config.databaseUrl,
      },
    },
  });

  client.$connect().catch((error) => {
    console.error('Failed to connect to database:', error);
    process.exit(1);
  });

  return client;
}

export const prisma = global.prisma || createPrismaClient();

if (process.env.NODE_ENV !== 'production') {
  global.prisma = prisma;
}

export async function disconnectPrisma(): Promise<void> {
  await prisma.$disconnect();
}

export default prisma;