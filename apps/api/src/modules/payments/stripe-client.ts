/**
 * Shared Stripe client factory & payment helpers
 */

import crypto from 'node:crypto';
import Stripe from 'stripe';
import { getConfig } from '../../config/schema';

let stripeInstance: Stripe | null = null;

export function getStripeClient(): Stripe {
  if (!stripeInstance) {
    const config = getConfig();
    stripeInstance = new Stripe(config.stripe.secretKey, {
      apiVersion: config.stripe.apiVersion as Stripe.LatestApiVersion,
      typescript: true,
      maxNetworkRetries: 2,
    });
  }
  return stripeInstance;
}

/**
 * Allows unit tests to inject a mock Stripe client without module patching.
 */
export function setStripeClientForTesting(client: Stripe | null): void {
  stripeInstance = client;
}

/**
 * Builds a deterministic Stripe idempotency key (always <= 255 chars).
 */
export function buildIdempotencyKey(...parts: Array<string | number | bigint | undefined>): string {
  const raw = parts.filter((p) => p !== undefined && p !== '').map(String).join(':');
  const hash = crypto.createHash('sha256').update(raw).digest('hex');
  return `ep_${hash}`;
}

/**
 * Safely extracts a Stripe object ID from either a string or an expanded object.
 */
export function extractStripeId(value: string | { id: string } | null | undefined): string | null {
  if (!value) return null;
  if (typeof value === 'string') return value;
  return typeof value.id === 'string' ? value.id : null;
}

/**
 * Validates that a Connect onboarding redirect URL belongs to the configured app origin
 * (prevents open redirects via client-supplied refreshUrl/returnUrl).
 */
export function isSafeRedirectUrl(candidateUrl: string, allowedAppUrl: string): boolean {
  try {
    const candidate = new URL(candidateUrl);
    const allowed = new URL(allowedAppUrl);
    if (candidate.protocol !== 'https:' && candidate.protocol !== 'http:') {
      return false;
    }
    return candidate.origin === allowed.origin;
  } catch {
    return false;
  }
}
