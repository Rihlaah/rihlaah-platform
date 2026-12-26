// @vitest-environment node
import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { hajjSeasonPageUrl } from '@/lib/services/hajj-registration/public-links';
import { bookingReturnBaseFor } from '@/lib/utils/booking-domain-utils';

// Card #807: a custom booking domain named by the caller counts for its own organization only.

const processCheckout = vi.hoisted(() => vi.fn());
const answerProgressLink = vi.hoisted(() => vi.fn());

vi.mock('@/lib/services/booking/booking-domain-loader', () => ({
  ensureBookingDomainsLoaded: async () => {},
}));
vi.mock('@/lib/services/hajj-registration/hajj-api-language', () => ({
  hajjApiLanguage: () => ({}),
}));
vi.mock('@/lib/services/hajj-registration/hajj-api-responses', () => ({
  hajjApiError: vi.fn(),
  hajjInternalError: (_step: string, error: unknown) => {
    throw error;
  },
  readJsonBody: async () => ({}),
  refuseWhenHajjRateLimited: async () => null,
}));
vi.mock('@/lib/services/hajj-registration/public-season-gate', () => ({
  loadPublishedHajjSeason: async () => ({
    organization: { slug: 'org-a' },
    season: { slug: 'hadj-2027' },
  }),
}));
vi.mock('@/lib/services/hajj-registration/mail-requests', () => ({ answerProgressLink }));
vi.mock('@/lib/services/booking/booking-checkout-service', () => ({ processCheckout }));

const APP_URL = 'https://app.rihlaah.com';
const FALLBACK_URL = `${APP_URL}/hadj/org-a/hadj-2027`;

function seasonUrl(headers: Record<string, string>) {
  return hajjSeasonPageUrl({
    headers: new Headers(headers),
    orgSlug: 'org-a',
    seasonSlug: 'hadj-2027',
  });
}

beforeEach(() => {
  vi.stubEnv('BOOKING_CUSTOM_DOMAINS', 'a.example.nl=org-a,b.example.nl=org-b');
  vi.stubEnv('NEXT_PUBLIC_SITE_URL', APP_URL);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe('a Hajj link of organization A', () => {
  it.each([
    ['x-rihlaah-public-host', 'b.example.nl'],
    ['origin', 'https://b.example.nl'],
    ['host', 'b.example.nl'],
  ])('falls back when %s names the domain of organization B', (header, value) => {
    expect(seasonUrl({ [header]: value })).toBe(FALLBACK_URL);
  });

  it('uses its own domain', () => {
    expect(seasonUrl({ origin: 'https://a.example.nl' })).toBe(
      'https://a.example.nl/hadj/hadj-2027',
    );
  });

  it('passes over the domain of B to the next host of the request', () => {
    expect(seasonUrl({ origin: 'https://b.example.nl', host: 'book.rihlaah.com' })).toBe(
      'https://book.rihlaah.com/hadj/org-a/hadj-2027',
    );
  });

  it('is mailed on the fallback origin by the progress link route', async () => {
    const { POST } = await import('@/app/api/public/hajj/[org]/[season]/progress-link/route');
    const request = new NextRequest('https://app.rihlaah.com/api/public/hajj/org-a/hadj-2027', {
      method: 'POST',
      headers: { origin: 'https://b.example.nl' },
    });

    await POST(request, { params: Promise.resolve({ org: 'org-a', season: 'hadj-2027' }) });

    expect(answerProgressLink).toHaveBeenCalledWith(
      expect.objectContaining({ seasonUrl: FALLBACK_URL }),
    );
  });
});

describe('the payment return address', () => {
  it('refuses the domain of another organization', () => {
    expect(bookingReturnBaseFor('b.example.nl', 'org-a')).toBeNull();
    expect(bookingReturnBaseFor('b.example.nl', null)).toBeNull();
    expect(bookingReturnBaseFor('a.example.nl', 'org-a')).toBe('https://a.example.nl');
  });

  it('still allows the shared booking hosts', () => {
    expect(bookingReturnBaseFor('book.rihlaah.com', 'org-a')).toBe(
      'https://book.rihlaah.com/org-a',
    );
  });

  it('gets the host of the request as a second choice after the origin', async () => {
    processCheckout.mockResolvedValue({ url: 'https://pay.test', session_id: 's' });
    const { POST } = await import('@/app/api/booking/[bookingId]/checkout/route');
    const request = new NextRequest('https://book.rihlaah.com/api/booking/bk-1/checkout', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'https://b.example.nl',
        host: 'book.rihlaah.com',
      },
      body: JSON.stringify({ payment_method: 'full' }),
    });

    await POST(request, { params: Promise.resolve({ bookingId: 'bk-1' }) });

    expect(processCheckout).toHaveBeenCalledWith(
      expect.objectContaining({
        bookingHost: 'b.example.nl',
        fallbackBookingHost: 'book.rihlaah.com',
      }),
    );
  });
});
