import { describe, expect, it, vi } from 'vitest';

// Card #563: rpc_create_booking_with_pilgrims raises TRIP_DEPARTED for a trip
// that has departed; the CSV import shows it as a readable Dutch row error.
const rpcMock = vi.fn();
vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: () => ({ rpc: rpcMock }) }));

const { callCreateBookingRpc } = await import('@/lib/services/booking/creation/booking-rpc-caller');

type RpcParams = Parameters<typeof callCreateBookingRpc>[0];

describe('callCreateBookingRpc (card #563)', () => {
  it('reports the departed-trip guard as a readable Dutch error', async () => {
    rpcMock.mockResolvedValue({
      data: null,
      error: { message: 'TRIP_DEPARTED: trip trip-1 has departed' },
    });

    await expect(callCreateBookingRpc({} as RpcParams)).rejects.toThrow(
      'Reis is al vertrokken; boeken is niet meer mogelijk.',
    );
  });
});
