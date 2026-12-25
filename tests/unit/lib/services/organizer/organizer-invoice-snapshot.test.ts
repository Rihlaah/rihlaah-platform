import { beforeEach, describe, expect, it, vi } from 'vitest';

// Card #634: the organizer invoice view renders from the frozen invoice
// snapshot, uses booking_current_invoice for the default invoice and lists
// every invoice and credit note oldest first.

const ORG_ID = 'org-1';
const BOOKING_ID = 'bk-1';
const ROOM_PRICE = 1925;
const FEE = 90;

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'auth-1' } }, error: null }) },
  }),
}));

type Row = Record<string, unknown>;

let invoiceRows: Row[];
let bookingRow: Row;
let rpcResult: { data: Row | null; error: { message: string } | null } | 'throw';
const rpcMock = vi.fn();

function snapshotFixture(): Row {
  return {
    version: 1,
    booking_number: 'BK-SNAP',
    trip_name: 'Snapshot Reis',
    main_booker: {
      first_name: 'Snap',
      last_name: 'Booker',
      email: 'snap@example.com',
      address: 'Snapstraat 1',
      postal_code: '1111AA',
      city: 'Snapstad',
    },
    room_selection: [{ room_type_label: 'Standaard', unit_price_per_person: ROOM_PRICE }],
    extras_selection: [],
    person_types_snapshot: null,
    pilgrims: [{ person_type_label: 'Volwassenen', preferred_roomtype: 'Standaard' }],
    discount: null,
    extra_lines: [{ description: 'Wijzigingskosten', amount: FEE }],
    amounts: { total_amount: ROOM_PRICE + FEE },
  };
}

function invoiceRow(id: string, fields: Row): Row {
  return {
    id,
    booking_id: BOOKING_ID,
    invoice_number: id.toUpperCase(),
    type: 'invoice',
    total_amount: ROOM_PRICE + FEE,
    correction_amount: null,
    invoice_date: '2026-01-15',
    created_at: '2026-01-15T00:00:00.000Z',
    updated_at: '2026-01-15T00:00:00.000Z',
    snapshot: null,
    credits_invoice_id: null,
    ...fields,
  };
}

function resolveInvoicesSingle(filters: Row) {
  const match = invoiceRows.find(
    (row) =>
      (filters.id === undefined || row.id === filters.id) &&
      (filters.booking_id === undefined || row.booking_id === filters.booking_id) &&
      (filters.type === undefined || row.type === filters.type),
  );
  return { data: match ?? null, error: null };
}

function resolveMaybeSingle(table: string, filters: Row) {
  if (table === 'invoices') {
    return resolveInvoicesSingle(filters);
  }
  const fixtures: Record<string, Row> = {
    organizations: { id: ORG_ID, company_name: 'Test Reisbureau', iban: 'NL00BANK0123456789' },
    organization_booking_settings: { branding_logo_url: null, branding_button_color: '#123456' },
    trips: { id: 'trip-1', trip_name: 'Live Reis' },
  };
  return { data: fixtures[table] ?? null, error: null };
}

const organizerRow = {
  id: 'db-user-1',
  organization_id: ORG_ID,
  role: ['organizer'],
  status: 'active',
  login_app_id: null,
};

function resolveAwait(table: string, filters: Row) {
  if (table === 'users') {
    return { data: [organizerRow], error: null };
  }
  if (table === 'invoices') {
    return {
      data: invoiceRows.filter((row) => row.booking_id === filters.booking_id),
      error: null,
    };
  }
  if (table === 'booking_pilgrims') {
    return {
      data: [
        {
          id: 'p-1',
          type: 'main',
          first_name: 'Live',
          last_name: 'Pilgrim',
          person_type_label: 'Kinderen',
        },
      ],
      error: null,
    };
  }
  return { data: null, error: null };
}

function makeQueryBuilder(table: string) {
  const filters: Row = {};
  const builder: Record<string, unknown> = {};
  for (const method of ['select', 'order', 'limit', 'lt', 'in']) {
    builder[method] = () => builder;
  }
  builder.eq = (column: string, value: unknown) => {
    filters[column] = value;
    return builder;
  };
  builder.single = () => Promise.resolve({ data: bookingRow, error: null });
  builder.maybeSingle = () => Promise.resolve(resolveMaybeSingle(table, filters));
  builder.then = (
    onFulfilled: (value: unknown) => unknown,
    onRejected?: (reason: unknown) => unknown,
  ) => Promise.resolve(resolveAwait(table, filters)).then(onFulfilled, onRejected);
  return builder;
}

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: (table: string) => makeQueryBuilder(table),
    rpc: (name: string, args: unknown) => {
      rpcMock(name, args);
      if (rpcResult === 'throw') {
        throw new Error('rpc is not a function');
      }
      return Promise.resolve(rpcResult);
    },
  }),
}));

function importService() {
  return import('@/lib/services/organizer/organizer-invoice-service');
}

const baseInput = { bookingId: BOOKING_ID, authHeader: 'Bearer t', organizationId: null };

beforeEach(() => {
  rpcMock.mockClear();
  rpcResult = { data: null, error: { message: 'function does not exist' } };
  bookingRow = {
    id: BOOKING_ID,
    booking_number: 'BK-LIVE',
    organization_id: ORG_ID,
    trip_id: 'trip-1',
    total_amount: 999,
    room_selection: [{ room_type_label: 'Standaard', unit_price_per_person: 1 }],
    extras_selection: null,
    discount_amount: null,
    discount_code_id: null,
    created_at: '2026-01-01T00:00:00.000Z',
  };
  invoiceRows = [invoiceRow('inv-1', { snapshot: snapshotFixture() })];
});

