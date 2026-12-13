import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The service transitively imports `@/lib/email` (Resend) at module load.
// Stub the key before the dynamic import so no real client is constructed.
process.env.RESEND_API_KEY = process.env.RESEND_API_KEY || 'test-resend-key';

const sendBrandedInvoiceEmailMock = vi.fn();

vi.mock('@/lib/email', () => ({
  sendBrandedInvoiceEmail: sendBrandedInvoiceEmailMock,
  sendInvoiceEmail: vi.fn(),
}));

vi.mock('@/lib/services/branding/branding-service', () => ({
  getOrganizationBranding: vi.fn(async () => ({ success: true, branding: {} })),
}));

interface InvoiceFixture {
  id: string;
  invoice_number: string;
  total_amount: number;
  type: string;
  invoice_date: string | null;
  created_at: string;
}

interface BookingFixture {
  id: string;
  booking_number: string;
  organization_id: string;
  total_amount: number;
  room_selection: unknown;
  extras_selection: unknown;
  trip: { trip_name: string };
}

let invoice: InvoiceFixture | null;
let booking: BookingFixture | null;
let mainPilgrim: { first_name: string | null; last_name: string | null; email: string } | null;
let allPilgrims: Array<{ person_type_label: string | null; preferred_roomtype: string | null }>;

const CREDIT_NOTE_AMOUNT = 500;

function resolveSingle(table: string) {
  if (table === 'invoices') {
    return invoice ? { data: invoice, error: null } : { data: null, error: null };
  }
  if (table === 'bookings') {
    return booking ? { data: booking, error: null } : { data: null, error: null };
  }
  if (table === 'booking_pilgrims') {
    return mainPilgrim ? { data: mainPilgrim, error: null } : { data: null, error: null };
  }
  return { data: null, error: null };
}

function resolveAwait(table: string) {
  if (table === 'booking_pilgrims') {
    return { data: allPilgrims, error: null };
  }
  return { data: null, error: null };
}

function makeQueryBuilder(table: string) {
  const builder = {
    select: () => builder,
    eq: () => builder,
    single: () => Promise.resolve(resolveSingle(table)),
    // Used by fetchPersonTypesForTrip's organization/trip settings lookups;
    // any table not covered by resolveSingle resolves to { data: null }, so
    // resolveBookingPersonTypes falls back to DEFAULT_PERSON_TYPES.
    maybeSingle: () => Promise.resolve(resolveSingle(table)),
    then: (onFulfilled: (value: unknown) => unknown, onRejected?: (reason: unknown) => unknown) =>
      Promise.resolve(resolveAwait(table)).then(onFulfilled, onRejected),
  };
  return builder;
}

const fromMock = vi.fn((table: string) => makeQueryBuilder(table));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({ from: fromMock }),
}));

beforeEach(() => {
  invoice = {
    id: 'inv-1',
    invoice_number: 'INV-001',
    total_amount: -CREDIT_NOTE_AMOUNT,
    type: 'credit_note',
    invoice_date: null,
    created_at: '2026-01-01T00:00:00.000Z',
  };
  booking = {
    id: 'bk-1',
    booking_number: 'BK-0001',
    organization_id: 'org-1',
    total_amount: 2000,
    room_selection: [],
    extras_selection: [],
    trip: { trip_name: 'Umrah Reis' },
  };
  mainPilgrim = { first_name: 'Fatima', last_name: 'Al-Zahra', email: 'fatima@example.com' };
  allPilgrims = [];
  sendBrandedInvoiceEmailMock.mockReset();
  sendBrandedInvoiceEmailMock.mockResolvedValue({ success: true });
  fromMock.mockClear();
});

afterEach(() => {
  vi.clearAllMocks();
});

function importService() {
  return import('@/lib/services/invoice/invoice-service');
}

