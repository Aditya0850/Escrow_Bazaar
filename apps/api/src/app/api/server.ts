/**
 * Fastify Server
 * Main API server with tRPC endpoint, webhooks, and health checks
 */

import fastify, { type FastifyRequest, type FastifyReply } from 'fastify';
import { fastifyCookie } from '@fastify/cookie';
import { fastifyCors } from '@fastify/cors';
import { fastifyHelmet } from '@fastify/helmet';
import fastifyRateLimit from '@fastify/rate-limit';
import { fastifySensible } from '@fastify/sensible';
import { fastifySwagger } from '@fastify/swagger';
import { fastifySwaggerUi } from '@fastify/swagger-ui';
import { fastifyTRPCPlugin } from '@trpc/server/adapters/fastify';
import type Stripe from 'stripe';

// Extend FastifyInstance to include Stripe
declare module 'fastify' {
  interface FastifyInstance {
    stripe: Stripe;
  }
}
import { createContext } from '../../shared/api/context';
import { appRouter } from '../../shared/api/router';
import { getConfig } from '../../config/schema';
import { prisma } from '../../shared/infrastructure/database';
import { disconnectPrisma } from '../../shared/infrastructure/database';
import { disconnectRedis } from '../../shared/infrastructure/cache';
// import { lucia } from '../../modules/auth';
import { paymentService } from '../../modules/payments';
import { getStripeClient } from '../../modules/payments/stripe-client';

// ============================================================================
// Server Creation
// ============================================================================

