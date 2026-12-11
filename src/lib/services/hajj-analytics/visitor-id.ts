import { readStoredValue, writeStoredValue } from './safe-storage';

// Card #687: an anonymous visitor id (kept on the device) and a session id (kept for the tab).
// Random ids only: nothing here identifies a person.

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface HajjVisitorIdentity {
  visitorId: string;
  sessionId: string;
}

const HEX_BASE = 16;
const VARIANT_MASK = 0x3;
const VARIANT_BITS = 0x8;

function newUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const random = Math.floor(Math.random() * HEX_BASE);
    const digit = char === 'x' ? random : (random & VARIANT_MASK) | VARIANT_BITS;
    return digit.toString(HEX_BASE);
  });
}

function storedOrNewId(kind: 'local' | 'session', key: string): string {
  const stored = readStoredValue(kind, key);
  if (stored && UUID_PATTERN.test(stored)) {
    return stored;
  }
  const created = newUuid();
  writeStoredValue(kind, key, created);
  return created;
}

export function hajjVisitorStorageKey(orgSlug: string, seasonSlug: string): string {
  return `hajj-analytics:${orgSlug}:${seasonSlug}`;
}

export function getHajjVisitorIdentity(orgSlug: string, seasonSlug: string): HajjVisitorIdentity {
  const key = hajjVisitorStorageKey(orgSlug, seasonSlug);
  return {
    visitorId: storedOrNewId('local', key),
    sessionId: storedOrNewId('session', key),
  };
}
