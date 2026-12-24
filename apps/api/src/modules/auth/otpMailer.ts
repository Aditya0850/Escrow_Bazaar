import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import nodemailer from 'nodemailer';
import type { FastifyInstance } from 'fastify';

interface OtpRecord {
  hash: string;
  expiresAt: number;
  attempts: number;
  sentAt: number;
}

const OTP_TTL_MS = 10 * 60 * 1000;
const RESEND_COOLDOWN_MS = 20 * 1000;
const MAX_ATTEMPTS = 5;
const otpStore = new Map<string, OtpRecord>();

function hashOtp(email: string, otp: string): string {
  return crypto.createHash('sha256').update(`${email.toLowerCase()}:${otp}`).digest('hex');
}

function readEnvFileMailer() {
  const candidates = [
    path.resolve(process.cwd(), '.env'),
    path.resolve(process.cwd(), '../../.env'),
    path.resolve(import.meta.dirname, '../../../../.env'),
  ];
  for (const envPath of candidates) {
    if (!fs.existsSync(envPath)) continue;
    const out: Record<string, string> = {};
    for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      let val = trimmed.slice(eq + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      out[key] = val;
    }
    return out;
  }
  return {};
}

function getMailerConfig() {
  const fileEnv = readEnvFileMailer();
  const user = (fileEnv.GMAIL_USER || process.env.GMAIL_USER)?.trim();
  const pass = (fileEnv.GMAIL_APP_PASSWORD || process.env.GMAIL_APP_PASSWORD)?.replace(/\s+/g, '').trim();
  return { user, pass };
}

export function registerOtpRoutes(server: FastifyInstance) {
  server.post<{ Body: { email?: string; portal?: 'seller' | 'buyer' | 'admin' } }>(
    '/api/otp/send',
    async (request, reply) => {
      const email = request.body?.email?.trim().toLowerCase();
      const portal =
        request.body?.portal === 'admin'
          ? 'Admin Operations'
          : request.body?.portal === 'buyer'
            ? 'Client / Buyer'
            : 'Escrow / Seller';

      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return reply.status(400).send({ error: 'Please enter a valid Gmail or email address.' });
      }

      const { user, pass } = getMailerConfig();
      if (!user || !pass || user.includes('your-') || pass.includes('xxxx')) {
        return reply.status(503).send({
          error:
            'Gmail SMTP is not configured yet. Add GMAIL_USER and GMAIL_APP_PASSWORD to .env and restart the OTP server.',
        });
      }

      const existing = otpStore.get(email);
      if (existing && Date.now() - existing.sentAt < RESEND_COOLDOWN_MS) {
        const waitSec = Math.ceil((RESEND_COOLDOWN_MS - (Date.now() - existing.sentAt)) / 1000);
        return reply.status(429).send({ error: `Please wait ${waitSec}s before requesting another OTP.` });
      }

      const otp = String(crypto.randomInt(100000, 1000000));
      otpStore.set(email, {
        hash: hashOtp(email, otp),
        expiresAt: Date.now() + OTP_TTL_MS,
        attempts: 0,
        sentAt: Date.now(),
      });

      const transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: { user, pass },
      });

      try {
        await transporter.sendMail({
          from: `"Escrow Pigeon Security" <${user}>`,
          to: email,
          subject: `${otp} is your Escrow Pigeon secret login code`,
          text: `Your Escrow Pigeon (${portal} Portal) secret verification OTP is: ${otp}\n\nThis code expires in 10 minutes. Never share it with anyone.`,
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; border: 2px solid #121212; border-radius: 16px; background: #FFF5EA; color: #141217;">
              <h2 style="margin: 0 0 8px;">Escrow Pigeon · Secret OTP</h2>
              <p style="margin: 0 0 16px; font-size: 14px;">Use this 6-digit secret code to verify your <strong>${portal}</strong> sign-in:</p>
              <div style="font-size: 32px; font-weight: 800; letter-spacing: 8px; text-align: center; padding: 16px; background: #FFE15A; border: 2px solid #141217; border-radius: 12px;">
                ${otp}
              </div>
              <p style="margin: 16px 0 0; font-size: 12px; opacity: 0.75;">Expires in 10 minutes. If you did not request this login, you can ignore this email.</p>
            </div>
          `,
        });
        return reply.send({ ok: true, message: `Secret OTP sent to ${email}` });
      } catch (err: any) {
        otpStore.delete(email);
        request.log.error(err, 'Failed to send Gmail OTP');
        return reply.status(502).send({
          error: 'Gmail SMTP failed to send email. Verify GMAIL_USER and your 16-char GMAIL_APP_PASSWORD in .env.',
        });
      }
    },
  );

  server.post<{ Body: { email?: string; otp?: string } }>('/api/otp/verify', async (request, reply) => {
    const email = request.body?.email?.trim().toLowerCase();
    const otp = request.body?.otp?.replace(/\D/g, '');

    if (!email || !otp || otp.length !== 6) {
      return reply.status(400).send({ error: 'Enter your email and 6-digit Gmail OTP.' });
    }

    const record = otpStore.get(email);
    if (!record) {
      return reply.status(400).send({ error: 'No active OTP found for this email. Click Resend OTP.' });
    }

    if (Date.now() > record.expiresAt) {
      otpStore.delete(email);
      return reply.status(400).send({ error: 'OTP expired. Please request a new code.' });
    }

    if (record.attempts >= MAX_ATTEMPTS) {
      otpStore.delete(email);
      return reply.status(429).send({ error: 'Too many invalid attempts. Please request a new OTP.' });
    }

    const incomingHash = hashOtp(email, otp);
    if (incomingHash !== record.hash) {
      record.attempts += 1;
      return reply.status(401).send({ error: 'Incorrect Gmail OTP code. Please check your inbox and try again.' });
    }

    otpStore.delete(email);
    return reply.send({ ok: true, verified: true });
  });
}
