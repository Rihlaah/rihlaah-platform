/* eslint-disable no-magic-numbers -- test-plan amounts and ids are the fixtures */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { booking, changes, IDS, person, room, tripOffer } from './amendment-fixtures';

const loadAmendmentInput = vi.fn();
const fetchBookingBalance = vi.fn();
const applyDiscountCodeRpc = vi.fn();

vi.mock('@/lib/services/booking/amendment/amendment-input-loader', () => ({
  loadAmendmentInput: (...args: unknown[]) => loadAmendmentInput(...args),
}));
vi.mock('@/lib/services/booking/booking-balance-service', () => ({
  fetchBookingBalance: (...args: unknown[]) => fetchBookingBalance(...args),
}));
vi.mock('@/lib/services/discount/apply-discount-code-rpc', () => ({
  applyDiscountCodeRpc: (...args: unknown[]) => applyDiscountCodeRpc(...args),
}));

const fatima = person(10, ['Fatima Zahra', 'Amrani'], {
  type: 'main',
  email: 'rihlaah+wb01@gmail.com',
  preferred_roomtype: '1-persoonskamer',
});
const bookingB = booking({
  totalAmount: 2000,
  roomSelection: [room(IDS.t1.one, '1-persoonskamer', 1, 2000)],
  persons: [fatima],
});
const target = { bookingId: IDS.booking, organizationId: IDS.org };

describe('previewAmendment', () => {
  beforeEach(() => {
    loadAmendmentInput.mockReset();
    fetchBookingBalance.mockReset();
    applyDiscountCodeRpc.mockReset();
  });

  it('B3: asks fn_apply_discount_code with gross and pax, then combines booking_balance', async () => {
    const { previewAmendment } = await import('@/lib/services/booking/amendment/amendment-preview');
    const input = changes({ discount: { action: 'apply', code: 'KORTING10' } });
    loadAmendmentInput.mockResolvedValue({ booking: bookingB, changes: input });
    applyDiscountCodeRpc.mockResolvedValue({
      status: 'applied',
      discount: { codeId: IDS.trip2, code: 'KORTING10', amount: 200 },
    });
    fetchBookingBalance.mockResolvedValue({
      total_amount: 2000,
      received: 2000,
      refunded: 0,
      refund_pending: 0,
      net_paid: 2000,
      balance: 0,
    });
    const preview = await previewAmendment({ ...target, request: input.request });
    expect(applyDiscountCodeRpc).toHaveBeenCalledWith({
      organizationId: IDS.org,
      tripId: IDS.trip1,
      code: 'KORTING10',
      subtotalAmount: 2000,
      paxCount: 1,
    });
    expect(preview).toMatchObject({ new_total: 1800, credit_after: 200, errors: [] });
  });

  it('validates a code against the new trip on a trip change', async () => {
    const { priceAmendmentForBooking } =
      await import('@/lib/services/booking/amendment/amendment-preview');
    const input = changes(
      {
        trip_change: { to_trip_id: IDS.trip2 },
        discount: { action: 'apply', code: 'VERLOPEN' },
      },
      { targetTrip: tripOffer('T2') },
    );
    loadAmendmentInput.mockResolvedValue({ booking: bookingB, changes: input });
    applyDiscountCodeRpc.mockResolvedValue({ status: 'refused', refusal: 'DISCOUNT_EXPIRED' });
    const pricing = await priceAmendmentForBooking({ ...target, request: input.request });
    expect(applyDiscountCodeRpc.mock.calls[0][0].tripId).toBe(IDS.trip2);
    expect(pricing.errors).toContainEqual({ code: 'DISCOUNT_EXPIRED' });
  });

  it('fails when booking_balance cannot be read', async () => {
    const { previewAmendment } = await import('@/lib/services/booking/amendment/amendment-preview');
    const { AmendmentDataError } =
      await import('@/lib/services/booking/amendment/amendment-errors');
    const input = changes({
      room_changes: [{ booking_pilgrim_id: fatima.id, room_type_count_id: IDS.t1.two }],
    });
    loadAmendmentInput.mockResolvedValue({ booking: bookingB, changes: input });
    fetchBookingBalance.mockResolvedValue(null);
    await expect(previewAmendment({ ...target, request: input.request })).rejects.toBeInstanceOf(
      AmendmentDataError,
    );
  });
});
