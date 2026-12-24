import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fetchBookingsWithUnassignedHotelUpgrades } from '@/lib/repositories/hotel-upgrade-report-repository';

const rpc = vi.fn();
vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: () => ({ rpc }) }));

beforeEach(() => rpc.mockReset());

describe('bookings with unassigned hotel upgrades', () => {
  it('reads the report of the trip', async () => {
    rpc.mockResolvedValue({
      data: [
        { booking_id: 'b1', booking_number: 'BK-1', accommodation_id: 'h2', unassigned_count: 2 },
      ],
      error: null,
    });

    expect(await fetchBookingsWithUnassignedHotelUpgrades('trip')).toEqual([
      { bookingId: 'b1', bookingNumber: 'BK-1', accommodationId: 'h2', unassignedCount: 2 },
    ]);
    expect(rpc).toHaveBeenCalledWith('trip_unassigned_hotel_upgrades', { p_trip_id: 'trip' });
  });

  it('is empty on a database without the report', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'no function' } });

    expect(await fetchBookingsWithUnassignedHotelUpgrades('trip')).toEqual([]);
  });

  it('fails on another error', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: '42501', message: 'forbidden' } });

    await expect(fetchBookingsWithUnassignedHotelUpgrades('trip')).rejects.toThrow('forbidden');
  });
});
