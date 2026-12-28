// @vitest-environment node
import { isValidElement, type ReactNode } from 'react';

import { describe, expect, it, vi } from 'vitest';

import { createFakeDb, fakeSupabaseClient } from '../../../api/sites/fake-site-db';

// Card #802: the booking page takes room types and prices from standard hotels only and gives
// the views one stay per hotel block.

const mocks = vi.hoisted(() => ({ Template: () => null }));

vi.mock('next/font/google', () => ({ Roboto: () => ({ className: '', variable: '' }) }));
vi.mock('@/components/booking/templates/TemplateRegistry', () => ({
  CUSTOM_CHECKOUT_TEMPLATE_KEYS: [],
  resolveCustomTemplate: () => mocks.Template,
}));
vi.mock('@/lib/services/booking/checkout-template-resolver', () => ({
  fetchCheckoutTemplate: async () => 'custom',
}));
vi.mock('@/lib/supabase/client', () => ({ supabase: {} }));
vi.mock('@/lib/security/csp-nonce', () => ({ readCspNonce: async () => undefined }));
vi.mock('@/lib/analytics/fetch-org-analytics-config', () => ({
  fetchOrgAnalyticsConfig: async () => ({ gaMeasurementId: null, gtmContainerId: null }),
}));
vi.mock('@/lib/i18n/server/app-locale', () => ({ getAppLocale: async () => 'nl' }));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock('next/navigation', () => ({ notFound: () => null }));
vi.mock('@/lib/services/sites/public-pages-rule', () => ({ arePublicPagesOff: async () => false }));
vi.mock('@/lib/services/booking/fetch-org-favicon', () => ({ fetchOrgFavicon: async () => '' }));
vi.mock('@/lib/services/payments/fetch-processor-method-settings', () => ({
  fetchProcessorMethodSettings: async () => null,
}));

const CHEAP_UPGRADE_PRICE = 100;
const STANDARD_PRICE = 1500;
const SIBLING_PRICE = 1700;

const settings = { enable_booking_url: true, trip_is_bookable: true };
const stay = (id: string, tripId: string, upgradeOf: string | null = null) => ({
  id,
  trip_id: tripId,
  hotel_name: id,
  upgrade_of_id: upgradeOf,
});
const room = (id: string, accommodationId: string, price: number) => ({
  id,
  accommodation_id: accommodationId,
  room_type: 'Double',
  price_per_person: price,
  is_bookable: true,
});

const db = createFakeDb({
  organizations: [{ id: 'org-1', slug: 'demo', company_name: 'Demo', status: 'active' }],
  trips: [
    { id: 'trip-1', organization_id: 'org-1', slug: 'umrah', trip_name: 'Umrah' },
    {
      id: 'trip-2',
      organization_id: 'org-1',
      slug: 'later',
      trip_name: 'Later',
      start_date: '2099-01-01',
      type: 'umrah',
      'trip_booking_settings.enable_booking_url': true,
      'trip_booking_settings.trip_is_bookable': true,
    },
  ],
  trip_booking_settings: [{ trip_id: 'trip-1', ...settings }],
  trip_accommodations: [
    stay('voco', 'trip-1'),
    stay('address', 'trip-1', 'voco'),
    stay('voco-2', 'trip-2'),
    stay('address-2', 'trip-2', 'voco-2'),
  ],
  room_type_counts: [
    room('r2', 'address', CHEAP_UPGRADE_PRICE),
    room('r1', 'voco', STANDARD_PRICE),
    room('r3', 'voco-2', SIBLING_PRICE),
    room('r4', 'address-2', CHEAP_UPGRADE_PRICE),
  ],
});

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => {
    const client = fakeSupabaseClient(db);
    return {
      ...client,
      from: (table: string) => ({ select: (columns: string) => query(client, table, columns) }),
    };
  },
}));

// The page also uses neq, ilike and single, which the fake does not know.
function query(client: ReturnType<typeof fakeSupabaseClient>, table: string, columns: string) {
  const source = client.from(table) as unknown as { select: (columns: string) => object };
  const builder = source.select(columns) as Record<string, unknown>;
  builder.neq = () => builder;
  builder.ilike = () => builder;
  builder.single = builder.maybeSingle;
  return builder;
}

type Props = Record<string, unknown> & { children?: ReactNode };

function templateProps(node: ReactNode): Props | null {
  if (Array.isArray(node)) {
    return node.map(templateProps).find(Boolean) ?? null;
  }
  if (!isValidElement<Props>(node)) {
    return null;
  }
  if (node.type === mocks.Template) {
    return node.props;
  }
  const children = Object.values(node.props) as ReactNode[];
  return children.map(templateProps).find(Boolean) ?? null;
}

const page = await import('@/app/(public)/book/[orgSlug]/[tripSlug]/PublicBookingPage');

describe('the public booking page of a trip with an upgrade hotel (card #802)', () => {
  it('prices the trip and its sibling trips from the standard hotels only', async () => {
    const props = templateProps(
      await page.default({
        params: Promise.resolve({ orgSlug: 'demo', tripSlug: 'umrah' }),
      } as Parameters<typeof page.default>[0]),
    );

    const roomtypes = props?.roomtypes as { price_per_person: number }[];
    expect(roomtypes.map((type) => type.price_per_person)).toEqual([STANDARD_PRICE]);
    const siblings = props?.siblingTrips as { slug: string; minPrice: number }[];
    expect(siblings.find((trip) => trip.slug === 'later')?.minPrice).toBe(SIBLING_PRICE);
  });
});
