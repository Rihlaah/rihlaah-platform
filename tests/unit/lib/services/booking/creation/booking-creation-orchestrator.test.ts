import { beforeEach, describe, expect, it, vi } from 'vitest';

// Card #563 (PLAT-034): the organizer CSV import books through this
// orchestrator; a group for a trip that has departed (start date today or
// earlier, Amsterdam) is refused before anything is written.

const { fetchTripMock, rpcCallerMock } = vi.hoisted(() => ({
  fetchTripMock: vi.fn(),
  rpcCallerMock: vi.fn(),
}));

vi.mock('@/lib/services/booking/creation/trip-validator', () => ({
  fetchTripForBooking: fetchTripMock,
}));
vi.mock('@/lib/services/booking/creation/booking-rpc-caller', () => ({
  callCreateBookingRpc: rpcCallerMock,
}));
vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: () => ({}) }));

const { createBooking } =
  await import('@/lib/services/booking/creation/booking-creation-orchestrator');

function input() {
  return {
    tripId: 'trip-1',
    organizationId: 'org-1',
    mainBooker: { first_name: 'A', last_name: 'B', email: 'a@b.test', gender: 'male' },
    travelers: null,
    roomSelection: [],
    extrasSelection: null,
    calculatedAmounts: {},
    paymentMethod: 'full',
    paymentProvider: null,
    pilgrimsCount: 1,
    discountCodeId: null,
    discountAmount: 0,
  };
}

beforeEach(() => {
  fetchTripMock.mockReset();
  rpcCallerMock.mockReset();
});

describe('createBooking departed trip guard (card #563)', () => {
  it('refuses a trip that has departed with a clear Dutch message', async () => {
    fetchTripMock.mockResolvedValue({ trip_code: 'T1', start_date: '2020-01-01' });

    await expect(createBooking(input())).rejects.toThrow(
      'Reis is al vertrokken (startdatum 2020-01-01); boeken is niet meer mogelijk.',
    );
    expect(rpcCallerMock).not.toHaveBeenCalled();
  });
});

describe('createBooking Hajj trip guard (card #766)', () => {
  it('refuses a Hajj trip before anything is written', async () => {
    fetchTripMock.mockResolvedValue({ trip_code: 'T1', start_date: '2099-01-01', type: 'hajj' });

    await expect(createBooking(input())).rejects.toThrow(
      'Een Hadj-reis kan niet online of via een import worden geboekt.',
    );
    expect(rpcCallerMock).not.toHaveBeenCalled();
  });
});
