// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createFakeDb, type FakeDb, fakeSupabaseClient } from './fake-site-db';
import { ORG_ID, segment, SITE_ID, siteRequest, siteTables } from './site-fixtures';

// Card #756: POST /events stores funnel events for a trip of the key's
// organization only, with the event types the table accepts.

const SESSION_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

const mocks = vi.hoisted(() => ({
  db: null as FakeDb | null,
  consumeSharedRateLimit: vi.fn(),
  findTripBySlug: vi.fn(),
}));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => fakeSupabaseClient(mocks.db!),
}));
vi.mock('@/lib/helpers/shared-rate-limit', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  consumeSharedRateLimit: mocks.consumeSharedRateLimit,
}));
vi.mock('@/lib/repositories/sites/site-trip-repository', () => ({
  findTripBySlug: mocks.findTripBySlug,
  findTripRoomTypeIds: vi.fn(),
}));

const { POST } = await import('@/app/api/sites/v1/events/route');

function eventsBody(overrides: Record<string, unknown> = {}) {
  return {
    trip_slug: 'umrah-maart',
    session_id: SESSION_ID,
    device_type: 'mobile',
    events: [{ type: 'view_page' }, { type: 'interaction_rooms', metadata: { rooms: 2 } }],
    ...overrides,
  };
}

function send(body: unknown) {
  return POST(siteRequest('/events', { method: 'POST', body }), segment({}));
}

function insertedRows() {
  return mocks.db!.inserts.filter((insert) => insert.table === 'booking_analytics_events');
}

beforeEach(() => {
  mocks.db = createFakeDb({ ...siteTables(), booking_analytics_events: [] });
  mocks.consumeSharedRateLimit
    .mockReset()
    .mockResolvedValue({ allowed: true, retryAfterSeconds: 0 });
  mocks.findTripBySlug.mockReset().mockResolvedValue({ id: 'trip-1', slug: 'umrah-maart' });
});

describe('POST /api/sites/v1/events', () => {
  it('stores the batch in one insert for the trip of the key organization', async () => {
    const response = await send(eventsBody());

    expect(response.status).toBe(204);
    expect(mocks.findTripBySlug).toHaveBeenCalledWith({
      organizationId: ORG_ID,
      slug: 'umrah-maart',
    });
    expect(insertedRows()).toHaveLength(1);
    expect(insertedRows()[0]!.rows).toEqual([
      {
        trip_id: 'trip-1',
        session_id: SESSION_ID,
        event_type: 'view_page',
        device_type: 'mobile',
        metadata: null,
      },
      {
        trip_id: 'trip-1',
        session_id: SESSION_ID,
        event_type: 'interaction_rooms',
        device_type: 'mobile',
        metadata: { rooms: 2 },
      },
    ]);
    expect(mocks.consumeSharedRateLimit).toHaveBeenCalledWith(
      expect.objectContaining({ bucket: `sites:${SITE_ID}:events`, limit: 600 }),
    );
  });

  it('answers 404 for a trip of another organization and stores nothing', async () => {
    mocks.findTripBySlug.mockResolvedValue(null);

    const response = await send(eventsBody());

    expect(response.status).toBe(404);
    expect(insertedRows()).toHaveLength(0);
  });

  it.each([
    ['an unknown event type', { events: [{ type: 'drop_off' }] }],
    ['no events', { events: [] }],
    ['more than 20 events', { events: Array.from({ length: 21 }, () => ({ type: 'view_page' })) }],
    ['a session id that is not a uuid', { session_id: 'abc' }],
    ['an unknown device type', { device_type: 'watch' }],
    ['a trip id', { trip_id: 'trip-2' }],
    ['nested metadata', { events: [{ type: 'view_page', metadata: { nested: { a: 1 } } }] }],
  ])('refuses %s as VALIDATION_FAILED', async (_label, overrides) => {
    const response = await send(eventsBody(overrides));

    expect(response.status).toBe(400);
    expect((await response.json()).code).toBe('VALIDATION_FAILED');
    expect(insertedRows()).toHaveLength(0);
  });

  it('answers 500 when the insert fails', async () => {
    mocks.db!.failing.add('booking_analytics_events:insert');
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    expect((await send(eventsBody())).status).toBe(500);
  });
});
