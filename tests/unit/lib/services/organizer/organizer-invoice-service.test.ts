import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Card #192: the organizer invoice page crashed for every booking with
// "Cannot read properties of null (reading 'map')". Root cause -
// `extras_selection` is a nullable jsonb column (NULL whenever a booking has
// no extras) but `buildBookingResponse` forwarded the raw DB value straight
// through to the client, which called `.map()` on it unconditionally. This
// test locks in that the service now normalizes both selection fields to
// arrays before they ever reach the invoice page.

const AUTH_USER_ID = 'auth-user-1';
const ORG_ID = 'org-1';
const BOOKING_ID = 'bk-1';

const getUserMock = vi.fn();
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({ auth: { getUser: getUserMock } }),
}));

const bookingFixture = {
  id: BOOKING_ID,
  booking_number: 'BK-0001',
  organization_id: ORG_ID,
  trip_id: 'trip-1',
  total_amount: 500,
  room_selection: [{ room_type_label: 'Standaard', quantity: 1, unit_price_per_person: 500 }],
  // The regression condition: a booking with no extras purchased has this
  // column as SQL NULL, not `[]` - see rihlaah-backend rpc_create_booking_with_pilgrims
  // (`p_extras_selection jsonb DEFAULT NULL`) and booking-create-service.ts
  // (`p_extras_selection: input.enrichedExtras || null`).
  extras_selection: null,
  discount_amount: null,
  discount_code_id: null,
  created_at: '2026-01-01T00:00:00.000Z',
};

const invoiceFixture = {
  id: 'inv-1',
  invoice_number: 'INV-0001',
  type: 'invoice',
  total_amount: 500,
  correction_amount: null,
  invoice_date: '2026-01-15',
  created_at: '2026-01-15T00:00:00.000Z',
  updated_at: '2026-01-15T00:00:00.000Z',
};

const pilgrimFixture = {
  id: 'p-1',
  first_name: 'Ahmed',
  last_name: 'Yilmaz',
  email: 'ahmed@example.com',
  phone: '0600000000',
  type: 'main',
  preferred_roomtype: 'Standaard',
  address: 'Straat 1',
  postal_code: '1000AA',
  city: 'Amsterdam',
};

const organizationFixture = {
  id: ORG_ID,
  company_name: 'Test Reisbureau',
  address: 'Bedrijfsstraat 1',
  postal_code: '2000BB',
  city: 'Rotterdam',
  phone: '0100000000',
  email: 'info@test.nl',
  coc_number: '12345678',
  vat_number: 'NL123456789B01',
  iban: 'NL00BANK0123456789',
};

const brandingFixture = { branding_logo_url: null, branding_button_color: '#123456' };
const tripFixture = { id: 'trip-1', trip_name: 'Umrah Reis' };
const dbUserFixture = {
  id: 'db-user-1',
  organization_id: ORG_ID,
  role: ['organizer'],
  status: 'active',
  login_app_id: null,
};

function resolveSingle(table: string) {
  if (table === 'bookings') {
    return { data: bookingFixture, error: null };
  }
  return { data: null, error: null };
}

function resolveMaybeSingle(table: string) {
  if (table === 'users') {
    return { data: dbUserFixture, error: null };
  }
  if (table === 'invoices') {
    return { data: invoiceFixture, error: null };
  }
  if (table === 'organizations') {
    return { data: organizationFixture, error: null };
  }
  if (table === 'organization_booking_settings') {
    return { data: brandingFixture, error: null };
  }
  if (table === 'trips') {
    return { data: tripFixture, error: null };
  }
  return { data: null, error: null };
}

function resolveAwait(table: string, usedIn: boolean) {
  if (table === 'users') {
    return { data: [dbUserFixture], error: null };
  }
  if (table === 'booking_pilgrims') {
    return usedIn
      ? { data: [{ id: pilgrimFixture.id, person_type_label: 'Volwassenen' }], error: null }
      : { data: [pilgrimFixture], error: null };
  }
  return { data: null, error: null };
}

function makeQueryBuilder(table: string) {
  let usedIn = false;
  const builder: Record<string, unknown> = {};
  builder.select = () => builder;
  builder.eq = () => builder;
  builder.order = () => builder;
  builder.limit = () => builder;
  builder.lt = () => builder;
  builder.in = () => {
    usedIn = true;
    return builder;
  };
  builder.single = () => Promise.resolve(resolveSingle(table));
  builder.maybeSingle = () => Promise.resolve(resolveMaybeSingle(table));
  builder.then = (
    onFulfilled: (value: unknown) => unknown,
    onRejected?: (reason: unknown) => unknown,
  ) => Promise.resolve(resolveAwait(table, usedIn)).then(onFulfilled, onRejected);
  return builder;
}

const fromMock = vi.fn((table: string) => makeQueryBuilder(table));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({ from: fromMock }),
}));

beforeEach(() => {
  getUserMock.mockReset().mockResolvedValue({ data: { user: { id: AUTH_USER_ID } }, error: null });
  fromMock.mockClear();
});

function importService() {
  return import('@/lib/services/organizer/organizer-invoice-service');
}

