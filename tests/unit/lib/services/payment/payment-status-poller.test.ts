import { describe, expect, it, vi } from 'vitest';

import {
  POLL_ATTEMPTS,
  POLL_INTERVAL_MS,
  pollPaymentStatus,
} from '@/lib/services/payment/payment-status-poller';

import type {
  NormalizedPaymentStatus,
  PaymentStatusResult,
} from '@/lib/services/payment/payment-status-client';

const QUERY = { paymentId: '11111111-1111-4111-8111-111111111111' };
const noWait = vi.fn(async () => undefined);

function status(normalized: NormalizedPaymentStatus, stale?: true): PaymentStatusResult {
  return {
    kind: 'found',
    status: {
      booking_id: 'b',
      payment_id: 'p',
      processor: 'mollie',
      normalized,
      external_status: null,
      ...(stale ? { stale } : {}),
    },
  };
}

function sequence(...results: PaymentStatusResult[]) {
  const fetchStatus = vi.fn(async () => results.shift() ?? status('initiated'));
  return fetchStatus;
}

describe('pollPaymentStatus', () => {
  it('stops at the first paid answer', async () => {
    const fetchStatus = sequence(status('initiated'), status('paid'));
    await expect(pollPaymentStatus({ query: QUERY, fetchStatus, wait: noWait })).resolves.toBe(
      'paid',
    );
    expect(fetchStatus).toHaveBeenCalledTimes(2);
  });

  it('stops at a failed answer', async () => {
    const fetchStatus = sequence(status('failed'));
    await expect(pollPaymentStatus({ query: QUERY, fetchStatus, wait: noWait })).resolves.toBe(
      'failed',
    );
  });

  it('keeps polling through stale and unavailable answers', async () => {
    const fetchStatus = sequence(
      status('failed', true),
      { kind: 'unavailable' },
      { kind: 'not_found' },
      status('paid'),
    );
    await expect(pollPaymentStatus({ query: QUERY, fetchStatus, wait: noWait })).resolves.toBe(
      'paid',
    );
  });

  it('gives up after 30 seconds of attempts, waiting two seconds before each', async () => {
    const fetchStatus = sequence();
    const wait = vi.fn(async () => undefined);
    await expect(pollPaymentStatus({ query: QUERY, fetchStatus, wait })).resolves.toBe('exhausted');
    expect(fetchStatus).toHaveBeenCalledTimes(POLL_ATTEMPTS);
    expect(wait).toHaveBeenCalledWith(POLL_INTERVAL_MS);
  });

  it('stops without fetching once cancelled', async () => {
    const fetchStatus = sequence();
    await expect(
      pollPaymentStatus({ query: QUERY, fetchStatus, wait: noWait, isCancelled: () => true }),
    ).resolves.toBe('cancelled');
    expect(fetchStatus).not.toHaveBeenCalled();
  });
});
