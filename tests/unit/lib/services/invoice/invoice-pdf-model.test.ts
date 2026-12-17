import { beforeEach, describe, expect, it, vi } from 'vitest';

const tables: Record<string, unknown> = {};
let invoiceCall = 0;
const invoiceRows: unknown[] = [];

function chain(table: string) {
  const handler: ProxyHandler<object> = {
    get(_target, property) {
      if (property === 'maybeSingle' || property === 'single') {
        return () => {
          const data = table === 'invoices' ? invoiceRows[invoiceCall++] : tables[table];
          return Promise.resolve({ data: data ?? null, error: null });
        };
      }
      if (property === 'then') {
        return (resolve: (value: unknown) => void) =>
          resolve({ data: tables[table] ?? [], error: null });
      }
      return () => new Proxy({}, handler);
    },
  };
  return new Proxy({}, handler);
}

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({ from: (table: string) => chain(table) }),
}));
vi.mock('@/lib/repositories/person-type-settings-repository', () => ({
  fetchPersonTypesForTrip: vi.fn().mockResolvedValue([]),
}));
vi.mock('@/lib/email', () => ({}));
vi.mock('@/lib/monitoring/alert', () => ({ sendAlert: vi.fn() }));
vi.mock('@/lib/services/branding/branding-service', () => ({ getOrganizationBranding: vi.fn() }));
vi.mock('@/lib/services/invoice/invoice-service', async () => ({
  buildInvoiceLines: vi
    .fn()
    .mockResolvedValue([
      { description: 'Snapshot regel', quantity: 1, unitPrice: 100, total: 100 },
    ]),
}));

const AMOUNT = 250;

beforeEach(() => {
  invoiceCall = 0;
  invoiceRows.length = 0;
  tables.bookings = {
    id: 'b-1',
    booking_number: 'RIH-1',
    organization_id: 'org-1',
    trip: { trip_name: 'Umrah' },
  };
  tables.organizations = {
    company_name: 'Test Reizen',
    address: 'Straat 1',
    postal_code: '1011 AA',
    city: 'Amsterdam',
  };
  tables.booking_pilgrims = [
    {
      first_name: 'Yassin',
      last_name: 'Bakkali',
      email: 'y@test.nl',
      type: 'main',
      address: 'Kerkstraat 1',
      postal_code: '1011 AA',
      city: 'Amsterdam',
    },
  ];
});

describe('loadInvoicePdfModel', () => {
  it('builds an invoice model with the lines of the invoice builder', async () => {
    invoiceRows.push({
      id: 'i-1',
      booking_id: 'b-1',
      invoice_number: 'F-1',
      type: 'invoice',
      total_amount: AMOUNT,
      created_at: '2026-11-30T10:00:00Z',
      snapshot: null,
      credits_invoice_id: null,
    });
    const { loadInvoicePdfModel } = await import('@/lib/services/invoice/invoice-pdf-model');

    const model = await loadInvoicePdfModel('i-1');

    expect(model).toMatchObject({
      isCreditNote: false,
      invoiceNumber: 'F-1',
      total: AMOUNT,
      bookingNumber: 'RIH-1',
    });
    expect(model.customer.name).toBe('Yassin Bakkali');
    expect(model.lines[0]?.description).toBe('Snapshot regel');
  });

  it('builds a credit note with negative amounts and "Creditering factuur"', async () => {
    invoiceRows.push(
      {
        id: 'c-1',
        booking_id: 'b-1',
        invoice_number: 'C-1',
        type: 'credit_note',
        total_amount: AMOUNT,
        created_at: '2026-11-30T10:00:00Z',
        snapshot: null,
        credits_invoice_id: 'i-1',
      },
      { invoice_number: 'F-1' },
    );
    const { loadInvoicePdfModel } = await import('@/lib/services/invoice/invoice-pdf-model');

    const model = await loadInvoicePdfModel('c-1');

    expect(model.isCreditNote).toBe(true);
    expect(model.total).toBe(-AMOUNT);
    expect(model.lines).toEqual([
      { description: 'Creditering factuur F-1', quantity: 1, unitPrice: -AMOUNT, total: -AMOUNT },
    ]);
  });

  it('#650: a credit note with kept costs shows them as a line, like the app', async () => {
    const KEPT = 50;
    invoiceRows.push(
      {
        id: 'c-2',
        booking_id: 'b-1',
        invoice_number: 'C-2',
        type: 'credit_note',
        total_amount: AMOUNT,
        correction_amount: KEPT,
        created_at: '2026-11-30T10:00:00Z',
        snapshot: null,
        credits_invoice_id: 'i-1',
      },
      { invoice_number: 'F-1' },
    );
    const { loadInvoicePdfModel } = await import('@/lib/services/invoice/invoice-pdf-model');

    const model = await loadInvoicePdfModel('c-2');

    expect(model.lines[1]).toEqual({
      description: 'Ingehouden annuleringskosten',
      quantity: 1,
      unitPrice: KEPT,
      total: KEPT,
    });
    expect(model.total).toBe(-(AMOUNT - KEPT));
    expect(model.branding).toEqual({ color: '#b38944', logo: null });
  });

  it('fails clearly when the invoice does not exist', async () => {
    const { loadInvoicePdfModel } = await import('@/lib/services/invoice/invoice-pdf-model');

    await expect(loadInvoicePdfModel('missing')).rejects.toThrow('Factuur niet gevonden');
  });
});