describe('TC-BUG-192: getInvoiceData never returns a null selection field', () => {
  it('normalizes a NULL extras_selection column to an empty array', async () => {
    const { getInvoiceData } = await importService();

    const result = await getInvoiceData({
      bookingId: BOOKING_ID,
      authHeader: 'Bearer test-token',
      organizationId: null,
      invoiceId: null,
    });

    expect(result.booking.extras_selection).toEqual([]);
    expect(Array.isArray(result.booking.extras_selection)).toBe(true);
  });

  it('still returns the populated room_selection untouched', async () => {
    const { getInvoiceData } = await importService();

    const result = await getInvoiceData({
      bookingId: BOOKING_ID,
      authHeader: 'Bearer test-token',
      organizationId: null,
      invoiceId: null,
    });

    expect(result.booking.room_selection).toEqual(bookingFixture.room_selection);
  });

  it('normalizes a NULL room_selection column to an empty array too (defense in depth)', async () => {
    const originalRoomSelection = bookingFixture.room_selection;
    // @ts-expect-error - deliberately simulating a null value from the DB
    bookingFixture.room_selection = null;

    try {
      const { getInvoiceData } = await importService();

      const result = await getInvoiceData({
        bookingId: BOOKING_ID,
        authHeader: 'Bearer test-token',
        organizationId: null,
        invoiceId: null,
      });

      expect(result.booking.room_selection).toEqual([]);
    } finally {
      bookingFixture.room_selection = originalRoomSelection;
    }
  });

  it('still returns the rest of the invoice payload correctly', async () => {
    const { getInvoiceData } = await importService();

    const result = await getInvoiceData({
      bookingId: BOOKING_ID,
      authHeader: 'Bearer test-token',
      organizationId: null,
      invoiceId: null,
    });

    expect(result.invoice.invoice_number).toBe('INV-0001');
    expect(result.customer).toEqual({
      first_name: 'Ahmed',
      last_name: 'Yilmaz',
      email: 'ahmed@example.com',
      phone: '0600000000',
      address: 'Straat 1',
      postal_code: '1000AA',
      city: 'Amsterdam',
    });
    expect(result.organization.company_name).toBe('Test Reisbureau');
  });
});

// Card #240 P3: an organiser looking at a booking with a fixed-price person
// type (e.g. "Kinderen zonder bed") must see it priced correctly on the
// invoice page, so getInvoiceData resolves the booking's real person types
// instead of always defaulting.
describe('Card #240 P3: getInvoiceData resolves person_types', () => {
  it('resolves person_types from person_types_snapshot when present, without a trip-config fetch', async () => {
    const snapshot = [
      { name: 'Kinderen zonder bed', price_rule: { kind: 'fixed', amount: 1375 }, room_places: 0 },
    ];
    // @ts-expect-error - test fixture augmentation
    bookingFixture.person_types_snapshot = snapshot;

    try {
      const { getInvoiceData } = await importService();

      const result = await getInvoiceData({
        bookingId: BOOKING_ID,
        authHeader: 'Bearer test-token',
        organizationId: null,
        invoiceId: null,
      });

      expect(result.person_types).toEqual([
        expect.objectContaining({
          name: 'Kinderen zonder bed',
          price_rule: { kind: 'fixed', amount: 1375 },
          room_places: 0,
        }),
      ]);
    } finally {
      // @ts-expect-error - test fixture augmentation
      delete bookingFixture.person_types_snapshot;
    }
  });

  it('falls back to DEFAULT_PERSON_TYPES for a legacy booking (snapshot NULL, no org/trip config)', async () => {
    const { getInvoiceData } = await importService();

    const result = await getInvoiceData({
      bookingId: BOOKING_ID,
      authHeader: 'Bearer test-token',
      organizationId: null,
      invoiceId: null,
    });

    expect(result.person_types.map((personType) => personType.name)).toEqual([
      'Volwassenen',
      'Kinderen',
      "Baby's",
    ]);
  });
});

// Card #681, bug 6: the invoice date in the API payload (printed raw on the
// invoice page and in the PDF) is the Dutch calendar day, whatever zone the
// server runs in.
describe('getInvoiceData invoice date (card #681, bug 6)', () => {
  const originalTimeZone = process.env.TZ;
  const originalInvoiceDate = invoiceFixture.invoice_date;
  const originalCreatedAt = invoiceFixture.created_at;

  afterEach(() => {
    invoiceFixture.invoice_date = originalInvoiceDate;
    invoiceFixture.created_at = originalCreatedAt;
    if (originalTimeZone === undefined) {
      delete process.env.TZ;
      return;
    }
    process.env.TZ = originalTimeZone;
  });

  async function printedInvoiceDate(): Promise<string> {
    const { getInvoiceData } = await importService();
    const result = await getInvoiceData({
      bookingId: BOOKING_ID,
      authHeader: 'Bearer test-token',
      organizationId: null,
      invoiceId: null,
    });
    return result.invoice_date;
  }

  it('prints the Dutch day for an invoice created just after Amsterdam midnight', async () => {
    process.env.TZ = 'UTC';
    // @ts-expect-error - the invoice has no separate invoice date in this case
    invoiceFixture.invoice_date = null;
    // 5 dec 00:30 in Amsterdam, still 4 dec on a UTC server.
    invoiceFixture.created_at = '2026-12-04T23:30:00.000Z';

    expect(await printedInvoiceDate()).toBe('05-12-2026');
  });

  it('keeps the day of a date-only invoice date on a server west of Amsterdam', async () => {
    process.env.TZ = 'America/Los_Angeles';
    invoiceFixture.invoice_date = '2026-12-05';

    expect(await printedInvoiceDate()).toBe('05-12-2026');
  });
});
