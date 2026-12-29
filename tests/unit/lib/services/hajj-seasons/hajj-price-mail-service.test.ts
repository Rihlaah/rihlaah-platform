import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { HajjSeasonStateError } from '@/lib/services/hajj-seasons/hajj-season-errors';

// Card #764: everyone who waits for the prices gets one mail; a failed one waits again.

const mocks = vi.hoisted(() => ({
  openWritableSeason: vi.fn(),
  claim: vi.fn(),
  release: vi.fn(),
  count: vi.fn(),
  send: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/services/hajj-seasons/hajj-season-service', () => ({
  openWritableSeason: mocks.openWritableSeason,
}));
vi.mock('@/lib/repositories/hajj-price-subscription-repository', () => ({
  claimHajjPriceSubscribers: mocks.claim,
  releaseHajjPriceSubscribers: mocks.release,
  countWaitingForHajjPrices: mocks.count,
}));
vi.mock('@/lib/email/hajj-prices-known', () => ({ sendHajjPricesKnown: mocks.send }));
vi.mock('@/lib/services/branding/branding-service', () => ({
  getOrganizationBranding: async () => ({ branding: { companyName: 'Demo Travel' } }),
}));
vi.mock('@/lib/services/hajj-package-link/package-link', () => ({
  hajjSeasonLink: async () => 'https://reizen.test/hadj/hadj-2027',
}));

const { mailHajjPricesKnown } = await import('@/lib/services/hajj-seasons/hajj-price-mail-service');

const REQUEST = { authHeader: 'Bearer token', organizationId: 'org-1', seasonId: 'season-1' };
const AISHA = { id: 'p1', email: 'aisha@example.com' };
const BILAL = { id: 'p2', email: 'bilal@example.com' };
const CLIENT = { marker: 'user-client' };
const AFTER_THE_BUDGET_MS = 41_000;

function openSeason(status: string) {
  mocks.openWritableSeason.mockResolvedValue({
    opened: { client: CLIENT, organizationId: 'org-1' },
    row: {
      id: 'season-1',
      slug: 'hadj-2027',
      label: 'Hadj',
      status,
      expected_start_date: '2027-05-01',
    },
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  openSeason('published');
  mocks.claim.mockResolvedValue([]);
  mocks.count.mockResolvedValue(0);
  mocks.send.mockResolvedValue({ success: true });
});
afterEach(() => vi.useRealTimers());

describe('mailHajjPricesKnown', () => {
  it('mails every address that waits, with the page of the season', async () => {
    mocks.claim.mockResolvedValueOnce([AISHA]).mockResolvedValueOnce([BILAL]);

    expect(await mailHajjPricesKnown(REQUEST)).toEqual({ sent: 2, failed: 0, waiting: 0 });

    expect(mocks.send.mock.calls.map(([mail]) => mail.to)).toEqual([AISHA.email, BILAL.email]);
    expect(mocks.send).toHaveBeenCalledWith({
      to: AISHA.email,
      organizationId: 'org-1',
      props: {
        branding: { companyName: 'Demo Travel' },
        seasonLabel: 'Hadj mei 2027',
        pageUrl: 'https://reizen.test/hadj/hadj-2027',
      },
    });
    expect(mocks.count).toHaveBeenCalledWith(CLIENT, 'season-1');
  });

  it.each([
    ['is refused', () => mocks.send.mockResolvedValueOnce({ success: false })],
    ['throws', () => mocks.send.mockRejectedValueOnce(new Error('resend down'))],
  ])('lets an address wait again when its mail %s', async (_label, fail) => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    fail();
    mocks.claim.mockResolvedValueOnce([AISHA, BILAL]);
    mocks.count.mockResolvedValue(1);

    expect(await mailHajjPricesKnown(REQUEST)).toEqual({ sent: 1, failed: 1, waiting: 1 });
    expect(mocks.release).toHaveBeenCalledWith([AISHA.id]);
  });

  it('claims nobody else once its time is up', async () => {
    vi.useFakeTimers();
    mocks.claim.mockResolvedValue([AISHA]);
    mocks.send.mockImplementation(async () => {
      vi.advanceTimersByTime(AFTER_THE_BUDGET_MS);
      return { success: true };
    });
    mocks.count.mockResolvedValue(1);

    expect(await mailHajjPricesKnown(REQUEST)).toEqual({ sent: 1, failed: 0, waiting: 1 });
    expect(mocks.claim).toHaveBeenCalledTimes(1);
  });

  it('releases the failed ones also when the next claim breaks', async () => {
    mocks.send.mockResolvedValue({ success: false });
    mocks.claim.mockResolvedValueOnce([AISHA]).mockRejectedValueOnce(new Error('down'));

    await expect(mailHajjPricesKnown(REQUEST)).rejects.toThrow('down');
    expect(mocks.release).toHaveBeenCalledWith([AISHA.id]);
  });

  it('mails nobody while the page is not public', async () => {
    openSeason('draft');

    await expect(mailHajjPricesKnown(REQUEST)).rejects.toBeInstanceOf(HajjSeasonStateError);
    expect(mocks.claim).not.toHaveBeenCalled();
  });
});
