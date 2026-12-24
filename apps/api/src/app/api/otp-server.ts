import fs from 'node:fs';
import path from 'node:path';
import fastify from 'fastify';
import { fastifyCors } from '@fastify/cors';
import { registerOtpRoutes } from '../../modules/auth/otpMailer';

function loadRootEnv() {
  const candidates = [
    path.resolve(process.cwd(), '.env'),
    path.resolve(process.cwd(), '../../.env'),
    path.resolve(import.meta.dirname, '../../../../.env'),
  ];
  for (const envPath of candidates) {
    if (!fs.existsSync(envPath)) continue;
    const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      let val = trimmed.slice(eq + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (!process.env[key]) {
        process.env[key] = val;
      }
    }
    break;
  }
}

async function startOtpServer() {
  loadRootEnv();
  const server = fastify({ logger: true });

  await server.register(fastifyCors, {
    origin: true,
    credentials: true,
  });

  registerOtpRoutes(server);

  const healthPayload = async () => ({
    status: 'ok',
    service: 'escrow-pigeon-otp',
    gmailConfigured: Boolean(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD),
  });

  server.get('/health', healthPayload);
  server.get('/api/health', healthPayload);

  const port = Number(process.env.PORT || 3000);
  await server.listen({ port, host: '0.0.0.0' });
  console.log(`Escrow Pigeon Gmail OTP server listening on http://localhost:${port}`);
}

startOtpServer().catch((err) => {
  console.error('Failed to start OTP server:', err);
  process.exit(1);
});
