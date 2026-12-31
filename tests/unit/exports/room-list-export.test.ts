// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { checkRoomList, downloadRoomList } from '@/lib/exports/room-list-export';

vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    auth: { getSession: async () => ({ data: { session: { access_token: 'session-token' } } }) },
  },
}));

const request = { tripId: 'trip-1', accommodationId: 'acc-1' };

function stubFetch(response: Response) {
  const fetchMock = vi.fn(async () => response);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://localhost:54321');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-key');
  URL.createObjectURL = vi.fn(() => 'blob:x');
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('checkRoomList', () => {
  it('posts mode=check for the accommodation and maps room type warnings to trip warnings', async () => {
    const fetchMock = stubFetch(
      Response.json({
        file_name: 'Kamerindeling - 5 december - Mekka.pdf',
        room_type_warnings: [{ type: 'room_type_places_unsupported', message: 'Onbekend type' }],
      }),
    );
    const check = await checkRoomList(request);

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain('/functions/v1/export-room-list');
    expect(JSON.parse(init.body as string)).toEqual({
      trip_id: 'trip-1',
      accommodation_id: 'acc-1',
      mode: 'check',
    });
    expect(check.pilgrim_warnings).toEqual([]);
    expect(check.trip_warnings).toEqual([
      { type: 'room_type_places_unsupported', message: 'Onbekend type' },
    ]);
    expect(check.sections).toEqual([]);
  });

  it('sends the requested format and reports the hotel format', async () => {
    const fetchMock = stubFetch(Response.json({ hotel_format: 'hotel_xml' }));
    const check = await checkRoomList({ ...request, format: 'hotel_xml' });

    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toMatchObject({ mode: 'check', format: 'hotel_xml' });
    expect(check.hotel_format).toBe('hotel_xml');
  });

  it('defaults the hotel format to null for a standard hotel', async () => {
    stubFetch(Response.json({ file_name: 'x.pdf' }));
    expect((await checkRoomList(request)).hotel_format).toBeNull();
  });

  it('passes the guide counts of the check report through', async () => {
    stubFetch(
      Response.json({
        pilgrim_count: 3,
        guide_count: 2,
        sections: [{ label: '3PK', places: 3, room_count: 1, pilgrim_count: 3, guide_count: 2 }],
      }),
    );
    const check = await checkRoomList(request);

    expect(check.guide_count).toBe(2);
    expect(check.pilgrim_count).toBe(3);
    expect(check.sections[0]?.guide_count).toBe(2);
  });

  it('counts no guides when an older backend sends no guide_count', async () => {
    stubFetch(Response.json({ pilgrim_count: 3, sections: [] }));
    expect((await checkRoomList(request)).guide_count).toBe(0);
  });

  it('passes the room cards with their linking fields through', async () => {
    const occupant = {
      pilgrim_id: 'p1',
      name: 'JANSEN FATIMA',
      letter: null,
      yellow: false,
      bedless_label: null,
      booking_id: 'b1',
      booking_number: 'BK-1',
      booking_pilgrim_id: 'bp1',
      link_group: 'g1',
      unlinked: true,
    };
    const card = {
      room_id: 'r1',
      letter: 'A',
      yellow: false,
      unlinked: true,
      occupants: [occupant],
    };
    stubFetch(
      Response.json({
        sections: [{ label: '2PK', places: 2, room_count: 1, pilgrim_count: 1, cards: [card] }],
      }),
    );

    expect((await checkRoomList(request)).sections[0]?.cards).toEqual([card]);
  });

  it('fills the linking fields an older backend does not send', async () => {
    const card = {
      room_id: 'r1',
      letter: 'A',
      yellow: false,
      occupants: [
        {
          pilgrim_id: 'p1',
          name: 'JANSEN FATIMA',
          letter: null,
          yellow: false,
          bedless_label: null,
        },
      ],
    };
    stubFetch(
      Response.json({
        sections: [
          { label: '2PK', places: 2, room_count: 1, pilgrim_count: 1, cards: [card] },
          { label: '1PK', places: 1, room_count: 1, pilgrim_count: 1 },
        ],
      }),
    );
    const { sections } = await checkRoomList(request);

    expect(sections[0]?.cards?.[0]).toMatchObject({ letter: 'A', unlinked: false });
    expect(sections[0]?.cards?.[0]?.occupants[0]).toMatchObject({
      name: 'JANSEN FATIMA',
      booking_id: null,
      booking_number: null,
      booking_pilgrim_id: null,
      link_group: null,
      unlinked: false,
    });
    expect(sections[1]?.cards).toEqual([]);
  });

  it('maps a 403 to the access error', async () => {
    stubFetch(Response.json({ error: { message: 'Forbidden' } }, { status: 403 }));
    await expect(checkRoomList(request)).rejects.toMatchObject({ kind: 'forbidden' });
  });

  it('maps a 422 to the nothing-to-export error', async () => {
    stubFetch(Response.json({ error: { message: 'No occupied rooms' } }, { status: 422 }));
    await expect(downloadRoomList(request, 'x.pdf')).rejects.toMatchObject({
      kind: 'no_rooms',
    });
  });
});

describe('downloadRoomList', () => {
  it('names the download after filename* in Content-Disposition', async () => {
    const fetchMock = stubFetch(
      new Response('%PDF', {
        headers: {
          'Content-Disposition':
            'attachment; filename="Kamerindeling - 5 december - Mekka.pdf"; filename*=UTF-8\'\'Kamerindeling%20-%205%20december%20-%20Mekka.pdf',
        },
      }),
    );
    const name = await downloadRoomList(request, 'fallback.pdf');
    expect(name).toBe('Kamerindeling - 5 december - Mekka.pdf');
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(init.body as string).mode).toBe('file');
  });
});
