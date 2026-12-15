import { render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import RefundList from '@/components/organizer/booking-refund/RefundList';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { RefundPaymentRow } from '@/lib/booking-refund/refund-types';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

// Card #681: the moment of a refund is shown in the viewer's zone with a GMT badge.

const ORIGINAL_TZ = process.env.TZ;
// 23:30 on 4 December in Amsterdam.
const REFUND_MOMENT = '2026-12-04T22:30:00Z';
const REFUND: RefundPaymentRow = {
  id: 'refund-1',
  payment_type: 'refund',
  amount: -150,
  payment_provider: 'stripe',
  stripe_status: 'succeeded',
  created_at: REFUND_MOMENT,
};

afterEach(() => {
  if (ORIGINAL_TZ === undefined) {
    delete process.env.TZ;
    return;
  }
  process.env.TZ = ORIGINAL_TZ;
});

describe('RefundList moment', () => {
  it.each([
    ['Europe/Amsterdam', '04-12-2026 23:30', 'GMT+1'],
    ['Asia/Riyadh', '05-12-2026 01:30', 'GMT+3'],
    ['America/Los_Angeles', '04-12-2026 14:30', 'GMT-8'],
  ])('shows the refund in %s as %s with its badge', (zone, text, badge) => {
    process.env.TZ = zone;
    render(<RefundList payments={[REFUND]} />, { wrapper });

    const row = screen.getByTestId('refund-row-refund-1');

    expect(within(row).getByText(text)).toBeInTheDocument();
    expect(within(row).getByLabelText(`tijdzone ${badge}`)).toBeInTheDocument();
  });
});
