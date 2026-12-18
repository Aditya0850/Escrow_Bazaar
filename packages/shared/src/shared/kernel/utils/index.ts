/**
 * Shared Kernel - Utilities
 * Common utility functions and types
 */

// ============================================================================
// Date/Time Utilities
// ============================================================================

export class DateTime {
  static now(): Date {
    return new Date();
  }

  static fromISO(iso: string): Date {
    return new Date(iso);
  }

  static toISO(date: Date): string {
    return date.toISOString();
  }

  static addDays(date: Date, days: number): Date {
    const result = new Date(date);
    result.setDate(result.getDate() + days);
    return result;
  }

  static addHours(date: Date, hours: number): Date {
    const result = new Date(date);
    result.setHours(result.getHours() + hours);
    return result;
  }

  static isBefore(date1: Date, date2: Date): boolean {
    return date1.getTime() < date2.getTime();
  }

  static isAfter(date1: Date, date2: Date): boolean {
    return date1.getTime() > date2.getTime();
  }

  static diffInDays(date1: Date, date2: Date): number {
    return Math.floor(Math.abs(date1.getTime() - date2.getTime()) / (1000 * 60 * 60 * 24));
  }

  static diffInHours(date1: Date, date2: Date): number {
    return Math.floor(Math.abs(date1.getTime() - date2.getTime()) / (1000 * 60 * 60));
  }

  static formatForDisplay(date: Date, locale: string = 'en-US'): string {
    return date.toLocaleDateString(locale, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  }

  static formatForDisplayTime(date: Date, locale: string = 'en-US'): string {
    return date.toLocaleTimeString(locale, {
      hour: '2-digit',
      minute: '2-digit',
    });
  }
}

// ============================================================================
// UUID Utilities
// ============================================================================

export class UUID {
  static generate(): string {
    return crypto.randomUUID();
  }

  static isValid(uuid: string): boolean {
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    return uuidRegex.test(uuid);
  }
}

// ============================================================================
// Option Type (for nullable values)
// ============================================================================

export type Option<T> = T | null;

export const Option = {
  some<T>(value: T): Option<T> {
    return value;
  },

  none<T>(): Option<T> {
    return null;
  },

  isSome<T>(option: Option<T>): option is T {
    return option !== null;
  },

  isNone<T>(option: Option<T>): option is null {
    return option === null;
  },

  map<T, U>(option: Option<T>, fn: (value: T) => U): Option<U> {
    return option !== null ? fn(option) : null;
  },

  flatMap<T, U>(option: Option<T>, fn: (value: T) => Option<U>): Option<U> {
    return option !== null ? fn(option) : null;
  },

  getOrElse<T>(option: Option<T>, defaultValue: T): T {
    return option !== null ? option : defaultValue;
  },

  match<T, U>(
    option: Option<T>,
    onSome: (value: T) => U,
    onNone: () => U
  ): U {
    return option !== null ? onSome(option) : onNone();
  },
};

// ============================================================================
// Pagination
// ============================================================================

export interface PaginationParams {
  cursor?: string;
  limit: number;
}

export interface PaginatedResult<T> {
  items: T[];
  nextCursor?: string;
  hasMore: boolean;
}

export function createPaginationParams(
  cursor?: string,
  limit: number = 20,
  maxLimit: number = 100
): PaginationParams {
  return {
    cursor,
    limit: Math.min(limit, maxLimit),
  };
}

export function encodeCursor(offset: number): string {
  return Buffer.from(JSON.stringify({ offset }), 'utf-8').toString('base64');
}

export function decodeCursor(cursor: string): number {
  try {
    const decoded = JSON.parse(Buffer.from(cursor, 'base64').toString('utf-8'));
    return decoded.offset ?? 0;
  } catch {
    return 0;
  }
}

// ============================================================================
// Sanitization
// ============================================================================

export function sanitizeString(input: string, maxLength: number = 10000): string {
  return input.trim().slice(0, maxLength);
}

export function sanitizeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;');
}

// ============================================================================
// Export all
// ============================================================================

export const Utils = {
  DateTime,
  UUID,
  Option,
  createPaginationParams,
  encodeCursor,
  decodeCursor,
  sanitizeString,
  sanitizeHtml,
} as const;