import { NextRequest } from 'next/server';

import { beforeEach, expect, it, vi } from 'vitest';

import type * as TripAuthGuard from '@/lib/services/trip/trip-auth-guard';

const assertTripOwnership = vi.hoisted(() => vi.fn());
const previewTripAppAccess = vi.hoisted(() => vi.fn());

vi.mock('@/lib/i18n/server/request-app-locale', () => ({
  resolveRequestAppLocale: async () => 'nl',
}));
vi.mock('@/lib/services/trip/trip-auth-guard', async (importOriginal) => ({
  ...(await importOriginal<typeof TripAuthGuard>()),
  assertTripOwnership,
}));
vi.mock('@/lib/repositories/app-access-repository', () => ({ previewTripAppAccess }));

const { TripNotFoundOrForbidden } = await import('@/lib/services/trip/trip-auth-guard');
const { GET } = await import('@/app/api/trips/[tripId]/app-access-preview/route');

const PREVIEW = { mailAccounts: 3, losingPilgrims: 0, regainingPilgrims: 1 };

const call = (query: string) =>
  GET(new NextRequest(`https://preview.test/api/trips/trip-1/app-access-preview?${query}`), {
    params: Promise.resolve({ tripId: 'trip-1' }),
  });

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  previewTripAppAccess.mockResolvedValue(PREVIEW);
});

it('answers the effect of the setting', async () => {
  const response = await call('mode=days_before&days=0');

  expect(response.status).toBe(200);
  expect(await response.json()).toEqual(PREVIEW);
  expect(previewTripAppAccess).toHaveBeenCalledWith('trip-1', {
    mode: 'days_before',
    daysBefore: 0,
  });
});

it.each(['mode=never&days=7', 'mode=off', 'mode=off&days=366', 'mode=off&days=x'])(
  'refuses %s',
  async (query) => {
    expect((await call(query)).status).toBe(400);
    expect(previewTripAppAccess).not.toHaveBeenCalled();
  },
);

it('reads nothing of a trip of another company', async () => {
  assertTripOwnership.mockRejectedValue(new TripNotFoundOrForbidden());

  expect((await call('mode=off&days=7')).status).toBe(404);
  expect(previewTripAppAccess).not.toHaveBeenCalled();
});

it('answers a failure without its details', async () => {
  previewTripAppAccess.mockRejectedValue(new Error('relation secret'));

  const response = await call('mode=off&days=7');

  expect(response.status).toBe(500);
  expect(await response.text()).not.toContain('secret');
});
