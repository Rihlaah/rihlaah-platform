import { beforeEach, describe, expect, it, vi } from 'vitest';

// Card #753: "Bespaard" is the discount stored on the bookings, never uses times the current value.

const ORG_ID = 'org-1';
const PER_PERSON = 50;
const TWO_PERSONS = 100;
const CHANGED_VALUE = 75;
const mocks = vi.hoisted(() => ({ select: vi.fn(), order: vi.fn() }));

vi.mock('@/lib/services/discount/organizer-auth', () => ({
  getAuthenticatedOrganizer: async () => ({ id: 'user-1' }),
  canAccessOrganization: () => true,
}));
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: () => ({
      select: (columns: string) => {
        mocks.select(columns);
        return { eq: () => ({ order: mocks.order }) };
      },
    }),
  }),
}));

const { getDiscountCodes } = await import('@/lib/services/discount/discount-code-fetcher');

function booking(discount: number | null, status = 'confirmed', payment = 'paid') {
  return { discount_amount: discount, booking_status: status, payment_status: payment };
}

async function savedWith(bookings: unknown[], code: Record<string, unknown> = {}) {
  mocks.order.mockResolvedValue({
    data: [{ id: 'c1', discount_type: 'fixed', discount_code_trips: [], bookings, ...code }],
    error: null,
  });
  const result = await getDiscountCodes(ORG_ID);
  expect(result.success).toBe(true);
  return result.data?.[0].total_discount_amount;
}

beforeEach(() => vi.clearAllMocks());

describe('total saved with a discount code', () => {
  it('counts what a booking for two persons really saved, also after the value changed', async () => {
    const changedCode = { discount_scope: 'per_pax', value: CHANGED_VALUE, used_count: 1 };
    expect(await savedWith([booking(TWO_PERSONS)], changedCode)).toBe(TWO_PERSONS);
  });

  it('adds up the bookings and skips one without a stored discount', async () => {
    expect(await savedWith([booking(TWO_PERSONS), booking(PER_PERSON), booking(null)])).toBe(
      TWO_PERSONS + PER_PERSON,
    );
  });

  it('leaves out bookings that are pending, cancelled or fully refunded', async () => {
    const bookings = [
      booking(TWO_PERSONS),
      booking(PER_PERSON, 'pending', 'awaiting_payment'),
      booking(PER_PERSON, 'cancelled'),
      booking(PER_PERSON, 'confirmed', 'refunded'),
    ];
    expect(await savedWith(bookings)).toBe(TWO_PERSONS);
    expect(mocks.select.mock.calls[0][0]).toContain('payment_status');
  });

  it('is zero for a code nobody used', async () => {
    expect(await savedWith([])).toBe(0);
  });
});
