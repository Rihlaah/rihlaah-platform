import { beforeEach, describe, expect, it, vi } from 'vitest';

// Card #506: an archived trip (status 'archived' OR end date passed in
// Amsterdam) is read-only, and pages see it as archived.

const TRIP_ID = 'trip-1';
const PAST_END_DATE = '2000-01-01';

let storedTrip: Record<string, unknown> = {
  id: TRIP_ID,
  status: 'planned',
  end_date: '2099-12-31',
};
const tripUpdateMock = vi.fn();
const insertMock = vi.fn();
let updateError: { message: string } | null = null;

function makeChain(onSingle: () => unknown, error: () => unknown = () => null) {
  const chain = {
    eq: () => chain,
    select: () => chain,
    single: () => Promise.resolve({ data: onSingle(), error: error() }),
  };
  return chain;
}

vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => makeChain(() => storedTrip),
      update: (payload: unknown) => {
        tripUpdateMock(payload);
        return makeChain(
          () => ({ ...storedTrip, ...(payload as object) }),
          () => updateError,
        );
      },
      insert: (payload: unknown) => {
        insertMock(payload);
        return makeChain(() => payload);
      },
    }),
  },
}));

const { tripService } = await import('@/lib/repositories/trip-repository');

beforeEach(() => {
  tripUpdateMock.mockReset();
  insertMock.mockReset();
  updateError = null;
  storedTrip = { id: TRIP_ID, status: 'planned', end_date: '2099-12-31' };
});

describe('tripService archived rule', () => {
  it('reports a trip past its end date as archived', async () => {
    storedTrip = { ...storedTrip, end_date: PAST_END_DATE };

    expect(await tripService.isArchived(TRIP_ID)).toBe(true);
    expect((await tripService.getById(TRIP_ID)).status).toBe('archived');
  });

  it('refuses a date change on an archived trip with the Dutch message', async () => {
    storedTrip = { ...storedTrip, end_date: PAST_END_DATE };

    await expect(tripService.update(TRIP_ID, { end_date: '2099-01-01' })).rejects.toThrow(
      'Deze reis is gearchiveerd en kan niet meer worden gewijzigd.',
    );
    await expect(
      tripService.update(TRIP_ID, { trip_name: 'Umrah', start_date: '2000-01-01' }),
    ).rejects.toThrow('gearchiveerd');
    expect(tripUpdateMock).not.toHaveBeenCalled();
  });

  // Card #562: an archived trip may still be renamed, nothing else.
  it('renames an archived trip', async () => {
    storedTrip = { ...storedTrip, status: 'archived' };

    await tripService.update(TRIP_ID, { trip_name: 'Umrah 2000' });

    expect(tripUpdateMock).toHaveBeenCalledWith(
      expect.objectContaining({ trip_name: 'Umrah 2000' }),
    );
  });

  // Card #562: flights of an archived trip stay locked.
  it('refuses a flight update on an archived trip', async () => {
    storedTrip = { ...storedTrip, trip_id: TRIP_ID, end_date: PAST_END_DATE };

    await expect(tripService.updateFlight('flight-1', { flight_number: 'KL1' })).rejects.toThrow(
      'gearchiveerd',
    );
    expect(tripUpdateMock).not.toHaveBeenCalled();
  });

  it('updates a running trip', async () => {
    await tripService.update(TRIP_ID, { trip_name: 'Umrah' });

    expect(tripUpdateMock).toHaveBeenCalled();
  });

  // Card #766: the type is fixed at creation, so an update never carries it.
  it('never sends the trip type in an update', async () => {
    await tripService.update(TRIP_ID, { trip_name: 'Umrah', type: 'hajj' });

    expect(tripUpdateMock).toHaveBeenCalledTimes(1);
    expect(tripUpdateMock.mock.calls[0]?.[0]).not.toHaveProperty('type');
  });

  // Card #562 round 2: no flights are added to an archived trip.
  it('refuses a new flight on an archived trip', async () => {
    storedTrip = { ...storedTrip, end_date: PAST_END_DATE };

    await expect(
      tripService.createFlight(TRIP_ID, { flight_type: 'heen' } as never),
    ).rejects.toThrow('gearchiveerd');
    expect(insertMock).not.toHaveBeenCalled();
  });

  it('adds a flight to a running trip', async () => {
    await tripService.createFlight(TRIP_ID, { flight_type: 'heen' } as never);

    expect(insertMock).toHaveBeenCalledWith(expect.objectContaining({ trip_id: TRIP_ID }));
  });

  // The DB guard (backend trips_guard_archived_dates) answers with its own code.
  it('maps the DB archived-dates refusal to the archived message', async () => {
    updateError = { message: 'TRIP_ARCHIVED_DATES_LOCKED' };

    await expect(tripService.update(TRIP_ID, { end_date: '2099-01-01' })).rejects.toThrow(
      'Deze reis is gearchiveerd en kan niet meer worden gewijzigd.',
    );
  });

  it('refuses creating a trip whose end date has passed', async () => {
    await expect(
      tripService.create('org-1', {
        trip_name: 'Oud',
        start_date: '2000-01-01',
        end_date: PAST_END_DATE,
      } as never),
    ).rejects.toThrow('De einddatum ligt in het verleden.');
    expect(insertMock).not.toHaveBeenCalled();
  });
});
