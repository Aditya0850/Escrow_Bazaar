import { describe, it, expect } from 'vitest';
import {
  Currency,
  CURRENCY_REGISTRY,
  SUPPORTED_CURRENCY_CODES,
  getCurrencyExponent,
  getCurrencyMetadata,
  getSupportedCurrencies,
  toStripeAmount,
  fromStripeAmount,
  formatMinorAmount,
} from '@escrow-pigeon/shared';

describe('Multi-Currency Support', () => {
  it('supports major Stripe currencies including zero-decimal currencies', () => {
    expect(SUPPORTED_CURRENCY_CODES.length).toBeGreaterThanOrEqual(16);
    for (const code of ['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'INR', 'SGD', 'JPY', 'KRW']) {
      expect(Currency.isSupported(code)).toBe(true);
      expect(Currency.isSupported(code.toLowerCase())).toBe(true);
    }
  });

  it('rejects unsupported or malformed currency codes', () => {
    expect(Currency.isSupported('BTC')).toBe(false);
    expect(Currency.isSupported('XYZ')).toBe(false);
    expect(() => new Currency('BTC')).toThrow('Unsupported currency');
    expect(() => getCurrencyMetadata('INVALID')).toThrow('Unsupported currency');
  });

  it('returns correct ISO-4217 minor-unit exponents', () => {
    expect(getCurrencyExponent('USD')).toBe(2);
    expect(getCurrencyExponent('EUR')).toBe(2);
    expect(getCurrencyExponent('INR')).toBe(2);
    expect(getCurrencyExponent('JPY')).toBe(0);
    expect(getCurrencyExponent('KRW')).toBe(0);
    expect(new Currency('jpy').decimals).toBe(0);
    expect(new Currency('usd').symbol).toBe('$');
  });

  it('exposes metadata list matching registry keys', () => {
    const list = getSupportedCurrencies();
    expect(list.length).toBe(Object.keys(CURRENCY_REGISTRY).length);
    expect(list.find((c) => c.code === 'JPY')?.decimals).toBe(0);
  });

  it('safely converts BigInt minor units to/from Stripe numbers', () => {
    expect(toStripeAmount(0n)).toBe(0);
    expect(toStripeAmount(12345n)).toBe(12345);
    expect(fromStripeAmount(12345)).toBe(12345n);

    expect(() => toStripeAmount(-1n)).toThrow('negative');
    expect(() => toStripeAmount(BigInt(Number.MAX_SAFE_INTEGER) + 1n)).toThrow('MAX_SAFE_INTEGER');
    expect(() => fromStripeAmount(12.5)).toThrow('Invalid Stripe amount');
    expect(() => fromStripeAmount(-5)).toThrow('Invalid Stripe amount');
  });

  it('formats 2-decimal and 0-decimal currencies properly', () => {
    expect(formatMinorAmount(12345n, 'USD')).toBe('$123.45');
    expect(formatMinorAmount(1500n, 'JPY')).toBe('¥1,500');
  });
});
