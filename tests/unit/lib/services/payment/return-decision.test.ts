import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { resolveReturnDecision, returnPollerTargets } from '@/lib/services/payment/return-decision';

import type {
  PaymentStatus,
  PaymentStatusResult,
} from '@/lib/services/payment/payment-status-client';

const BOOKING_ID = '22222222-2222-4222-8222-222222222222';

function found(overrides: Partial<PaymentStatus> = {}): PaymentStatusResult {
  return {
    kind: 'found',
    status: {
      booking_id: BOOKING_ID,
      payment_id: '11111111-1111-4111-8111-111111111111',
      processor: 'mollie',
      normalized: 'initiated',
      external_status: 'open',
      ...overrides,
    },
  };
}

function decide(result: PaymentStatusResult, host: string | null = 'app.rihlaah.com') {
  return resolveReturnDecision({ result, bookingId: BOOKING_ID, host, orgSlug: 'umrah-travel' });
}

describe('resolveReturnDecision', () => {
  beforeEach(() => {
    vi.stubEnv('BOOKING_CUSTOM_DOMAINS', 'product.demotravel.nl=umrah-travel');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('redirects a paid payment to the success page', () => {
    expect(decide(found({ normalized: 'paid' }))).toEqual({
      kind: 'redirect',
      target: `/booking/success?booking_id=${BOOKING_ID}`,
    });
  });

  it('redirects a failed payment to the cancel page', () => {
    expect(decide(found({ normalized: 'failed' }))).toEqual({
      kind: 'redirect',
      target: `/booking/cancel?booking_id=${BOOKING_ID}`,
    });
  });

  it.each([
    ['initiated', found({ normalized: 'initiated' })],
    ['stale', found({ normalized: 'initiated', stale: true })],
    ['stale failed', found({ normalized: 'failed', stale: true })],
    ['unavailable', { kind: 'unavailable' } as const],
  ])('renders the processing page when the status is %s', (_label, result) => {
    expect(decide(result)).toEqual({
      kind: 'processing',
      targets: {
        successUrl: `/booking/success?booking_id=${BOOKING_ID}`,
        cancelUrl: `/booking/cancel?booking_id=${BOOKING_ID}`,
      },
    });
  });

  it('still redirects a stale but recorded paid payment to the success page', () => {
    expect(decide(found({ normalized: 'paid', stale: true }))).toEqual({
      kind: 'redirect',
      target: `/booking/success?booking_id=${BOOKING_ID}`,
    });
  });

  it('renders not-found when the payment is unknown', () => {
    expect(decide({ kind: 'not_found' })).toEqual({ kind: 'not_found' });
  });

  it('renders not-found when the payment belongs to another booking', () => {
    const other = found({ normalized: 'paid', booking_id: '33333333-3333-4333-8333-333333333333' });
    expect(decide(other)).toEqual({ kind: 'not_found' });
  });

  it('scopes the targets by organization on the shared booking host', () => {
    expect(decide(found({ normalized: 'paid' }), 'book.rihlaah.com')).toEqual({
      kind: 'redirect',
      target: `/umrah-travel/booking/success?booking_id=${BOOKING_ID}`,
    });
    expect(decide(found({ normalized: 'failed' }), 'staging.book.rihlaah.com')).toEqual({
      kind: 'redirect',
      target: `/umrah-travel/booking/cancel?booking_id=${BOOKING_ID}`,
    });
  });

  it('keeps the bare paths on a custom booking domain', () => {
    expect(decide(found({ normalized: 'paid' }), 'product.demotravel.nl')).toEqual({
      kind: 'redirect',
      target: `/booking/success?booking_id=${BOOKING_ID}`,
    });
    expect(decide(found({ normalized: 'failed' }), 'product.demotravel.nl')).toEqual({
      kind: 'redirect',
      target: `/booking/cancel?booking_id=${BOOKING_ID}`,
    });
  });

  it('carries the payment id to the result pages as proof (card #396)', () => {
    const paymentId = '11111111-1111-4111-8111-111111111111';
    const decision = resolveReturnDecision({
      result: found({ normalized: 'paid' }),
      bookingId: BOOKING_ID,
      paymentId,
      host: 'app.rihlaah.com',
      orgSlug: 'umrah-travel',
    });
    expect(decision).toEqual({
      kind: 'redirect',
      target: `/booking/success?booking_id=${BOOKING_ID}&payment_id=${paymentId}`,
    });
  });
});

describe('returnPollerTargets (UC-PLAT-135)', () => {
  const targets = {
    successUrl: `/booking/success?booking_id=${BOOKING_ID}`,
    cancelUrl: `/booking/cancel?booking_id=${BOOKING_ID}`,
  };

  it('sends a paid payment to the success page', () => {
    expect(returnPollerTargets(targets).paidUrl).toBe(targets.successUrl);
  });

  it('sends a failed or expired payment to the retry page', () => {
    expect(returnPollerTargets(targets).failedUrl).toBe(targets.cancelUrl);
  });

  it('keeps a payment still open after polling on the page with the status link', () => {
    const pollerTargets = returnPollerTargets(targets);
    expect(pollerTargets.fallbackUrl).toBe(targets.successUrl);
    expect(pollerTargets).not.toHaveProperty('exhaustedUrl');
  });
});
