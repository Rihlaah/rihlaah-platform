import { beforeEach, expect, it, vi } from 'vitest';

// Card #826: what the organiser reads about each converted traveller after the one access run.

const startSafely = vi.hoisted(() => vi.fn());

vi.mock('server-only', () => ({}));
vi.mock('@/lib/services/app-access/start-app-access', () => ({
  getsStartMail: ({ reason }: { reason: string | null }) => reason === 'mail_pending',
  startAppAccessSafely: startSafely,
}));

const { startHajjAppAccess } = await import('@/lib/services/hajj-conversion/app-access');

const TRIP = { organizationId: 'org-1', tripId: 'trip-1' };
const OWN = { pilgrimId: 'p-1', account: 'own' as const };

function startedWith(status: string, reason: string | null, withoutPages: string[] = []) {
  return {
    statuses: [{ pilgrimId: 'p-1', status, reason }],
    withoutAccountPages: new Set(withoutPages),
  };
}

beforeEach(() => {
  vi.resetAllMocks();
});

it.each([
  ['invited', startedWith('no_access', 'mail_pending')],
  ['no_account_pages', startedWith('no_access', 'mail_pending', ['p-1'])],
  ['ready', startedWith('activated', null)],
  ['later', startedWith('no_access', 'too_early')],
  ['later', { statuses: [], withoutAccountPages: new Set() }],
  ['later', null],
])('answers "%s" for an account of their own', async (account, started) => {
  startSafely.mockResolvedValue(started);

  await expect(startHajjAppAccess([OWN], TRIP)).resolves.toEqual([{ pilgrimId: 'p-1', account }]);
});

it('starts once for all travellers and keeps what was decided before', async () => {
  startSafely.mockResolvedValue(startedWith('no_access', 'mail_pending'));

  const travellers = [OWN, { pilgrimId: 'p-2', account: 'linked' as const }];
  const outcome = await startHajjAppAccess(travellers, TRIP);

  expect(outcome.map(({ account }) => account)).toEqual(['invited', 'linked']);
  expect(startSafely).toHaveBeenCalledTimes(1);
  expect(startSafely).toHaveBeenCalledWith({
    organizationId: 'org-1',
    scope: { tripId: 'trip-1' },
    pilgrimIds: ['p-1', 'p-2'],
  });
});
