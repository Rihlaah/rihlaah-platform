import { describe, expect, it } from 'vitest';

import {
  resolvePublicPaymentFormNotice,
  resolvePublicPaymentView,
} from '@/lib/services/payment/public-payment-view-resolver';

import type {
  NormalizedPaymentStatus,
  PaymentStatusResult,
} from '@/lib/services/payment/payment-status-client';
import type { PublicPaymentViewInput } from '@/lib/services/payment/public-payment-view-resolver';

function input(overrides: Partial<PublicPaymentViewInput> = {}): PublicPaymentViewInput {
  return {
    booking: { booking_status: 'confirmed', payment_status: 'deposit_paid' },
    payment: { amount: 500, stripe_status: 'pending' },
    outstandingBalance: 500,
    searchParams: {},
    pulledStatus: null,
    ...overrides,
  };
}

function pulled(normalized: NormalizedPaymentStatus, stale?: true): PaymentStatusResult {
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

const mollieRow = { amount: 500, stripe_status: 'initiated' };

describe('resolvePublicPaymentView — Stripe', () => {
  it('shows the cancelled view for a cancelled booking, whatever the URL says', () => {
    const cancelled = { booking_status: 'cancelled', payment_status: 'unpaid' };
    expect(resolvePublicPaymentView(input({ booking: cancelled }))).toBe('cancelled');
    expect(
      resolvePublicPaymentView(input({ booking: cancelled, searchParams: { status: 'success' } })),
    ).toBe('cancelled');
  });

  it('shows already paid for a fully paid booking', () => {
    expect(
      resolvePublicPaymentView(
        input({ booking: { booking_status: 'confirmed', payment_status: 'paid' } }),
      ),
    ).toBe('already_paid');
    expect(resolvePublicPaymentView(input({ outstandingBalance: 0 }))).toBe('already_paid');
  });

  it('shows already paid for a booking in credit (overpaid)', () => {
    expect(
      resolvePublicPaymentView(
        input({ booking: { booking_status: 'confirmed', payment_status: 'overpaid' } }),
      ),
    ).toBe('already_paid');
  });

  it('shows the overpaid view when the link exceeds the outstanding balance', () => {
    expect(resolvePublicPaymentView(input({ outstandingBalance: 200 }))).toBe('overpaid');
  });

  // Card #445: the URL alone never shows the thank-you page.
  it.each([{ status: 'success' }, { redirect_status: 'succeeded' }])(
    'does not trust the Stripe success hint %o for an unpaid row',
    (searchParams) => {
      expect(resolvePublicPaymentView(input({ searchParams }))).toBe('form');
      expect(resolvePublicPaymentFormNotice(input({ searchParams }))).toBe('processing');
    },
  );

  it('shows the thank-you after a Stripe return once the row is paid', () => {
    const paidRow = { amount: 500, stripe_status: 'paid' };
    const searchParams = { status: 'success' };
    // Right after paying the balance is 0, but the thank-you page wins.
    expect(
      resolvePublicPaymentView(input({ payment: paidRow, searchParams, outstandingBalance: 0 })),
    ).toBe('success');
  });

  it('shows the failed notice where the polling ends without a payment', () => {
    expect(resolvePublicPaymentView(input({ searchParams: { status: 'failed' } }))).toBe('form');
    expect(resolvePublicPaymentFormNotice(input({ searchParams: { status: 'failed' } }))).toBe(
      'failed',
    );
  });

  it('shows success when the row is paid or succeeded', () => {
    for (const stripeStatus of ['paid', 'succeeded']) {
      expect(
        resolvePublicPaymentView(input({ payment: { amount: 500, stripe_status: stripeStatus } })),
      ).toBe('success');
    }
  });

  it('shows the form otherwise', () => {
    expect(resolvePublicPaymentView(input())).toBe('form');
    expect(resolvePublicPaymentView(input({ searchParams: { status: 'cancelled' } }))).toBe('form');
  });

  it('lets a paid row win over a non-success URL hint', () => {
    expect(
      resolvePublicPaymentView(
        input({
          payment: { amount: 500, stripe_status: 'paid' },
          searchParams: { redirect_status: 'failed' },
        }),
      ),
    ).toBe('success');
  });
});

describe('resolvePublicPaymentView — processor return (?return=1)', () => {
  const returned = { return: '1' };

  it('shows success when the pulled status is paid', () => {
    expect(
      resolvePublicPaymentView(
        input({ payment: mollieRow, searchParams: returned, pulledStatus: pulled('paid') }),
      ),
    ).toBe('success');
  });

  it('ignores a success hint in the URL', () => {
    expect(
      resolvePublicPaymentView(
        input({
          payment: mollieRow,
          searchParams: { ...returned, status: 'success', redirect_status: 'succeeded' },
          pulledStatus: pulled('failed'),
        }),
      ),
    ).toBe('form');
  });

  it.each([
    ['failed', pulled('failed')],
    ['initiated', pulled('initiated')],
    ['stale', pulled('initiated', true)],
    ['unavailable', { kind: 'unavailable' } as const],
  ])('keeps the form when the pulled status is %s', (_label, pulledStatus) => {
    expect(
      resolvePublicPaymentView(input({ payment: mollieRow, searchParams: returned, pulledStatus })),
    ).toBe('form');
  });

  it('lets a paid row win when the webhook already landed', () => {
    expect(
      resolvePublicPaymentView(
        input({
          payment: { amount: 500, stripe_status: 'paid' },
          searchParams: returned,
          outstandingBalance: 0,
          booking: { booking_status: 'confirmed', payment_status: 'paid' },
        }),
      ),
    ).toBe('success');
  });
});

describe('resolvePublicPaymentFormNotice', () => {
  const returned = { return: '1' };

  it('shows no notice without a processor return', () => {
    expect(resolvePublicPaymentFormNotice(input({ pulledStatus: pulled('failed') }))).toBeNull();
  });

  it('shows the failed notice for a failed pull or a failed row', () => {
    expect(
      resolvePublicPaymentFormNotice(
        input({ searchParams: returned, pulledStatus: pulled('failed') }),
      ),
    ).toBe('failed');
    expect(
      resolvePublicPaymentFormNotice(
        input({ searchParams: returned, payment: { amount: 500, stripe_status: 'failed' } }),
      ),
    ).toBe('failed');
  });

  it.each([
    ['initiated', pulled('initiated')],
    ['stale', pulled('failed', true)],
    ['unavailable', { kind: 'unavailable' } as const],
  ])('shows the processing notice when the pull is %s', (_label, pulledStatus) => {
    expect(resolvePublicPaymentFormNotice(input({ searchParams: returned, pulledStatus }))).toBe(
      'processing',
    );
  });

  it('shows no notice when the pull does not know the payment', () => {
    expect(
      resolvePublicPaymentFormNotice(
        input({ searchParams: returned, pulledStatus: { kind: 'not_found' } }),
      ),
    ).toBeNull();
  });
});

// Card #297: webhook-stripe marks an abandoned Checkout row 'expired'
// (checkout.session.expired) and payment-checkout resets it to 'initiated' for
// a new session. The pay link stays payable: same as 'initiated'/'pending'.
describe('an expired Checkout row', () => {
  const expiredRow = { amount: 500, stripe_status: 'expired' };

  it.each(['initiated', 'pending', 'expired'])('shows the pay form for a %s row', (status) => {
    expect(
      resolvePublicPaymentView(input({ payment: { amount: 500, stripe_status: status } })),
    ).toBe('form');
  });

  it('shows no failed or processing notice without a processor return', () => {
    expect(resolvePublicPaymentFormNotice(input({ payment: expiredRow }))).toBeNull();
  });

  it('never shows success for an expired row, even after a Stripe success return', () => {
    const returned = { status: 'success' };
    expect(resolvePublicPaymentView(input({ searchParams: returned, payment: expiredRow }))).toBe(
      'form',
    );
  });
});

describe('resolvePublicPaymentView — expired organizer link (card #646, B11)', () => {
  it('shows link_expired for an organizer link closed by Rihlaah', () => {
    const payment = {
      amount: 4295,
      stripe_status: 'expired',
      payment_provider: 'link',
      external_status: 'closed_by_rihlaah',
    };
    expect(resolvePublicPaymentView(input({ payment, outstandingBalance: 4295 }))).toBe(
      'link_expired',
    );
  });

  it('keeps the retry form for an organizer link that merely timed out', () => {
    const payment = { amount: 500, stripe_status: 'expired', payment_provider: 'link' };
    expect(resolvePublicPaymentView(input({ payment }))).toBe('form');
    const withNull = { ...payment, external_status: null };
    expect(resolvePublicPaymentView(input({ payment: withNull }))).toBe('form');
  });

  it('keeps the retry form for an ordinary checkout row in expired', () => {
    const payment = { amount: 500, stripe_status: 'expired', payment_provider: 'stripe' };
    expect(resolvePublicPaymentView(input({ payment }))).toBe('form');
    expect(
      resolvePublicPaymentView(input({ payment: { amount: 500, stripe_status: 'expired' } })),
    ).toBe('form');
  });

  it('keeps an open organizer link payable', () => {
    const payment = { amount: 500, stripe_status: 'pending', payment_provider: 'link' };
    expect(resolvePublicPaymentView(input({ payment }))).toBe('form');
  });

  it('says link_expired for a closed organizer link even when the booking is cancelled (G5)', () => {
    const payment = {
      amount: 500,
      stripe_status: 'expired',
      payment_provider: 'link',
      external_status: 'closed_by_rihlaah',
    };
    const booking = { booking_status: 'cancelled', payment_status: 'unpaid' };
    expect(resolvePublicPaymentView(input({ payment, booking }))).toBe('link_expired');
  });

  it('keeps the cancelled view for other rows of a cancelled booking', () => {
    const payment = { amount: 500, stripe_status: 'expired', payment_provider: 'link' };
    const booking = { booking_status: 'cancelled', payment_status: 'unpaid' };
    expect(resolvePublicPaymentView(input({ payment, booking }))).toBe('cancelled');
  });
});
