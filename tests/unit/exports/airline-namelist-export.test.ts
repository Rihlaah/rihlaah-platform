// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  checkAirlineNamelist,
  downloadAirlineNamelist,
} from '@/lib/exports/airline-namelist-export';

vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    auth: { getSession: async () => ({ data: { session: { access_token: 'session-token' } } }) },
  },
}));

const request = { tripId: 'trip-1', tripFlightId: 'flight-1' };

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

describe('checkAirlineNamelist', () => {
  it('posts mode=check with the session token and apikey', async () => {
    const fetchMock = stubFetch(Response.json({ file_name: 'x.xlsx', pilgrim_count: 2 }));
    const check = await checkAirlineNamelist(request);

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain('/functions/v1/export-airline-namelist');
    expect(init.headers).toMatchObject({
      Authorization: 'Bearer session-token',
      apikey: 'anon-key',
    });
    expect(JSON.parse(init.body as string)).toEqual({
      trip_id: 'trip-1',
      trip_flight_id: 'flight-1',
      mode: 'check',
    });
    expect(check.pilgrim_warnings).toEqual([]);
    expect(check.guide_count, 'a backend from before card #876').toBe(0);
    expect(check.trip_warnings).toEqual([]);
  });

  it('maps a 403 to the access error without the server message', async () => {
    stubFetch(Response.json({ error: { message: 'Forbidden - Organizer' } }, { status: 403 }));
    await expect(checkAirlineNamelist(request)).rejects.toMatchObject({
      kind: 'forbidden',
      message: expect.not.stringContaining('Organizer'),
    });
  });

  it('maps a network failure to the connection error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(checkAirlineNamelist(request)).rejects.toMatchObject({ kind: 'network' });
  });
});

describe('downloadAirlineNamelist', () => {
  it('names the download after filename* in Content-Disposition', async () => {
    stubFetch(
      new Response(new Uint8Array([1, 2]), {
        headers: {
          'Content-Disposition':
            'attachment; filename="5 december - Mekka.xlsx"; filename*=UTF-8\'\'5%20december%20-%20Mekka.xlsx',
        },
      }),
    );
    expect(await downloadAirlineNamelist(request, 'fallback.xlsx')).toBe('5 december - Mekka.xlsx');
  });

  it('falls back to the check-mode file name without the header', async () => {
    stubFetch(new Response(new Uint8Array([1])));
    expect(await downloadAirlineNamelist(request, 'fallback.xlsx')).toBe('fallback.xlsx');
  });
});
