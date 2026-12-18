/**
 * Shared Kernel - Value Objects
 * Immutable primitives with validation and business logic
 */

import { z } from 'zod';

// ============================================================================
// Base Value Object
// ============================================================================

export abstract class ValueObject<T> {
  protected readonly value: T;

  constructor(value: T) {
    this.value = Object.freeze(value);
  }

  public getValue(): T {
    return this.value;
  }

  public equals(other: ValueObject<T>): boolean {
    if (!(other instanceof this.constructor)) return false;
    return JSON.stringify(this.value) === JSON.stringify(other.getValue());
  }

  public toString(): string {
    return JSON.stringify(this.value);
  }
}

// ============================================================================
// Primitive Value Objects
// ============================================================================

export class UserId extends ValueObject<string> {
  private static readonly schema = z.string().uuid();

  constructor(value: string) {
    const parsed = UserId.schema.parse(value);
    super(parsed);
  }

  static create(): UserId {
    return new UserId(crypto.randomUUID());
  }
}

export class DealId extends ValueObject<string> {
  private static readonly schema = z.string().uuid();

  constructor(value: string) {
    const parsed = DealId.schema.parse(value);
    super(parsed);
  }

  static create(): DealId {
    return new DealId(crypto.randomUUID());
  }
}

export class ListingId extends ValueObject<string> {
  private static readonly schema = z.string().uuid();

  constructor(value: string) {
    const parsed = ListingId.schema.parse(value);
    super(parsed);
  }

  static create(): ListingId {
    return new ListingId(crypto.randomUUID());
  }
}

export class CategoryId extends ValueObject<string> {
  private static readonly schema = z.string().uuid();

  constructor(value: string) {
    const parsed = CategoryId.schema.parse(value);
    super(parsed);
  }

  static create(): CategoryId {
    return new CategoryId(crypto.randomUUID());
  }
}

export class PaymentId extends ValueObject<string> {
  private static readonly schema = z.string().uuid();

  constructor(value: string) {
    const parsed = PaymentId.schema.parse(value);
    super(parsed);
  }

  static create(): PaymentId {
    return new PaymentId(crypto.randomUUID());
  }
}

export class PayoutId extends ValueObject<string> {
  private static readonly schema = z.string().uuid();

  constructor(value: string) {
    const parsed = PayoutId.schema.parse(value);
    super(parsed);
  }

  static create(): PayoutId {
    return new PayoutId(crypto.randomUUID());
  }
}

export class Email extends ValueObject<string> {
  private static readonly schema = z.string().email().toLowerCase().trim();

  constructor(value: string) {
    const parsed = Email.schema.parse(value);
    super(parsed);
  }
}

export class Currency extends ValueObject<string> {
  private static readonly schema = z.string().length(3).toUpperCase();

  private static readonly SUPPORTED = ['USD', 'EUR', 'GBP'] as const;

  constructor(value: string) {
    const parsed = Currency.schema.parse(value);
    if (!Currency.SUPPORTED.includes(parsed as (typeof Currency.SUPPORTED)[number])) {
      throw new Error(`Unsupported currency: ${parsed}`);
    }
    super(parsed);
  }

  static isSupported(currency: string): boolean {
    return Currency.SUPPORTED.includes(currency as (typeof Currency.SUPPORTED)[number]);
  }
}

export class Money extends ValueObject<{ amountCents: bigint; currency: Currency }> {
  private static readonly schema = z.object({
    amountCents: z.bigint().nonnegative(),
    currency: z.instanceof(Currency),
  });

  constructor(amountCents: bigint, currency: Currency) {
    const parsed = Money.schema.parse({ amountCents, currency });
    super(parsed);
  }

  static fromCents(amountCents: bigint, currency: Currency): Money {
    return new Money(amountCents, currency);
  }

  static fromDollars(amount: number, currency: Currency): Money {
    return new Money(BigInt(Math.round(amount * 100)), currency);
  }

  get amountCents(): bigint {
    return this.value.amountCents;
  }

  get currency(): Currency {
    return this.value.currency;
  }

  add(other: Money): Money {
    if (!this.currency.equals(other.currency)) {
      throw new Error('Cannot add money with different currencies');
    }
    return new Money(this.amountCents + other.amountCents, this.currency);
  }

  subtract(other: Money): Money {
    if (!this.currency.equals(other.currency)) {
      throw new Error('Cannot subtract money with different currencies');
    }
    return new Money(this.amountCents - other.amountCents, this.currency);
  }

  multiply(factor: number): Money {
    return new Money(this.amountCents * BigInt(Math.round(factor * 10000)) / 10000n, this.currency);
  }

  toDollars(): number {
    return Number(this.amountCents) / 100;
  }

  toString(): string {
    return `${this.toDollars().toFixed(2)} ${this.currency.getValue()}`;
  }
}

export class Percentage extends ValueObject<number> {
  private static readonly schema = z.number().min(0).max(10000);

  constructor(basisPoints: number) {
    const parsed = Percentage.schema.parse(Math.round(basisPoints));
    super(parsed);
  }

  static fromPercent(percent: number): Percentage {
    return new Percentage(Math.round(percent * 100));
  }

  static fromBasisPoints(basisPoints: number): Percentage {
    return new Percentage(basisPoints);
  }

  toPercent(): number {
    return this.value / 100;
  }

  toBasisPoints(): number {
    return this.value;
  }

  applyTo(money: Money): Money {
    const resultCents = (money.amountCents * BigInt(this.value)) / 10000n;
    return new Money(resultCents, money.currency);
  }
}

export class InvitationToken extends ValueObject<string> {
  private static readonly schema = z.string().min(32).max(64);

  constructor(value: string) {
    const parsed = InvitationToken.schema.parse(value);
    super(parsed);
  }

  static create(): InvitationToken {
    const array = new Uint8Array(32);
    crypto.getRandomValues(array);
    return new InvitationToken(Array.from(array, (b) => b.toString(16).padStart(2, '0')).join(''));
  }
}

export class AgreementHash extends ValueObject<string> {
  private static readonly schema = z.string().length(64).regex(/^[a-f0-9]+$/);

  constructor(value: string) {
    const parsed = AgreementHash.schema.parse(value.toLowerCase());
    super(parsed);
  }

  static async create(content: string): Promise<AgreementHash> {
    const encoder = new TextEncoder();
    const data = encoder.encode(content);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return new AgreementHash(hashArray.map((b) => b.toString(16).padStart(2, '0')).join(''));
  }
}

export class IdempotencyKey extends ValueObject<string> {
  private static readonly schema = z.string().uuid();

  constructor(value: string) {
    const parsed = IdempotencyKey.schema.parse(value);
    super(parsed);
  }

  static create(): IdempotencyKey {
    return new IdempotencyKey(crypto.randomUUID());
  }
}

// ============================================================================
// Export all
// ============================================================================

export const ValueObjects = {
  UserId,
  DealId,
  ListingId,
  CategoryId,
  PaymentId,
  PayoutId,
  Email,
  Currency,
  Money,
  Percentage,
  InvitationToken,
  AgreementHash,
  IdempotencyKey,
} as const;