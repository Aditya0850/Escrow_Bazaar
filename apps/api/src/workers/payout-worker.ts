/**
 * Automatic Payout Scheduler Worker (BullMQ)
 *
 * Runs a repeatable cron job (config.platform.autoPayoutCron, default daily
 * at 02:00 UTC) to execute settlement-mature SCHEDULED seller payouts.
 */

import { Queue, Worker } from 'bullmq';
import IORedis from 'ioredis';
import { getConfig } from '../config/schema';
import { disconnectPrisma } from '../shared/infrastructure/database';
import { processDuePayouts } from '../modules/payments/payouts';

export const PAYOUT_QUEUE_NAME = 'payments-payouts';
export const PAYOUT_JOB_NAME = 'process-due-payouts';

export function startPayoutWorker() {
  const config = getConfig();
  const connection = new IORedis(config.redisUrl, {
    maxRetriesPerRequest: null, // Required by BullMQ
  });

  const queue = new Queue(PAYOUT_QUEUE_NAME, { connection });

  // Register idempotent repeatable cron schedule.
  queue
    .add(
      PAYOUT_JOB_NAME,
      { batchLimit: 50 },
      {
        repeat: { pattern: config.platform.autoPayoutCron },
        jobId: 'scheduled-due-payouts',
        attempts: 3,
        backoff: { type: 'exponential', delay: 60_000 },
        removeOnComplete: 50,
        removeOnFail: 100,
      }
    )
    .catch((err) => {
      console.error('[payout-worker] Failed to register repeatable payout job:', err);
    });

  const worker = new Worker(
    PAYOUT_QUEUE_NAME,
    async (job) => {
      const limit = typeof job.data?.batchLimit === 'number' ? job.data.batchLimit : 50;
      const result = await processDuePayouts(limit);
      console.log(
        `[payout-worker] Job ${job.id}: processed=${result.processed} succeeded=${result.succeeded} skipped=${result.skipped} failed=${result.failed}`
      );
      if (result.failed > 0) {
        console.error('[payout-worker] Payout failures:', result.errors);
      }
      return result;
    },
    {
      connection,
      concurrency: 1, // Single runner avoids redundant lock contention
    }
  );

  worker.on('failed', (job, err) => {
    console.error(`[payout-worker] Job ${job?.id} failed:`, err);
  });

  const shutdown = async () => {
    console.log('[payout-worker] Shutting down...');
    await worker.close();
    await queue.close();
    await connection.quit();
    await disconnectPrisma();
    process.exit(0);
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);

  return { queue, worker, connection };
}

if (typeof require !== 'undefined' && require.main === module) {
  startPayoutWorker();
}
