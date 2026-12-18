/**
 * Shared Kernel - Base Entities
 * Immutable entity base classes with identity
 */

import { ValueObject } from '../value-objects';

// ============================================================================
// Base Entity
// ============================================================================

export abstract class BaseEntity<ID extends ValueObject<string>> {
  public readonly id: ID;
  public readonly createdAt: Date;
  public readonly updatedAt: Date;

  constructor(id: ID, createdAt: Date = new Date(), updatedAt: Date = new Date()) {
    this.id = id;
    this.createdAt = createdAt;
    this.updatedAt = updatedAt;
  }

  public equals(other: BaseEntity<ID>): boolean {
    if (!(other instanceof this.constructor)) return false;
    return this.id.equals(other.id);
  }
}

// ============================================================================
// Aggregate Root
// ============================================================================

import { DomainEvent } from '../events';

export abstract class AggregateRoot<ID extends ValueObject<string>> extends BaseEntity<ID> {
  private _domainEvents: DomainEvent[] = [];

  get domainEvents(): ReadonlyArray<DomainEvent> {
    return this._domainEvents;
  }

  protected addDomainEvent(event: DomainEvent): void {
    this._domainEvents.push(event);
  }

  public clearDomainEvents(): void {
    this._domainEvents = [];
  }
}

// ============================================================================
// Entity Reference (for cross-aggregate references)
// ============================================================================

export abstract class EntityReference<ID extends ValueObject<string>> {
  public readonly id: ID;

  constructor(id: ID) {
    this.id = id;
  }

  public equals(other: EntityReference<ID>): boolean {
    if (!(other instanceof this.constructor)) return false;
    return this.id.equals(other.id);
  }
}

// ============================================================================
// Export all
// ============================================================================

export const Entities = {
  BaseEntity,
  AggregateRoot,
  EntityReference,
} as const;