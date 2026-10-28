import { describe, expect, it, vi } from 'vitest';

import { fetchBookedPersonTypeLabels } from '@/lib/repositories/booked-person-type-repository';

/**
 * Card #246: the kamerindeling names a room's bedless occupants from the
 * person type they booked, which lives on booking_pilgrims.
 */

interface StubRow {
  pilgrim_id: string | null;
  person_type_label: string | null;
}

function stubSupabase(result: { data: StubRow[] | null; error: { message: string } | null }) {
  const eq = vi.fn().mockReturnValue({ order: async () => result });
  const select = vi.fn().mockReturnValue({ eq });
  const from = vi.fn().mockReturnValue({ select });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- minimal stub for the single query the repository runs
  return { supabase: { from } as any, from, select, eq };
}

describe('fetchBookedPersonTypeLabels', () => {
  it('maps every booked pilgrim to their person-type label', async () => {
    const { supabase } = stubSupabase({
      data: [
        { pilgrim_id: 'p1', person_type_label: 'Volwassenen' },
        { pilgrim_id: 'p2', person_type_label: "Baby's" },
      ],
      error: null,
    });

    const labels = await fetchBookedPersonTypeLabels(supabase, 'trip-1');

    expect(labels.get('p1')).toBe('Volwassenen');
    expect(labels.get('p2')).toBe("Baby's");
  });

  it('scopes the join to the requested trip', async () => {
    const { supabase, from, eq } = stubSupabase({ data: [], error: null });

    await fetchBookedPersonTypeLabels(supabase, 'trip-1');

    expect(from).toHaveBeenCalledWith('booking_pilgrims');
    expect(eq).toHaveBeenCalledWith('bookings.trip_id', 'trip-1');
  });

  it('skips rows that are not linked to a pilgrim yet', async () => {
    const { supabase } = stubSupabase({
      data: [{ pilgrim_id: null, person_type_label: "Baby's" }],
      error: null,
    });

    expect((await fetchBookedPersonTypeLabels(supabase, 'trip-1')).size).toBe(0);
  });

  it('keeps the most recent label when a pilgrim was rebooked', async () => {
    const { supabase } = stubSupabase({
      data: [
        { pilgrim_id: 'p1', person_type_label: "Baby's" },
        { pilgrim_id: 'p1', person_type_label: 'Kinderen zonder bed' },
      ],
      error: null,
    });

    expect((await fetchBookedPersonTypeLabels(supabase, 'trip-1')).get('p1')).toBe(
      'Kinderen zonder bed',
    );
  });

  it('degrades to an empty map when the query errors', async () => {
    const { supabase } = stubSupabase({ data: null, error: { message: 'permission denied' } });
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

    expect((await fetchBookedPersonTypeLabels(supabase, 'trip-1')).size).toBe(0);

    consoleError.mockRestore();
  });
});