describe('getInvoiceData snapshot rendering', () => {
  it('builds lines, customer, booking number and trip from the snapshot', async () => {
    const { getInvoiceData } = await importService();

    const result = await getInvoiceData({ ...baseInput, invoiceId: 'inv-1' });

    expect(result.lines).toEqual([
      {
        description: 'Volwassene - Standaard',
        quantity: 1,
        unitPrice: ROOM_PRICE,
        total: ROOM_PRICE,
      },
      { description: 'Wijzigingskosten', quantity: 1, unitPrice: FEE, total: FEE },
    ]);
    expect(result.booking.booking_number).toBe('BK-SNAP');
    expect(result.customer).toMatchObject({ first_name: 'Snap', address: 'Snapstraat 1' });
    expect(result.trip).toEqual({ id: 'trip-1', trip_name: 'Snapshot Reis' });
  });

  it('renders the same after the live booking rooms and prices change', async () => {
    const { getInvoiceData } = await importService();
    const before = await getInvoiceData({ ...baseInput, invoiceId: 'inv-1' });

    bookingRow = {
      ...bookingRow,
      booking_number: 'BK-CHANGED',
      total_amount: 5,
      room_selection: [{ room_type_label: 'Quad', unit_price_per_person: 7 }],
    };
    const after = await getInvoiceData({ ...baseInput, invoiceId: 'inv-1' });

    expect(after.lines).toEqual(before.lines);
    expect(after.booking.room_selection).toEqual(before.booking.room_selection);
    expect(after.booking.booking_number).toBe('BK-SNAP');
  });

  it('keeps the legacy output (no lines, live booking) when the invoice has no snapshot', async () => {
    invoiceRows = [invoiceRow('inv-1', { snapshot: null })];
    const { getInvoiceData } = await importService();

    const result = await getInvoiceData({ ...baseInput, invoiceId: 'inv-1' });

    expect(result.lines).toBeNull();
    expect(result.booking.booking_number).toBe('BK-LIVE');
    expect(result.customer).toMatchObject({ first_name: 'Live' });
  });

  it('names the credited invoice on a credit note via credits_invoice_id', async () => {
    invoiceRows = [
      invoiceRow('inv-old', { invoice_number: 'F-OLD' }),
      invoiceRow('inv-new', { invoice_number: 'F-NEW' }),
      invoiceRow('cn-1', {
        type: 'credit_note',
        credits_invoice_id: 'inv-old',
        total_amount: -ROOM_PRICE,
      }),
    ];
    const { getInvoiceData } = await importService();

    const result = await getInvoiceData({ ...baseInput, invoiceId: 'cn-1' });

    expect(result.original_invoice_number).toBe('F-OLD');
    expect(result.lines).toBeNull();
  });
});

describe('getInvoiceData default invoice', () => {
  it('uses booking_current_invoice when it answers', async () => {
    invoiceRows = [invoiceRow('inv-1', {}), invoiceRow('inv-2', { invoice_number: 'F-2' })];
    rpcResult = { data: invoiceRows[1], error: null };
    const { getInvoiceData } = await importService();

    const result = await getInvoiceData(baseInput);

    expect(rpcMock).toHaveBeenCalledWith('booking_current_invoice', { p_booking_id: BOOKING_ID });
    expect(result.invoice.invoice_number).toBe('F-2');
  });

  it.each([
    ['returns an error', { data: null, error: { message: 'missing' } }],
    ['throws', 'throw' as const],
  ])('falls back to the old query when the rpc %s', async (_label, outcome) => {
    rpcResult = outcome;
    const { getInvoiceData } = await importService();

    const result = await getInvoiceData(baseInput);

    expect(result.invoice.invoice_number).toBe('INV-1');
  });
});

describe('listInvoices', () => {
  it('lists 3 invoices and 2 credit notes oldest first with is_current and labels data', async () => {
    invoiceRows = [
      invoiceRow('inv-3', { created_at: '2026-03-01T00:00:00.000Z', invoice_number: 'F-3' }),
      invoiceRow('cn-2', {
        type: 'credit_note',
        credits_invoice_id: 'inv-2',
        created_at: '2026-03-01T00:00:00.000Z',
        invoice_number: 'C-2',
      }),
      invoiceRow('inv-1', { created_at: '2026-01-01T00:00:00.000Z', invoice_number: 'F-1' }),
      invoiceRow('cn-1', {
        type: 'credit_note',
        credits_invoice_id: 'inv-1',
        created_at: '2026-02-01T00:00:00.000Z',
        invoice_number: 'C-1',
      }),
      invoiceRow('inv-2', { created_at: '2026-02-01T00:00:00.000Z', invoice_number: 'F-2' }),
    ];
    const { listInvoices } = await importService();

    const list = await listInvoices(baseInput);

    expect(list.map((item) => item.invoice_number)).toEqual(['F-1', 'C-1', 'F-2', 'C-2', 'F-3']);
    expect(list.filter((item) => item.is_current).map((item) => item.invoice_number)).toEqual([
      'F-3',
    ]);
    expect(list[1]).toMatchObject({ credits_invoice_id: 'inv-1', total_amount: ROOM_PRICE + FEE });
  });

  it('marks no invoice current when every invoice is credited', async () => {
    invoiceRows = [
      invoiceRow('inv-1', {}),
      invoiceRow('cn-1', {
        type: 'credit_note',
        credits_invoice_id: 'inv-1',
        created_at: '2026-02-01T00:00:00.000Z',
      }),
    ];
    const { listInvoices } = await importService();

    const list = await listInvoices(baseInput);

    expect(list.some((item) => item.is_current)).toBe(false);
  });
});
