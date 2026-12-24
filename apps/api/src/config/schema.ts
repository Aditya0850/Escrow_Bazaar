/**
 * Application Configuration Schema
 * Zod-validated environment configuration
 */

import { z } from 'zod';

export const configSchema = z.object({
  nodeEnv: z.enum(['development', 'staging', 'production']).default('development'),
  port: z.coerce.number().default(3000),
  apiUrl: z.string().url(),
  appUrl: z.string().url(),
  databaseUrl: z.string().url(),
  redisUrl: z.string().url(),
  minio: z.object({
    endpoint: z.string(),
    port: z.coerce.number(),
    accessKey: z.string(),
    secretKey: z.string(),
    bucket: z.string(),
    useSSL: z.coerce.boolean(),
  }),
  auth: z.object({
    secret: z.string().min(32),
    cookieName: z.string().default('ep_session'),
    cookieDomain: z.string().default('localhost'),
    cookieSecure: z.coerce.boolean().default(false),
    sessionTtlDays: z.coerce.number().default(14),
    sessionIdleTtlMinutes: z.coerce.number().default(30),
  }),
  email: z.object({
    apiKey: z.string().startsWith('re_'),
    from: z.string().email(),
  }),
  stripe: z.object({
    secretKey: z.string().startsWith('sk_'),
    publishableKey: z.string().startsWith('pk_'),
    webhookSecret: z.string().startsWith('whsec_'),
    connectClientId: z.string().startsWith('ca_').optional(),
    apiVersion: z.string().default('2025-02-24.acacia'),
  }),
  platform: z.object({
    feePercent: z.coerce.number().min(0).max(50).default(4.0),
    fixedFeeCents: z.coerce.number().int().min(0).default(30),
    minFeeCents: z.coerce.number().int().min(0).default(50),
    maxFeeCents: z.coerce.number().int().min(0).default(10000),
    currency: z.string().length(3).toUpperCase().default('USD'),
    payoutDelayDaysDomestic: z.coerce.number().int().min(0).default(2),
    payoutDelayDaysInternational: z.coerce.number().int().min(0).default(7),
    minPayoutAmountCents: z.coerce.number().int().min(0).default(0),
    autoPayoutCron: z.string().default('0 2 * * *'),
  }),
  features: z.object({
    mfa: z.coerce.boolean().default(true),
    marketplace: z.coerce.boolean().default(false),
    disputes: z.coerce.boolean().default(false),
  }),
  rateLimit: z.object({
    default: z.object({
      max: z.coerce.number().default(100),
      windowMs: z.coerce.number().default(60000),
    }),
    auth: z.object({
      max: z.coerce.number().default(10),
      windowMs: z.coerce.number().default(60000),
    }),
    payment: z.object({
      max: z.coerce.number().default(5),
      windowMs: z.coerce.number().default(60000),
    }),
  }),
  logLevel: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
});

export type Config = z.infer<typeof configSchema>;

let cachedConfig: Config | null = null;

export function getConfig(): Config {
  if (cachedConfig) return cachedConfig;

  const result = configSchema.safeParse({
    nodeEnv: process.env.NODE_ENV,
    port: process.env.PORT,
    apiUrl: process.env.API_URL,
    appUrl: process.env.APP_URL,
    databaseUrl: process.env.DATABASE_URL,
    redisUrl: process.env.REDIS_URL,
    minio: {
      endpoint: process.env.MINIO_ENDPOINT,
      port: process.env.MINIO_PORT,
      accessKey: process.env.MINIO_ACCESS_KEY,
      secretKey: process.env.MINIO_SECRET_KEY,
      bucket: process.env.MINIO_BUCKET,
      useSSL: process.env.MINIO_USE_SSL,
    },
    auth: {
      secret: process.env.AUTH_SECRET,
      cookieName: process.env.AUTH_COOKIE_NAME,
      cookieDomain: process.env.AUTH_COOKIE_DOMAIN,
      cookieSecure: process.env.AUTH_COOKIE_SECURE,
      sessionTtlDays: process.env.AUTH_SESSION_TTL_DAYS,
      sessionIdleTtlMinutes: process.env.AUTH_SESSION_IDLE_TTL_MINUTES,
    },
    email: {
      apiKey: process.env.RESEND_API_KEY,
      from: process.env.EMAIL_FROM,
    },
    stripe: {
      secretKey: process.env.STRIPE_SECRET_KEY,
      publishableKey: process.env.STRIPE_PUBLISHABLE_KEY,
      webhookSecret: process.env.STRIPE_WEBHOOK_SECRET,
      connectClientId: process.env.STRIPE_CONNECT_CLIENT_ID || undefined,
      apiVersion: process.env.STRIPE_API_VERSION,
    },
    platform: {
      feePercent: process.env.PLATFORM_FEE_PERCENT,
      fixedFeeCents: process.env.PLATFORM_FIXED_FEE_CENTS,
      minFeeCents: process.env.PLATFORM_MIN_FEE_CENTS,
      maxFeeCents: process.env.PLATFORM_MAX_FEE_CENTS,
      currency: process.env.PLATFORM_CURRENCY,
      payoutDelayDaysDomestic: process.env.PAYOUT_DELAY_DAYS_DOMESTIC,
      payoutDelayDaysInternational: process.env.PAYOUT_DELAY_DAYS_INTERNATIONAL,
      minPayoutAmountCents: process.env.MIN_PAYOUT_AMOUNT_CENTS,
      autoPayoutCron: process.env.AUTO_PAYOUT_CRON,
    },
    features: {
      mfa: process.env.FEATURE_MFA,
      marketplace: process.env.FEATURE_MARKETPLACE,
      disputes: process.env.FEATURE_DISPUTES,
    },
    rateLimit: {
      default: {
        max: process.env.RATE_LIMIT_DEFAULT_MAX,
        windowMs: process.env.RATE_LIMIT_DEFAULT_WINDOW_MS,
      },
      auth: {
        max: process.env.RATE_LIMIT_AUTH_MAX,
        windowMs: process.env.RATE_LIMIT_AUTH_WINDOW_MS,
      },
      payment: {
        max: process.env.RATE_LIMIT_PAYMENT_MAX,
        windowMs: process.env.RATE_LIMIT_PAYMENT_WINDOW_MS,
      },
    },
    logLevel: process.env.LOG_LEVEL,
  });

  if (!result.success) {
    console.error('Configuration validation failed:');
    console.error(result.error.format());
    throw new Error('Invalid configuration');
  }

  cachedConfig = result.data;
  return cachedConfig;
}

export function resetConfig(): void {
  cachedConfig = null;
}