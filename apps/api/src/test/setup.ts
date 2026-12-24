/**
 * Vitest Test Setup
 * Global test configuration and mocks
 */

import { vi } from 'vitest';
import { config as dotenvConfig } from 'dotenv';
import { resolve } from 'path';

dotenvConfig({ path: resolve(__dirname, '../../../../.env') });

// ============================================================================
// Global Mocks
// ============================================================================

const originalRandomUUID = crypto.randomUUID;
let uuidCounter = 0;

beforeAll(() => {
  crypto.randomUUID = vi.fn(() => {
    uuidCounter++;
    return `test-uuid-${uuidCounter.toString().padStart(36 - 'test-uuid-'.length, '0')}`;
  }) as any;
});

afterAll(() => {
  crypto.randomUUID = originalRandomUUID;
});

const originalConsole = { ...console };

beforeAll(() => {
  console.log = vi.fn();
  console.warn = vi.fn();
  console.error = vi.fn();
  console.debug = vi.fn();
});

afterAll(() => {
  Object.assign(console, originalConsole);
});

// ============================================================================
// Test Utilities
// ============================================================================

export function createMockUser(overrides = {}) {
  return {
    id: 'test-user-id',
    email: 'test@example.com',
    emailVerified: true,
    verificationTier: 'BASIC',
    mfaEnabled: false,
    ...overrides,
  };
}

export function createMockSession(overrides = {}) {
  return {
    id: 'test-session-id',
    userId: 'test-user-id',
    expiresAt: new Date(Date.now() + 86400000),
    ...overrides,
  };
}

export function createMockDeal(overrides = {}) {
  return {
    id: 'test-deal-id',
    buyerId: 'buyer-id',
    sellerId: 'seller-id',
    amountCents: 100000n,
    currency: 'USD',
    state: 'DRAFT',
    ...overrides,
  };
}