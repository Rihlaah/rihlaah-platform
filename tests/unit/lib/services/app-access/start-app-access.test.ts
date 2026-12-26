import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Card #826: the shared start of app access. The statuses are read before the run, because the run
// sends the mails that the caller reports on.

const mocks = vi.hoisted(() => ({
  fetchAppStatuses: vi.fn(),
  lacksAccountPages: vi.fn(),
  sendAlert: vi.fn(),
  fetch: vi.fn(),
}));

vi.mock('@/lib/repositories/app-access-repository', () => ({
  fetchAppStatuses: mocks.fetchAppStatuses,
}));
vi.mock('@/lib/services/auth/account-activation-service', () => ({
  lacksAccountPages: mocks.lacksAccountPages,
}));
vi.mock('@/lib/monitoring/alert', () => ({ sendAlert: mocks.sendAlert }));

const { startAppAccess, startAppAccessOfPilgrim, startAppAccessSafely } =
  await import('@/lib/services/app-access/start-app-access');

const statusOf = (pilgrimId: string, reason: string | null, tripId = 'trip-1') => ({
  tripId,
  pilgrimId,
  userId: `user-of-${pilgrimId}`,
  reason,
});

function sentBody() {
  return JSON.parse(mocks.fetch.mock.calls[0][1].body);
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal('fetch', mocks.fetch);
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://db.example.test');
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-key');
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  mocks.fetch.mockResolvedValue(new Response(null, { status: 202 }));
  mocks.lacksAccountPages.mockResolvedValue(false);
  mocks.fetchAppStatuses.mockResolvedValue([
    statusOf('p-1', 'mail_pending'),
    statusOf('p-2', null),
  ]);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const BOOKING = { organizationId: 'org-1', scope: { bookingId: 'booking-1' } };

describe('startAppAccess', () => {
  it('reads the statuses and then starts the run of the scope', async () => {
    const { statuses } = await startAppAccess(BOOKING);

    expect(statuses.map(({ pilgrimId }) => pilgrimId)).toEqual(['p-1', 'p-2']);
    expect(mocks.fetchAppStatuses).toHaveBeenCalledWith('org-1', { bookingId: 'booking-1' });
    expect(String(mocks.fetch.mock.calls[0][0])).toContain('/functions/v1/update-pilgrim-status');
    expect(sentBody()).toEqual({ booking_id: 'booking-1' });
    expect(mocks.fetchAppStatuses.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.fetch.mock.invocationCallOrder[0],
    );
  });

  it('reports only on the pilgrims asked for', async () => {
    const { statuses } = await startAppAccess({ ...BOOKING, pilgrimIds: ['p-2'] });

    expect(statuses.map(({ pilgrimId }) => pilgrimId)).toEqual(['p-2']);
  });

  it('names the pilgrims whose mail cannot go out, and asks it only for waiting mails', async () => {
    mocks.lacksAccountPages.mockResolvedValue(true);

    const { withoutAccountPages } = await startAppAccess(BOOKING);

    expect([...withoutAccountPages]).toEqual(['p-1']);
    expect(mocks.lacksAccountPages.mock.calls).toEqual([['user-of-p-1']]);
  });

  it('starts the run even when the statuses cannot be read', async () => {
    mocks.fetchAppStatuses.mockRejectedValue(new Error('down'));

    await expect(startAppAccess(BOOKING)).rejects.toThrow('down');
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
  });

  it('throws when the run is refused', async () => {
    mocks.fetch.mockResolvedValue(new Response(null, { status: 500 }));

    await expect(startAppAccess(BOOKING)).rejects.toThrow('HTTP 500');
  });
});

it('startAppAccessSafely answers null and raises an alert on a failure', async () => {
  mocks.fetch.mockRejectedValue(new Error('offline'));

  await expect(startAppAccessSafely(BOOKING)).resolves.toBeNull();
  expect(mocks.sendAlert).toHaveBeenCalledWith(
    expect.objectContaining({ eventKey: 'app-access.run-failed' }),
  );
});

describe('startAppAccessOfPilgrim', () => {
  it('runs one trip that waits for the mail', async () => {
    mocks.fetchAppStatuses.mockResolvedValue([
      statusOf('p-1', 'ended', 'trip-old'),
      statusOf('p-1', 'mail_pending', 'trip-2'),
      statusOf('p-1', 'mail_pending', 'trip-3'),
    ]);

    await startAppAccessOfPilgrim('org-1', 'p-1');

    expect(mocks.fetch).toHaveBeenCalledTimes(1);
    expect(sentBody()).toEqual({ trip_id: 'trip-2' });
  });

  it('starts nothing for a pilgrim without access', async () => {
    mocks.fetchAppStatuses.mockResolvedValue([statusOf('p-1', 'deposit_open')]);

    await startAppAccessOfPilgrim('org-1', 'p-1');

    expect(mocks.fetch).not.toHaveBeenCalled();
  });
});
