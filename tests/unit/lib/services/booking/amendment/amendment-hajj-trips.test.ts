// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  createFakeDb,
  type FakeDb,
  fakeSupabaseClient,
} from '../../../../../api/sites/fake-site-db';
import { IDS } from './amendment-fixtures';

// Card #766: a booking is never moved to a Hajj trip. A move updates the booking, so the database
// guard on new bookings does not see it.

const mocks = vi.hoisted(() => ({ db: null as FakeDb | null }));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => fakeSupabaseClient(mocks.db!),
}));

const { fetchOrganizationTrip } =
  await import('@/lib/services/booking/amendment/amendment-trip-loader');

const tripRow = (id: string, type: string) => ({
  id,
  type,
  organization_id: IDS.org,
  trip_name: 'Reis',
  start_date: '2099-01-01',
  end_date: '2099-01-15',
  status: 'planned',
});

beforeEach(() => {
  mocks.db = createFakeDb({ trips: [tripRow('umrah-1', 'umrah'), tripRow('hajj-1', 'hajj')] });
});

describe('the trip of an amendment', () => {
  it('can be an Umrah trip', async () => {
    expect(await fetchOrganizationTrip('umrah-1', IDS.org)).toMatchObject({ id: 'umrah-1' });
  });

  it('can never be a Hajj trip', async () => {
    expect(await fetchOrganizationTrip('hajj-1', IDS.org)).toBeNull();
  });
});
