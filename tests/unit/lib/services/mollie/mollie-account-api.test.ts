import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  createMollieProfile,
  enableMollieMethod,
  fetchMollieMethodStatuses,
  fetchMollieOnboarding,
  fetchMollieOrganization,
  fetchMollieProfiles,
} from '@/lib/services/mollie/mollie-account-api';
import { MollieTransientError } from '@/lib/services/payments/types';

const HTTP_OK = 200;
const HTTP_CREATED = 201;
const HTTP_UNPROCESSABLE = 422;
const HTTP_UNAVAILABLE = 503;

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status });
}

function call(fetchImpl: ReturnType<typeof vi.fn>, index = 0): [string, RequestInit] {
  return fetchImpl.mock.calls[index] as unknown as [string, RequestInit];
}

beforeEach(() => {
  delete process.env.MOLLIE_MODE;
});

afterEach(() => {
  delete process.env.MOLLIE_MODE;
  vi.restoreAllMocks();
});

describe('Mollie account reads', () => {
  it('reads the organization with the access token', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse(HTTP_OK, { id: 'org_1', name: 'Umrah Travel BV', email: 'x@y.nl' }),
    );

    expect(await fetchMollieOrganization('access_1', { fetchImpl })).toEqual({
      id: 'org_1',
      name: 'Umrah Travel BV',
    });
    const [url, init] = call(fetchImpl);
    expect(url).toBe('https://api.mollie.com/v2/organizations/me');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer access_1');
  });

  it('lists the profiles', async () => {
    const profiles = [{ id: 'pfl_1', mode: 'live', website: 'https://a.nl' }];
    const fetchImpl = vi.fn(async () => jsonResponse(HTTP_OK, { _embedded: { profiles } }));

    expect(await fetchMollieProfiles('access_1', { fetchImpl })).toEqual(profiles);
    expect(call(fetchImpl)[0]).toBe('https://api.mollie.com/v2/profiles');
  });

  it('creates a profile with the draft as JSON body', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(HTTP_CREATED, { id: 'pfl_new' }));
    const draft = {
      name: 'Umrah',
      website: 'https://a.nl',
      email: 'a@a.nl',
      phone: '+31612345678',
    };

    expect(await createMollieProfile('access_1', draft, { fetchImpl })).toEqual({ id: 'pfl_new' });
    const [url, init] = call(fetchImpl);
    expect(url).toBe('https://api.mollie.com/v2/profiles');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual(draft);
  });

  it('reads the onboarding status and dashboard link', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse(HTTP_OK, {
        status: 'needs-data',
        canReceivePayments: false,
        _links: { dashboard: { href: 'https://my.mollie.com/dashboard/onboarding' } },
      }),
    );

    expect(await fetchMollieOnboarding('access_1', { fetchImpl })).toEqual({
      status: 'needs-data',
      canReceivePayments: false,
      dashboardUrl: 'https://my.mollie.com/dashboard/onboarding',
    });
  });

  it('maps every pilot method to a status, inactive when unlisted', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse(HTTP_OK, {
        _embedded: {
          methods: [
            { id: 'ideal', status: 'activated' },
            { id: 'creditcard', status: null },
            { id: 'paypal', status: 'activated' },
          ],
        },
      }),
    );

    expect(await fetchMollieMethodStatuses('access_1', 'pfl_1', { fetchImpl })).toEqual({
      ideal: 'activated',
      bancontact: 'inactive',
      creditcard: 'inactive',
    });
    expect(call(fetchImpl)[0]).toBe(
      'https://api.mollie.com/v2/methods/all?profileId=pfl_1&testmode=true',
    );
  });

  it('reads live methods without testmode in live mode', async () => {
    process.env.MOLLIE_MODE = 'live';
    const fetchImpl = vi.fn(async () => jsonResponse(HTTP_OK, { _embedded: { methods: [] } }));

    await fetchMollieMethodStatuses('access_1', 'pfl_1', { fetchImpl });

    expect(call(fetchImpl)[0]).toBe('https://api.mollie.com/v2/methods/all?profileId=pfl_1');
  });
});

describe('enableMollieMethod', () => {
  it('posts the method without a testmode body or query in test mode', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse(HTTP_CREATED, { id: 'ideal', status: 'activated' }),
    );

    await enableMollieMethod(
      { token: 'access_1', profileId: 'pfl_1', method: 'ideal' },
      { fetchImpl },
    );

    const [url, init] = call(fetchImpl);
    expect(url).toBe('https://api.mollie.com/v2/profiles/pfl_1/methods/ideal');
    expect(init.method).toBe('POST');
    expect(init.body).toBeUndefined();
    expect(url).not.toContain('testmode');
  });

  it('posts without a body in live mode', async () => {
    process.env.MOLLIE_MODE = 'live';
    const fetchImpl = vi.fn(async () => jsonResponse(HTTP_CREATED, { id: 'ideal' }));

    await enableMollieMethod(
      { token: 'access_1', profileId: 'pfl_1', method: 'ideal' },
      { fetchImpl },
    );

    expect(call(fetchImpl)[1].body).toBeUndefined();
  });

  it('tolerates a 422 for a method that is already active', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const fetchImpl = vi.fn(async () =>
      jsonResponse(HTTP_UNPROCESSABLE, { detail: 'already enabled' }),
    );

    await expect(
      enableMollieMethod(
        { token: 'access_1', profileId: 'pfl_1', method: 'bancontact' },
        { fetchImpl },
      ),
    ).resolves.toBeUndefined();
  });

  it('rethrows an outage', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(HTTP_UNAVAILABLE, {}));

    await expect(
      enableMollieMethod(
        { token: 'access_1', profileId: 'pfl_1', method: 'creditcard' },
        { fetchImpl },
      ),
    ).rejects.toBeInstanceOf(MollieTransientError);
  });
});
