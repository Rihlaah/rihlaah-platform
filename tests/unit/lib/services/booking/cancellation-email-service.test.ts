import { describe, expect, it, vi } from 'vitest';

import {
  normalizeRefundDetails,
  sendBookingCancellationEmail,
} from '@/lib/services/booking/cancellation-email-service';

import type { RefundDetails } from '@/emails/BookingCancellationEmail';

vi.mock('@/lib/actions/branding', () => ({ getOrganizationBranding: vi.fn() }));
vi.mock('@/lib/email', () => ({ sendBrandedBookingCancellationEmail: vi.fn() }));
vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: vi.fn() }));

const baseDetails = { total: 100, stripe: 100, cash: 0 };

describe('normalizeRefundDetails', () => {
  it('forwards a boolean pending flag', () => {
    expect(normalizeRefundDetails({ ...baseDetails, pending: true })).toEqual({
      ...baseDetails,
      pending: true,
    });
  });

  it('defaults a missing pending flag to false', () => {
    expect(normalizeRefundDetails(baseDetails)).toEqual({ ...baseDetails, pending: false });
  });

  it('rejects a non-boolean pending flag', () => {
    const tampered = { ...baseDetails, pending: 'yes' } as unknown as RefundDetails;
    expect(normalizeRefundDetails(tampered)).toBeNull();
  });
});

describe('sendBookingCancellationEmail', () => {
  it('refuses to send when the pending flag is not a boolean', async () => {
    const tampered = { ...baseDetails, pending: 1 } as unknown as RefundDetails;

    const result = await sendBookingCancellationEmail({
      bookingId: 'booking-1',
      refundDetails: tampered,
    });

    expect(result).toEqual({ success: false, message: 'Ongeldige terugbetalingsgegevens' });
  });
});
