/**
 * Shared Kernel - Application Errors
 * Structured error handling with proper serialization
 */

// ============================================================================
// Base Application Error
// ============================================================================

export abstract class AppError extends Error {
  public readonly code: string;
  public readonly statusCode: number;
  public readonly context?: Record<string, unknown>;
  public readonly path?: string[];

  constructor(
    code: string,
    message: string,
    statusCode: number,
    context?: Record<string, unknown>,
    path?: string[]
  ) {
    super(message);
    this.name = this.constructor.name;
    this.code = code;
    this.statusCode = statusCode;
    this.context = context;
    this.path = path;
    Error.captureStackTrace(this, this.constructor);
  }

  public toJSON(): Record<string, unknown> {
    return {
      code: this.code,
      message: this.message,
      statusCode: this.statusCode,
      context: this.context,
      path: this.path,
    };
  }
}

// ============================================================================
// Specific Error Types
// ============================================================================

export class ValidationError extends AppError {
  constructor(message: string, context?: Record<string, unknown>, path?: string[]) {
    super('VALIDATION_ERROR', message, 400, context, path);
  }
}

export class NotFoundError extends AppError {
  constructor(resource: string, id: string) {
    super('NOT_FOUND', `${resource} with id ${id} not found`, 404, { resource, id });
  }
}

export class UnauthorizedError extends AppError {
  constructor(message: string = 'Unauthorized', context?: Record<string, unknown>) {
    super('UNAUTHORIZED', message, 401, context);
  }
}

export class ForbiddenError extends AppError {
  constructor(message: string = 'Forbidden', context?: Record<string, unknown>) {
    super('UNAUTHORIZED', message, 403, context);
  }
}

export class ConflictError extends AppError {
  constructor(message: string, context?: Record<string, unknown>) {
    super('CONFLICT', message, 409, context);
  }
}

export class IdempotencyConflictError extends AppError {
  constructor(key: string) {
    super('IDEMPOTENCY_CONFLICT', `Duplicate idempotency key: ${key}`, 409, { key });
  }
}

export class RateLimitedError extends AppError {
  constructor(retryAfter?: number) {
    super('RATE_LIMITED', 'Rate limit exceeded', 429, { retryAfter });
  }
}

export class PaymentRequiredError extends AppError {
  constructor(message: string = 'Payment required', context?: Record<string, unknown>) {
    super('PAYMENT_REQUIRED', message, 402, context);
  }
}

export class ProviderError extends AppError {
  constructor(provider: string, originalError: Error) {
    super('PROVIDER_ERROR', `${provider} error: ${originalError.message}`, 502, {
      provider,
      originalMessage: originalError.message,
    });
  }
}

export class InternalError extends AppError {
  constructor(message: string = 'Internal server error', context?: Record<string, unknown>) {
    super('INTERNAL_ERROR', message, 500, context);
  }
}

// ============================================================================
// Error Factory
// ============================================================================

export class ErrorFactory {
  static validation(message: string, context?: Record<string, unknown>, path?: string[]): ValidationError {
    return new ValidationError(message, context, path);
  }

  static notFound(resource: string, id: string): NotFoundError {
    return new NotFoundError(resource, id);
  }

  static unauthorized(message?: string, context?: Record<string, unknown>): UnauthorizedError {
    return new UnauthorizedError(message, context);
  }

  static forbidden(message?: string, context?: Record<string, unknown>): ForbiddenError {
    return new ForbiddenError(message, context);
  }

  static conflict(message: string, context?: Record<string, unknown>): ConflictError {
    return new ConflictError(message, context);
  }

  static idempotencyConflict(key: string): IdempotencyConflictError {
    return new IdempotencyConflictError(key);
  }

  static rateLimited(retryAfter?: number): RateLimitedError {
    return new RateLimitedError(retryAfter);
  }

  static paymentRequired(message?: string, context?: Record<string, unknown>): PaymentRequiredError {
    return new PaymentRequiredError(message, context);
  }

  static provider(provider: string, error: Error): ProviderError {
    return new ProviderError(provider, error);
  }

  static internal(message?: string, context?: Record<string, unknown>): InternalError {
    return new InternalError(message, context);
  }
}

// ============================================================================
// Result Type (for functional error handling)
// ============================================================================

export type Result<T, E extends AppError = AppError> =
  | { ok: true; value: T }
  | { ok: false; error: E };

export const Result = {
  ok<T>(value: T): Result<T, never> {
    return { ok: true, value };
  },

  err<E extends AppError>(error: E): Result<never, E> {
    return { ok: false, error };
  },

  isOk<T, E extends AppError>(result: Result<T, E>): result is { ok: true; value: T } {
    return result.ok === true;
  },

  isErr<T, E extends AppError>(result: Result<T, E>): result is { ok: false; error: E } {
    return result.ok === false;
  },
};

// ============================================================================
// Export all
// ============================================================================

export const Errors = {
  AppError,
  ValidationError,
  NotFoundError,
  UnauthorizedError,
  ForbiddenError,
  ConflictError,
  IdempotencyConflictError,
  RateLimitedError,
  PaymentRequiredError,
  ProviderError,
  InternalError,
  ErrorFactory,
  Result,
} as const;