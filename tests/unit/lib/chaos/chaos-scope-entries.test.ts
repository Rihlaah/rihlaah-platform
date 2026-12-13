import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { currentChaosScope } from '@/lib/chaos/chaos-scope';

import { enableChaosEnv } from './chaos-test-helpers';

const ORG_ID = '33333333-3333-4333-8333-333333333333';

const seenScopes = vi.hoisted(() => [] as unknown[]);
const bookingRow = vi.hoisted(() => ({
  id: 'b1',
  organization_id: '33333333-3333-4333-8333-333333333333',
  booking_status: 'cancelled',
  payment_status: 'unpaid',
  trip_id: 't1',
}));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: () => ({
      select: () => ({ eq: () => ({ single: async () => ({ data: bookingRow, error: null }) }) }),
    }),
  }),
}));
vi.mock('@/lib/services/booking/booking-create-service', () => ({
  createBooking: vi.fn(async () => {
    seenScopes.push(currentChaosScope());
    throw new Error('stop');
  }),
}));

const createBody = {
  organization_id: ORG_ID,
  trip_id: '22222222-2222-4222-8222-222222222222',
  payment_method: 'full',
  payment_provider: 'ideal',
  pilgrims_count: 1,
  main_booker: {
    first_name: 'Fatima',
    last_name: 'Al-Zahra',
    emailadres: 'fatima@example.com',
    phone: '0612345678',
    address: 'Teststraat 1',
    postal_code: '1234 AB',
    city: 'Amsterdam',
    land: 'Nederland',
    date_of_birth: '1990-01-01',
    aanhef: 'mevrouw',
  },
  room_selection: [
    {
      room_type_count_id: '44444444-4444-4444-8444-444444444444',
      room_type_label: 'Tweepersoonskamer',
      quantity: 1,
      occupancy: 1,
    },
  ],
  extras_selection: [],
  calculated_amounts: { subtotal: 2500, discount: 0, total: 2500 },
};

async function postCreate(): Promise<void> {
  vi.stubEnv('LOADTEST_BYPASS_KEY', 'bypass-key-for-tests');
  const { NextRequest } = await import('next/server');
  const { POST } = await import('@/app/api/booking/create/route');
  await POST(
    new NextRequest('https://preview.test/api/booking/create', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-loadtest-key': 'bypass-key-for-tests' },
      body: JSON.stringify(createBody),
    }),
  );
}

beforeEach(() => {
  seenScopes.length = 0;
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('processCheckout scope entry', () => {
  it('runs the checkout inside the booking organisation scope when enabled', async () => {
    enableChaosEnv();
    const guard = await import('@/lib/services/booking/creation/bookability-guard');
    const spy = vi.spyOn(guard, 'assertTripNotDeparted');
    spy.mockImplementation(async () => {
      seenScopes.push(currentChaosScope());
    });
    bookingRow.booking_status = 'pending';
    const { processCheckout } = await import('@/lib/services/booking/booking-checkout-service');

    await processCheckout({ bookingId: 'b1' } as never).catch(() => undefined);

    expect(seenScopes[0]).toEqual({ organizationId: ORG_ID });
  });

  it('sets no scope when disabled', async () => {
    vi.stubEnv('CHAOS_FAULTS_ENABLED', 'false');
    const guard = await import('@/lib/services/booking/creation/bookability-guard');
    vi.spyOn(guard, 'assertTripNotDeparted').mockImplementation(async () => {
      seenScopes.push(currentChaosScope());
    });
    bookingRow.booking_status = 'pending';
    const { processCheckout } = await import('@/lib/services/booking/booking-checkout-service');

    await processCheckout({ bookingId: 'b1' } as never).catch(() => undefined);

    expect(seenScopes[0]).toBeUndefined();
  });
});

describe('POST /api/booking/create scope entry', () => {
  it('runs createBooking inside the organisation scope when enabled', async () => {
    enableChaosEnv();
    await postCreate();
    expect(seenScopes[0]).toEqual({ organizationId: ORG_ID });
  });

  it('sets no scope when disabled', async () => {
    vi.stubEnv('CHAOS_FAULTS_ENABLED', 'false');
    await postCreate();
    expect(seenScopes[0]).toBeUndefined();
  });
});
