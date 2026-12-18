/**
 * Shared Kernel - Domain Events
 * Event-driven communication between modules
 */

import { ValueObject } from '../value-objects';

// ============================================================================
// Base Domain Event
// ============================================================================

export interface DomainEventMetadata {
  correlationId?: string;
  causationId?: string;
  userId?: string;
  timestamp: Date;
}

export abstract class DomainEvent {
  public readonly eventId: string;
  public readonly eventType: string;
  public readonly aggregateId: string;
  public readonly aggregateType: string;
  public readonly occurredAt: Date;
  public readonly metadata: DomainEventMetadata;

  constructor(
    aggregateType: string,
    aggregateId: string,
    metadata: Partial<DomainEventMetadata> = {}
  ) {
    this.eventId = crypto.randomUUID();
    this.eventType = this.constructor.name;
    this.aggregateType = aggregateType;
    this.aggregateId = aggregateId;
    this.occurredAt = new Date();
    this.metadata = {
      correlationId: metadata.correlationId,
      causationId: metadata.causationId,
      userId: metadata.userId,
      timestamp: metadata.timestamp || new Date(),
    };
  }

  public abstract toJSON(): Record<string, unknown>;
}

// ============================================================================
// Event Bus Interface
// ============================================================================

export interface EventHandler<T extends DomainEvent> {
  handle(event: T): Promise<void>;
}

export interface EventBus {
  publish<T extends DomainEvent>(event: T): Promise<void>;
  subscribe<T extends DomainEvent>(
    eventType: string,
    handler: EventHandler<T>
  ): void;
  unsubscribe<T extends DomainEvent>(
    eventType: string,
    handler: EventHandler<T>
  ): void;
}

// ============================================================================
// In-Memory Event Bus (for development/testing)
// ============================================================================

export class InMemoryEventBus implements EventBus {
  private handlers: Map<string, EventHandler<DomainEvent>[]> = new Map();

  async publish<T extends DomainEvent>(event: T): Promise<void> {
    const handlers = this.handlers.get(event.eventType) || [];
    await Promise.all(handlers.map((handler) => handler.handle(event)));
  }

  subscribe<T extends DomainEvent>(
    eventType: string,
    handler: EventHandler<T>
  ): void {
    const existing = this.handlers.get(eventType) || [];
    existing.push(handler as EventHandler<DomainEvent>);
    this.handlers.set(eventType, existing);
  }

  unsubscribe<T extends DomainEvent>(
    eventType: string,
    handler: EventHandler<T>
  ): void {
    const existing = this.handlers.get(eventType) || [];
    const filtered = existing.filter((h) => h !== handler);
    this.handlers.set(eventType, filtered);
  }
}

// ============================================================================
// Event Store Interface
// ============================================================================

export interface StoredEvent {
  id: string;
  aggregateType: string;
  aggregateId: string;
  eventType: string;
  eventVersion: number;
  payload: Record<string, unknown>;
  metadata: DomainEventMetadata;
  createdAt: Date;
}

export interface EventStore {
  append(event: DomainEvent): Promise<void>;
  getEvents(aggregateType: string, aggregateId: string): Promise<StoredEvent[]>;
  getEventsByCorrelationId(correlationId: string): Promise<StoredEvent[]>;
}

// ============================================================================
// Export all
// ============================================================================

export const Events = {
  DomainEvent,
  InMemoryEventBus,
} as const;