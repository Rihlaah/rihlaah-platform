import { describe, expect, it } from 'vitest';

import { hajjAnalyticsBatchSchema } from '@/lib/validations/hajj-analytics-event.schema';

// Card #687: the ingest body (CONTRACT §3).

const VISITOR_ID = '3f2b8c1e-5a4d-4e6f-9b7a-1c2d3e4f5a6b';
const SESSION_ID = '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d';

function batch(overrides: Record<string, unknown> = {}) {
  return {
    visitorId: VISITOR_ID,
    sessionId: SESSION_ID,
    deviceType: 'mobile',
    source: 'whatsapp',
    events: [
      { type: 'step_view', stepKey: 'aanmelden' },
      { type: 'faq_open', target: 'q2' },
    ],
    ...overrides,
  };
}

const MAX_EVENTS = 20;
const KEY_MAX_LENGTH = 64;

function eventsOf(count: number) {
  return Array.from({ length: count }, () => ({ type: 'page_view' }));
}

describe('hajjAnalyticsBatchSchema', () => {
  it('accepts the contract example', () => {
    expect(hajjAnalyticsBatchSchema.safeParse(batch()).success).toBe(true);
  });

  it('accepts 1 and 20 events', () => {
    expect(hajjAnalyticsBatchSchema.safeParse(batch({ events: eventsOf(1) })).success).toBe(true);
    expect(
      hajjAnalyticsBatchSchema.safeParse(batch({ events: eventsOf(MAX_EVENTS) })).success,
    ).toBe(true);
  });

  it.each([
    ['an unknown event type', { events: [{ type: 'purchase' }] }],
    ['no events', { events: [] }],
    ['21 events', { events: eventsOf(MAX_EVENTS + 1) }],
    ['a bad visitor uuid', { visitorId: 'not-a-uuid' }],
    ['a bad session uuid', { sessionId: '123' }],
    ['a bad target', { events: [{ type: 'faq_open', target: 'q 2 / x' }] }],
    ['a bad step key', { events: [{ type: 'step_view', stepKey: 'Aan Melden' }] }],
    [
      'a too long step key',
      { events: [{ type: 'step_view', stepKey: 'a'.repeat(KEY_MAX_LENGTH + 1) }] },
    ],
    ['an unknown device', { deviceType: 'watch' }],
    ['an unknown source', { source: 'email' }],
    ['an extra key on the batch', { email: 'a@b.nl' }],
    ['an extra key on an event', { events: [{ type: 'page_view', name: 'Jan' }] }],
  ])('rejects %s', (_label, overrides) => {
    expect(hajjAnalyticsBatchSchema.safeParse(batch(overrides)).success).toBe(false);
  });
});
