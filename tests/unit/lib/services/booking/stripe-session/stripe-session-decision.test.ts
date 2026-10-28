import { describe, expect, it } from 'vitest';

import { decideStoredSessionAction } from '@/lib/services/booking/stripe-session/stripe-session-decision';

const NOW = 1_800_000_000;
const ONE_HOUR = 3600;
const HALF_A_MINUTE = 30;
const REQUEST = { amountCents: 100_000 };

function openSession(overrides: Record<string, unknown> = {}) {
  return {
    status: 'open',
    url: 'https://checkout.stripe.com/c/pay/cs_1',
    expiresAt: NOW + ONE_HOUR,
    amountTotalCents: 100_000,
    ...overrides,
  };
}

describe('decideStoredSessionAction (card #439)', () => {
  it('reuses an open, unexpired session for the same amount', () => {
    expect(decideStoredSessionAction(openSession(), REQUEST, NOW)).toBe('reuse');
  });

  it('expires an open session for a different amount (full vs deposit)', () => {
    const session = openSession({ amountTotalCents: 30_000 });
    expect(decideStoredSessionAction(session, REQUEST, NOW)).toBe('expire');
  });

  it('expires an open session that is about to expire', () => {
    const session = openSession({ expiresAt: NOW + HALF_A_MINUTE });
    expect(decideStoredSessionAction(session, REQUEST, NOW)).toBe('expire');
  });

  it('expires an open session without a URL', () => {
    expect(decideStoredSessionAction(openSession({ url: null }), REQUEST, NOW)).toBe('expire');
  });

  it('reports a completed session so no second session is created', () => {
    const session = openSession({ status: 'complete' });
    expect(decideStoredSessionAction(session, REQUEST, NOW)).toBe('completed');
  });

  it('only marks the row of an already expired session', () => {
    const session = openSession({ status: 'expired' });
    expect(decideStoredSessionAction(session, REQUEST, NOW)).toBe('mark_expired');
  });

  it('skips a session Stripe could not return', () => {
    expect(decideStoredSessionAction(null, REQUEST, NOW)).toBe('skip');
  });
});
