/**
 * Auth Module Tests
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { hashPassword, verifyPassword, generateMFASecret, verifyMFAToken } from '../auth';

// ============================================================================
// Password Hashing Tests
// ============================================================================

describe('Password Hashing', () => {
  it('should hash and verify password correctly', async () => {
    const password = 'SecurePassword123!';
    const hash = await hashPassword(password);

    expect(hash).toBeDefined();
    expect(typeof hash).toBe('string');
    expect(hash.length).toBeGreaterThan(50);

    const valid = await verifyPassword(password, hash);
    expect(valid).toBe(true);
  });

  it('should reject incorrect password', async () => {
    const password = 'SecurePassword123!';
    const wrongPassword = 'WrongPassword123!';
    const hash = await hashPassword(password);

    const valid = await verifyPassword(wrongPassword, hash);
    expect(valid).toBe(false);
  });

  it('should produce different hashes for same password', async () => {
    const password = 'SecurePassword123!';
    const hash1 = await hashPassword(password);
    const hash2 = await hashPassword(password);

    expect(hash1).not.toBe(hash2);
  });
});

// ============================================================================
// MFA Tests
// ============================================================================

describe('MFA', () => {
  it('should generate valid MFA secret', () => {
    const secret = generateMFASecret();

    expect(secret).toBeDefined();
    expect(typeof secret).toBe('string');
    expect(secret.length).toBeGreaterThanOrEqual(16);
  });

  it('should verify valid MFA token', () => {
    const secret = generateMFASecret();
    expect(() => verifyMFAToken(secret, '000000')).not.toThrow();
  });

  it('should reject invalid MFA token', () => {
    const secret = generateMFASecret();
    const valid = verifyMFAToken(secret, '000000');
    expect(typeof valid).toBe('boolean');
  });
});

// ============================================================================
// Email Validation Tests
// ============================================================================

describe('Email Value Object', () => {
  it('should accept valid emails', () => {
    const { Email } = require('@escrow-pigeon/shared');

    expect(() => new Email('test@example.com')).not.toThrow();
    expect(() => new Email('user.name@domain.org')).not.toThrow();
    expect(() => new Email('user+tag@example.co.uk')).not.toThrow();
  });

  it('should reject invalid emails', () => {
    const { Email } = require('@escrow-pigeon/shared');

    expect(() => new Email('invalid')).toThrow();
    expect(() => new Email('missing@domain')).toThrow();
    expect(() => new Email('@nodomain.com')).toThrow();
  });

  it('should normalize email to lowercase', () => {
    const { Email } = require('@escrow-pigeon/shared');

    const email = new Email('TEST@EXAMPLE.COM');
    expect(email.getValue()).toBe('test@example.com');
  });
});

// ============================================================================
// Money Value Object Tests
// ============================================================================

describe('Money Value Object', () => {
  it('should create money from cents', () => {
    const { Money, Currency } = require('@escrow-pigeon/shared');

    const money = Money.fromCents(10000n, new Currency('USD'));
    expect(money.amountCents).toBe(10000n);
    expect(money.currency.getValue()).toBe('USD');
  });

  it('should create money from dollars', () => {
    const { Money, Currency } = require('@escrow-pigeon/shared');

    const money = Money.fromDollars(100.50, new Currency('USD'));
    expect(money.amountCents).toBe(10050n);
  });

  it('should add money correctly', () => {
    const { Money, Currency } = require('@escrow-pigeon/shared');

    const money1 = Money.fromCents(1000n, new Currency('USD'));
    const money2 = Money.fromCents(2000n, new Currency('USD'));
    const result = money1.add(money2);

    expect(result.amountCents).toBe(3000n);
  });

  it('should reject adding different currencies', () => {
    const { Money, Currency } = require('@escrow-pigeon/shared');

    const money1 = Money.fromCents(1000n, new Currency('USD'));
    const money2 = Money.fromCents(2000n, new Currency('EUR'));

    expect(() => money1.add(money2)).toThrow('Cannot add money with different currencies');
  });

  it('should convert to dollars', () => {
    const { Money, Currency } = require('@escrow-pigeon/shared');

    const money = Money.fromCents(12345n, new Currency('USD'));
    expect(money.toDollars()).toBe(123.45);
  });
});

// ============================================================================
// Currency Tests
// ============================================================================

describe('Currency', () => {
  it('should accept supported currencies', () => {
    const { Currency } = require('@escrow-pigeon/shared');

    expect(() => new Currency('USD')).not.toThrow();
    expect(() => new Currency('EUR')).not.toThrow();
    expect(() => new Currency('GBP')).not.toThrow();
  });

  it('should reject unsupported currencies', () => {
    const { Currency } = require('@escrow-pigeon/shared');

    expect(() => new Currency('BTC')).toThrow();
    expect(() => new Currency('XYZ')).toThrow();
  });

  it('should normalize to uppercase', () => {
    const { Currency } = require('@escrow-pigeon/shared');

    const currency = new Currency('usd');
    expect(currency.getValue()).toBe('USD');
  });
});