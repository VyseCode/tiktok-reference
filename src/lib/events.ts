export type DomainEvent = {
  type: string;
  entity: Record<string, unknown>;
  version: number;
  occurredAt: string;
  clientMutationId?: string;
};

/**
 * Realtime seam: currently a logged no-op. Later fans out to SSE/WebSocket
 * gateway without touching services or routes.
 */
export function publish(event: Omit<DomainEvent, "occurredAt"> & { occurredAt?: string }): void {
  const full: DomainEvent = { occurredAt: new Date().toISOString(), ...event };
  if (process.env.NODE_ENV !== "production") {
    console.debug("[event]", full.type, JSON.stringify(full.entity).slice(0, 120));
  }
}
