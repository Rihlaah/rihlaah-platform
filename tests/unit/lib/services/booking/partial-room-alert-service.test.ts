import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  raisePartialRoomAlertsIfNeeded,
  resolvePartialRoomAlertsIfFilled,
} from '@/lib/services/booking/partial-room-alert-service';

const THREE = 3;
const FOUR = 4;

const raiseOrgAlertMock = vi.fn();
vi.mock('@/lib/services/alerts/raise-org-alert', () => ({
  raiseOrgAlert: (_client: unknown, alert: unknown) => raiseOrgAlertMock(alert),
}));

interface TableResult {
  data: unknown;
  error: { message: string } | null;
}

let tables: Record<string, TableResult>;
const updateMock = vi.fn();

function queryBuilder(table: string) {
  const builder: Record<string, unknown> = {};
  const chain = () => builder;
  for (const method of ['select', 'eq', 'like']) {
    builder[method] = chain;
  }
  builder.single = async () => tables[table];
  builder.update = (values: unknown) => {
    updateMock(values);
    return {
      in: async (_column: string, ids: unknown) => {
        updateMock(ids);
        return { error: null };
      },
    };
  };
  builder.then = (resolve: (value: TableResult) => unknown) => resolve(tables[table]);
  return builder;
}

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({ from: (table: string) => queryBuilder(table) }),
}));

function setBooking(roomTypes: Array<string | null>): void {
  tables.bookings = {
    error: null,
    data: {
      id: 'booking-1',
      booking_number: 'BK-9',
      organization_id: 'org-1',
      trip_id: 'trip-1',
      trip: { start_date: '2026-12-11' },
      booking_pilgrims: roomTypes.map((roomType, index) => ({
        type: index === 0 ? 'main' : 'co_traveler',
        first_name: `Persoon${index + 1}`,
        last_name: 'Test',
        preferred_roomtype: roomType,
      })),
    },
  };
}

function setCapacities(rows: Array<[string, number]>): void {
  tables.room_type_counts = {
    error: null,
    data: rows.map(([room_type, places]) => ({ room_type, places })),
  };
}

beforeEach(() => {
  tables = { trip_accommodations: { data: [], error: null } };
  raiseOrgAlertMock.mockReset().mockResolvedValue('created');
  updateMock.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('raisePartialRoomAlertsIfNeeded', () => {
  it('raises the card alert for one person in a 3-person room', async () => {
    setBooking(['3-persoons']);
    setCapacities([['3-persoons', THREE]]);
    await raisePartialRoomAlertsIfNeeded('booking-1');
    expect(raiseOrgAlertMock).toHaveBeenCalledTimes(1);
    const alert = raiseOrgAlertMock.mock.calls[0][0];
    expect(alert).toMatchObject({
      organizationId: 'org-1',
      tripId: 'trip-1',
      bookingId: 'booking-1',
      pilgrimId: null,
      category: 'operational',
      urgency: 'medium',
      title: 'Niet volledig gevulde 3-persoonskamer',
      actionLink: '/dashboard/organisator/boekingen/booking-1',
    });
    expect(alert.message).toContain('1 van de 3 plekken is geboekt (Persoon1 Test)');
    expect(alert.message).toContain('hoofdboeker Persoon1 Test');
    expect(alert.message).toContain('Uiterste datum: 04-12-2026.');
  });

  it('raises two alerts for gaps in two room types', async () => {
    setBooking(['2-persoons', '3-persoons']);
    setCapacities([
      ['2-persoons', 2],
      ['3-persoons', THREE],
    ]);
    await raisePartialRoomAlertsIfNeeded('booking-1');
    expect(raiseOrgAlertMock).toHaveBeenCalledTimes(2);
  });

  it('raises nothing for a full room or a baby without room type', async () => {
    setBooking(['2-persoons', '2-persoons', null]);
    setCapacities([['2-persoons', 2]]);
    await raisePartialRoomAlertsIfNeeded('booking-1');
    expect(raiseOrgAlertMock).not.toHaveBeenCalled();
  });

  it('warns and raises nothing for an unknown room type', async () => {
    setBooking(['3-persoons']);
    setCapacities([]);
    await raisePartialRoomAlertsIfNeeded('booking-1');
    expect(raiseOrgAlertMock).not.toHaveBeenCalled();
    expect(console.warn).toHaveBeenCalledOnce();
  });

  it('raises one alert when accommodations differ in capacity', async () => {
    setBooking(['3-persoons', '3-persoons', '3-persoons']);
    setCapacities([
      ['3-persoons', THREE],
      ['3-persoons', FOUR],
    ]);
    await raisePartialRoomAlertsIfNeeded('booking-1');
    expect(raiseOrgAlertMock).toHaveBeenCalledTimes(1);
  });

  it('sends the same title on retry so the open-alert index dedups it', async () => {
    setBooking(['3-persoons']);
    setCapacities([['3-persoons', THREE]]);
    raiseOrgAlertMock.mockResolvedValueOnce('created').mockResolvedValueOnce('skipped');
    await raisePartialRoomAlertsIfNeeded('booking-1');
    await raisePartialRoomAlertsIfNeeded('booking-1');
    const titles = raiseOrgAlertMock.mock.calls.map(([alert]) => alert.title);
    expect(new Set(titles).size).toBe(1);
  });

  it('never throws when a query fails', async () => {
    setBooking(['3-persoons']);
    tables.room_type_counts = { data: null, error: { message: 'boom' } };
    await expect(raisePartialRoomAlertsIfNeeded('booking-1')).resolves.toBeUndefined();
    expect(raiseOrgAlertMock).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalled();
  });

  it('never throws when raising the alert throws', async () => {
    setBooking(['3-persoons']);
    setCapacities([['3-persoons', THREE]]);
    raiseOrgAlertMock.mockRejectedValue(new Error('rpc down'));
    await expect(raisePartialRoomAlertsIfNeeded('booking-1')).resolves.toBeUndefined();
  });
});

describe('resolvePartialRoomAlertsIfFilled', () => {
  const openAlert = { id: 'alert-1', title: 'Niet volledig gevulde 3-persoonskamer' };

  it('resolves the alert once the gap is gone and never raises (scenario 21)', async () => {
    tables.org_alerts = { error: null, data: [openAlert] };
    setBooking(['1-persoons']);
    setCapacities([
      ['1-persoons', 1],
      ['3-persoons', THREE],
    ]);
    await resolvePartialRoomAlertsIfFilled('booking-1');
    expect(updateMock).toHaveBeenCalledWith(
      expect.objectContaining({ is_resolved: true, resolved_by: null }),
    );
    expect(updateMock).toHaveBeenCalledWith(['alert-1']);
    expect(raiseOrgAlertMock).not.toHaveBeenCalled();
  });

  it('leaves the alert open while the gap remains', async () => {
    tables.org_alerts = { error: null, data: [openAlert] };
    setBooking(['3-persoons', '3-persoons', '3-persoons', '3-persoons', '3-persoons']);
    setCapacities([['3-persoons', THREE]]);
    await resolvePartialRoomAlertsIfFilled('booking-1');
    expect(updateMock).not.toHaveBeenCalled();
  });

  it('does nothing without open alerts', async () => {
    tables.org_alerts = { error: null, data: [] };
    await resolvePartialRoomAlertsIfFilled('booking-1');
    expect(updateMock).not.toHaveBeenCalled();
  });
});