// TC-PAY-07: credit note invoices get a "Creditering factuur {booking_number}"
// line instead of the normal room/extras invoice lines.
describe('emailInvoiceToCustomer credit note lines (TC-PAY-07)', () => {
  it('sends the credit note email with isCreditNote true and the correct line description', async () => {
    const { emailInvoiceToCustomer } = await importService();

    const result = await emailInvoiceToCustomer({
      bookingId: 'bk-1',
      invoiceId: 'inv-1',
      pdfBase64: Buffer.from('test pdf').toString('base64'),
    });

    expect(result.success).toBe(true);

    const callArgs = sendBrandedInvoiceEmailMock.mock.calls[0][0];
    expect(callArgs.isCreditNote).toBe(true);
    expect(callArgs.lines).toHaveLength(1);
    expect(callArgs.lines[0].description).toContain('Creditering factuur BK-0001');
  });

  it('uses the absolute value of the negative credit note amount for the line total', async () => {
    const { emailInvoiceToCustomer } = await importService();

    await emailInvoiceToCustomer({
      bookingId: 'bk-1',
      invoiceId: 'inv-1',
      pdfBase64: Buffer.from('test pdf').toString('base64'),
    });

    const callArgs = sendBrandedInvoiceEmailMock.mock.calls[0][0];
    expect(callArgs.lines[0].total).toBe(CREDIT_NOTE_AMOUNT);
    expect(callArgs.lines[0].unitPrice).toBe(CREDIT_NOTE_AMOUNT);
    expect(callArgs.totalAmount).toBe(CREDIT_NOTE_AMOUNT);
  });

  it('does not build credit-note lines for a regular (non-credit-note) invoice', async () => {
    invoice = { ...invoice!, type: 'invoice', total_amount: 300 };
    const { emailInvoiceToCustomer } = await importService();

    await emailInvoiceToCustomer({
      bookingId: 'bk-1',
      invoiceId: 'inv-1',
      pdfBase64: Buffer.from('test pdf').toString('base64'),
    });

    const callArgs = sendBrandedInvoiceEmailMock.mock.calls[0][0];
    expect(callArgs.isCreditNote).toBe(false);
    expect(callArgs.lines[0].description).not.toContain('Creditering factuur');
  });
});

// Card #240 P3: pilgrims flow through the shared booking-line builder, using
// DEFAULT_PERSON_TYPES for a legacy booking (person_types_snapshot NULL, no
// organization/trip config) — exercises the fetchBookingData → resolveBookingPersonTypes
// → generateInvoiceLines wiring end to end.
describe('emailInvoiceToCustomer pilgrim-derived lines (card #240 P3)', () => {
  it('builds room and roomless lines for a legacy booking with no person-type config', async () => {
    invoice = { ...invoice!, type: 'invoice', total_amount: 1925 };
    booking = {
      ...booking!,
      room_selection: [{ room_type_label: 'Standaard', unit_price_per_person: 1925 }],
    };
    allPilgrims = [
      { person_type_label: 'Volwassenen', preferred_roomtype: 'Standaard' },
      { person_type_label: "Baby's", preferred_roomtype: null },
    ];
    const { emailInvoiceToCustomer } = await importService();

    await emailInvoiceToCustomer({
      bookingId: 'bk-1',
      invoiceId: 'inv-1',
      pdfBase64: Buffer.from('test pdf').toString('base64'),
    });

    const callArgs = sendBrandedInvoiceEmailMock.mock.calls[0][0];
    expect(callArgs.lines).toEqual([
      { description: 'Volwassene - Standaard', quantity: 1, unitPrice: 1925, total: 1925 },
      { description: 'Baby (op kamer bij ouders)', quantity: 1, unitPrice: 0, total: 0 },
    ]);
  });
});

// Card #681, bug 6: the invoice date in the email is the Dutch calendar day,
// whatever zone the server runs in.
describe('emailInvoiceToCustomer invoice date (card #681, bug 6)', () => {
  const originalTimeZone = process.env.TZ;

  afterEach(() => {
    if (originalTimeZone === undefined) {
      delete process.env.TZ;
      return;
    }
    process.env.TZ = originalTimeZone;
  });

  async function sentInvoiceDate(): Promise<string> {
    const { emailInvoiceToCustomer } = await importService();
    await emailInvoiceToCustomer({
      bookingId: 'bk-1',
      invoiceId: 'inv-1',
      pdfBase64: Buffer.from('test pdf').toString('base64'),
    });
    return sendBrandedInvoiceEmailMock.mock.calls[0][0].invoiceDate;
  }

  it('prints the Dutch day for an invoice created just after Amsterdam midnight', async () => {
    process.env.TZ = 'UTC';
    // 5 dec 00:30 in Amsterdam, still 4 dec on a UTC server.
    invoice = { ...invoice!, invoice_date: null, created_at: '2026-12-04T23:30:00.000Z' };

    expect(await sentInvoiceDate()).toBe('5-12-2026');
  });

  it('keeps the day of a date-only invoice date on a server west of Amsterdam', async () => {
    process.env.TZ = 'America/Los_Angeles';
    invoice = { ...invoice!, invoice_date: '2026-12-05' };

    expect(await sentInvoiceDate()).toBe('5-12-2026');
  });
});