export async function createServer() {
  const config = getConfig();

  const server = fastify({
    logger: config.nodeEnv === 'development' ? {
      level: config.logLevel,
      transport: {
        target: 'pino-pretty',
        options: { colorize: true },
      },
    } : { level: config.logLevel },
    ajv: { customOptions: { strict: 'log' } },
  });

  // Initialize shared Stripe client (uses config.stripe.secretKey & apiVersion)
  const stripe = getStripeClient();

  // Attach Stripe to server for webhook access
  server.decorate('stripe', stripe);

  // Plugins
  await server.register(fastifySensible);

  // Allow multiple origins: web app (5173), landing page (4321), and any configured appUrl
  const allowedOrigins = [
    config.appUrl,
    'http://localhost:4321', // Astro landing page dev server
    'http://localhost:5173', // React web app dev server
  ].filter(Boolean);

  await server.register(fastifyCors, {
    origin: (origin, cb) => {
      if (!origin) return cb(null, true); // Allow non-browser requests
      if (allowedOrigins.includes(origin)) return cb(null, true);
      // Allow any localhost port in development
      if (config.nodeEnv === 'development' && origin.startsWith('http://localhost:')) {
        return cb(null, true);
      }
      cb(new Error(`CORS: Origin ${origin} not allowed`), false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key', 'X-API-Version'],
  });

  // Content Security Policy - strict for API
  const cspDirectives: Record<string, string[]> = {
    defaultSrc: ["'self'"],
    scriptSrc: ["'self'"],
    styleSrc: ["'self'"],
    imgSrc: ["'self'", 'data:', 'https:'],
    fontSrc: ["'self'"],
    connectSrc: ["'self'"],
    frameSrc: ["'none'"],
    objectSrc: ["'none'"],
    baseUri: ["'self'"],
    formAction: ["'self'"],
    frameAncestors: ["'none'"],
  };

  if (config.nodeEnv === 'development') {
    cspDirectives.scriptSrc = ["'self'", "'unsafe-inline'", "'unsafe-eval'"];
    cspDirectives.styleSrc = ["'self'", "'unsafe-inline'"];
  }

  await server.register(fastifyHelmet, {
    contentSecurityPolicy: {
      directives: cspDirectives,
    },
    hsts: { maxAge: 31536000, includeSubDomains: true, preload: true },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    crossOriginEmbedderPolicy: true,
    crossOriginOpenerPolicy: { policy: 'same-origin' },
    crossOriginResourcePolicy: { policy: 'same-origin' },
    xssFilter: true,
    noSniff: true,
    hidePoweredBy: true,
    dnsPrefetchControl: { allow: false },
    originAgentCluster: true,
  });

  await server.register(fastifyCookie, {
    secret: config.auth.secret,
    parseOptions: {
      httpOnly: true,
      secure: config.auth.cookieSecure,
      sameSite: 'lax',
      domain: config.auth.cookieDomain,
      path: '/',
    },
  });

  // Default rate limit
  await server.register(fastifyRateLimit, {
    max: config.rateLimit.default.max,
    timeWindow: config.rateLimit.default.windowMs,
    hook: 'onRequest',
    keyGenerator: (req: FastifyRequest) => req.ip,
    allowList: config.nodeEnv === 'development' ? ['127.0.0.1', '::1'] : [],
    errorResponseBuilder: (req, context) => ({
      error: 'Rate limit exceeded',
      retryAfter: context.after,
    }),
  });

  await server.register(fastifySwagger, {
    openapi: {
      info: {
        title: 'Escrow Pigeon API',
        description: 'API for Escrow Pigeon - Secure escrow platform for digital services',
        version: '0.1.0',
      },
      servers: [{ url: config.apiUrl, description: 'API Server' }],
      components: {
        securitySchemes: {
          cookieAuth: { type: 'apiKey', in: 'cookie', name: config.auth.cookieName },
        },
      },
    },
  });

  await server.register(fastifySwaggerUi, {
    routePrefix: '/docs',
    uiConfig: { docExpansion: 'list', deepLinking: true },
  });

  // ============================================================================
  // tRPC Endpoint
  // ============================================================================

  await server.register(fastifyTRPCPlugin, {
    prefix: '/api/trpc',
    trpcOptions: {
      router: appRouter,
      createContext: async (opts: { req: FastifyRequest; res: FastifyReply }) => {
        const headers = new Headers();
        for (const [key, value] of Object.entries(opts.req.headers)) {
          if (value !== undefined) {
            headers.set(key, Array.isArray(value) ? value.join(', ') : value);
          }
        }
        const reqId = opts.req.id ?? crypto.randomUUID();
        return createContext({ headers, reqId });
      },
    },
  });

  // ============================================================================
  // Webhook Endpoints
  // ============================================================================

  // Encapsulate raw-body JSON parsing strictly to the Stripe webhook route so
  // signature verification receives the exact unmodified payload bytes without
  // affecting tRPC or other JSON endpoints.
  await server.register(async (webhookScope) => {
    webhookScope.addContentTypeParser(
      'application/json',
      { parseAs: 'buffer' },
      (_req, body, done) => {
        done(null, body);
      }
    );

    webhookScope.post('/api/webhooks/stripe', async (request, reply) => {
      const signature = request.headers['stripe-signature'];
      const webhookConfig = getConfig();

      if (
        !signature ||
        Array.isArray(signature) ||
        !webhookConfig.stripe.webhookSecret
      ) {
        return reply.status(400).send({ error: 'Missing stripe signature or webhook secret' });
      }

      if (!Buffer.isBuffer(request.body)) {
        return reply.status(400).send({ error: 'Invalid webhook payload body' });
      }

      let event: Stripe.Event;
      try {
        event = server.stripe.webhooks.constructEvent(
          request.body,
          signature,
          webhookConfig.stripe.webhookSecret
        );
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Invalid signature';
        console.error('Webhook signature verification failed:', message);
        return reply.status(400).send({ error: `Webhook Error: ${message}` });
      }

      try {
        const result = await paymentService.handleWebhook(event);
        return reply.send(result);
      } catch (err: unknown) {
        console.error('Webhook handler error:', err);
        return reply.status(500).send({ error: 'Webhook handler failed' });
      }
    });
  });

  server.post('/api/webhooks/paypal', async () => ({ received: true }));

  // ============================================================================
  // Health Check
  // ============================================================================

  server.get('/health', async () => {
    const dbHealthy = await prisma.$queryRaw`SELECT 1`.then(() => true).catch(() => false);
    return { status: 'ok', timestamp: new Date().toISOString(), database: dbHealthy ? 'healthy' : 'unhealthy', version: '0.1.0' };
  });

  // ============================================================================
  // Error Handling
  // ============================================================================

  server.setErrorHandler((error: unknown, request, reply) => {
    const err = error as { statusCode?: number; message?: string; code?: string };
    const statusCode = err.statusCode || 500;
    const message = statusCode === 500 ? 'Internal server error' : (err.message || 'Unknown error');
    console.error('Request error:', error);
    return reply.status(statusCode).send({ error: { code: err.code || 'INTERNAL_ERROR', message } });
  });

  // ============================================================================
  // Graceful Shutdown
  // ============================================================================

  const shutdown = async () => {
    console.log('Shutting down...');
    await disconnectPrisma();
    await disconnectRedis();
    await server.close();
    process.exit(0);
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);

  return server;
}

// ============================================================================
// Start Server
// ============================================================================

async function start() {
  try {
    const server = await createServer();
    const config = getConfig();
    await server.listen({ port: config.port, host: '0.0.0.0' });
    console.log(`Server running at ${config.apiUrl}`);
    console.log(`API docs at ${config.apiUrl}/docs`);
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

if (require.main === module) {
  start();
}