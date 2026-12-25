// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

// UC-PLAT-875: backend #579 switches trip_is_bookable off at departure, so the
// past-trip list must not require it in the database query.

const mocks = vi.hoisted(() => ({ eq: vi.fn(), gt: vi.fn() }));

vi.mock('@/lib/supabase/admin', () => {
  const query: Record<string, unknown> = {};
  query.select = () => query;
  query.eq = (...args: unknown[]) => {
    mocks.eq(...args);
    return query;
  };
  query.gt = (...args: unknown[]) => {
    mocks.gt(...args);
    return query;
  };
  query.order = () => Promise.resolve({ data: [], error: null });
  return { getSupabaseAdmin: () => ({ from: () => query }) };
});

const { findOpenTripRows } = await import('@/lib/repositories/sites/site-trip-repository');

const BOOKABLE_FILTER = ['trip_booking_settings.trip_is_bookable', true];
const URL_FILTER = ['trip_booking_settings.enable_booking_url', true];

beforeEach(() => {
  mocks.eq.mockClear();
  mocks.gt.mockClear();
});

describe('findOpenTripRows scope', () => {
  it('requires both switches and a future start by default', async () => {
    await findOpenTripRows('org-a');

    expect(mocks.eq).toHaveBeenCalledWith(...URL_FILTER);
    expect(mocks.eq).toHaveBeenCalledWith(...BOOKABLE_FILTER);
    expect(mocks.gt).toHaveBeenCalled();
  });

  it('does not require trip_is_bookable with includePast, the service filters it per trip', async () => {
    await findOpenTripRows('org-a', { includePast: true });

    expect(mocks.eq).toHaveBeenCalledWith(...URL_FILTER);
    expect(mocks.eq).not.toHaveBeenCalledWith(...BOOKABLE_FILTER);
    expect(mocks.gt).not.toHaveBeenCalled();
  });

  // Card #766: a Hajj trip is never on a site, also not with the widest scope.
  it.each([
    ['by default', {}],
    ['with past and closed trips', { includePast: true, includeClosed: true }],
  ])('lists Umrah trips only %s', async (_label, scope) => {
    await findOpenTripRows('org-a', scope);

    expect(mocks.eq).toHaveBeenCalledWith('type', 'umrah');
  });
});
