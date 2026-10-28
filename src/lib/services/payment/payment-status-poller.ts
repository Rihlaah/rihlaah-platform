import { fetchPaymentStatus } from './payment-status-client';

import type { PaymentStatusQuery, PaymentStatusResult } from './payment-status-client';

// Browser-side follow-up for a payment that was still `initiated` when the
// customer came back (card #309): ask payment-status a few more times before
// giving up. Injected fetch/wait keep it testable without timers or network.

export type PollOutcome = 'paid' | 'failed' | 'exhausted' | 'cancelled';

export interface PollPaymentStatusOptions {
  query: PaymentStatusQuery;
  attempts?: number;
  intervalMs?: number;
  fetchStatus?: (query: PaymentStatusQuery) => Promise<PaymentStatusResult>;
  wait?: (ms: number) => Promise<void>;
  isCancelled?: () => boolean;
}

// Every 2 s for up to 30 s (card #445).
export const POLL_ATTEMPTS = 15;
export const POLL_INTERVAL_MS = 2000;

function waitFor(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function settledOutcome(result: PaymentStatusResult): PollOutcome | null {
  if (result.kind !== 'found') {
    return null;
  }
  if (result.status.normalized === 'paid') {
    return 'paid';
  }
  return result.status.normalized === 'failed' && !result.status.stale ? 'failed' : null;
}

export async function pollPaymentStatus(options: PollPaymentStatusOptions): Promise<PollOutcome> {
  const fetchStatus = options.fetchStatus ?? ((query) => fetchPaymentStatus(query));
  const wait = options.wait ?? waitFor;
  const isCancelled = options.isCancelled ?? (() => false);

  for (let attempt = 0; attempt < (options.attempts ?? POLL_ATTEMPTS); attempt++) {
    await wait(options.intervalMs ?? POLL_INTERVAL_MS);
    if (isCancelled()) {
      return 'cancelled';
    }
    const outcome = settledOutcome(await fetchStatus(options.query));
    if (outcome) {
      return outcome;
    }
  }
  return 'exhausted';
}
