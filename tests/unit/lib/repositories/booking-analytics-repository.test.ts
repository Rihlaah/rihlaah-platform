import { describe, expect, it, vi } from 'vitest';

import {
  fetchAnalyticsBookings,
  fetchAnalyticsRoomTypes,
  fetchAnalyticsTrips,
} from '@/lib/repositories/booking-analytics-repository';

import type { SupabaseClient } from '@supabase/supabase-js';

// Card #186: the analytics page reads trips, bookings and room types through
// the get_booking_analytics_* RPCs, so a marketer needs no table access.

function clientReturning(result: { data: unknown; error: unknown }) {
  const rpc = vi.fn(async () => result);
  return { client: { rpc } as unknown as SupabaseClient, rpc };
}

describe('fetchAnalyticsTrips', () => {
  it('calls get_booking_analytics_trips for the organization', async () => {
    const trips = [{ id: 't1', trip_name: 'Umrah', start_date: '2027-01-01' }];
    const { client, rpc } = clientReturning({ data: trips, error: null });

    await expect(fetchAnalyticsTrips(client, 'org-1')).resolves.toEqual(trips);
    expect(rpc).toHaveBeenCalledWith('get_booking_analytics_trips', {
      p_organization_id: 'org-1',
    });
  });

  it('answers null when the RPC fails', async () => {
    const { client } = clientReturning({ data: null, error: { code: '42501' } });

    await expect(fetchAnalyticsTrips(client, 'org-1')).resolves.toBeNull();
  });
});

describe('fetchAnalyticsBookings', () => {
  it('calls get_booking_analytics_bookings with the trip ids', async () => {
    const bookings = [{ id: 'b1', trip_id: 't1', booking_status: 'confirmed' }];
    const { client, rpc } = clientReturning({ data: bookings, error: null });

    await expect(fetchAnalyticsBookings(client, 'org-1', ['t1'])).resolves.toEqual(bookings);
    expect(rpc).toHaveBeenCalledWith('get_booking_analytics_bookings', {
      p_organization_id: 'org-1',
      p_trip_ids: ['t1'],
    });
  });

  it('answers an empty list when the RPC fails', async () => {
    const { client } = clientReturning({ data: null, error: { code: '500' } });

    await expect(fetchAnalyticsBookings(client, 'org-1', ['t1'])).resolves.toEqual([]);
  });
});

describe('fetchAnalyticsRoomTypes', () => {
  it('calls get_booking_analytics_room_types with the trip ids', async () => {
    const roomTypes = [{ id: 'r1', room_type: '2-persoons' }];
    const { client, rpc } = clientReturning({ data: roomTypes, error: null });

    await expect(fetchAnalyticsRoomTypes(client, 'org-1', ['t1'])).resolves.toEqual(roomTypes);
    expect(rpc).toHaveBeenCalledWith('get_booking_analytics_room_types', {
      p_organization_id: 'org-1',
      p_trip_ids: ['t1'],
    });
  });

  it('skips the call without trips', async () => {
    const { client, rpc } = clientReturning({ data: [], error: null });

    await expect(fetchAnalyticsRoomTypes(client, 'org-1', [])).resolves.toEqual([]);
    expect(rpc).not.toHaveBeenCalled();
  });
});
