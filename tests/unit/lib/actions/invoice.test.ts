import { beforeEach, describe, expect, it, vi } from 'vitest';

// Card #650 round 3: "Verstuur naar klant" is a server action, so a public
// POST endpoint. Only an organizer of the booking's organization (or an admin
// acting through a grant for it) may make the platform mail an invoice.

const ORG_ID = 'org-1';
const OTHER_ORG_ID = 'org-2';
const BOOKING_ID = 'bk-1';
const INVOICE_ID = 'inv-1';
const AUTH_USER_ID = 'auth-1';
const NO_ACCESS_NL = 'Je hebt geen toegang tot deze factuur.';

type Row = Record<string, unknown>;

const tables: Record<string, Row[]> = {};
let signedInUser: { id: string } | null;
const resolveActingContextMock = vi.fn();
const isAccountAllowedOnPlatformMock = vi.fn();
const emailInvoiceServiceMock = vi.fn();
const emailInvoiceLegacyServiceMock = vi.fn();
const renderInvoicePdfMock = vi.fn();

vi.mock('@/lib/i18n/server/request-app-locale', () => ({
  resolveRequestAppLocale: vi.fn(async () => 'nl'),
}));
vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: async () => ({ data: { user: signedInUser }, error: null }) },
  }),
}));
vi.mock('@/lib/auth/acting-context', () => ({
  resolveActingContext: resolveActingContextMock,
}));
vi.mock('@/lib/auth/platform-access-server', () => ({
  isAccountAllowedOnPlatform: isAccountAllowedOnPlatformMock,
}));
vi.mock('@/lib/services/invoice/invoice-service', () => ({
  emailInvoiceToCustomer: emailInvoiceServiceMock,
  emailInvoiceToCustomerLegacy: emailInvoiceLegacyServiceMock,
}));
vi.mock('@/lib/services/invoice/render-invoice-pdf', () => ({
  renderInvoicePdf: renderInvoicePdfMock,
}));
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: (table: string) => {
      const filters: Array<[string, unknown]> = [];
      const matches = () =>
        (tables[table] ?? []).filter((row) =>
          filters.every(([column, value]) => row[column] === value),
        );
      const query = {
        select: () => query,
        eq: (column: string, value: unknown) => {
          filters.push([column, value]);
          return query;
        },
        maybeSingle: async () => ({ data: matches()[0] ?? null, error: null }),
      };
      return query;
    },
  }),
}));

async function loadActions() {
  return import('@/lib/actions/invoice');
}

function expectNothingSent() {
  expect(emailInvoiceServiceMock).not.toHaveBeenCalled();
  expect(renderInvoicePdfMock).not.toHaveBeenCalled();
}

beforeEach(() => {
  vi.clearAllMocks();
  signedInUser = { id: AUTH_USER_ID };
  tables.users = [
    {
      id: 'user-1',
      auth_user_id: AUTH_USER_ID,
      organization_id: ORG_ID,
      role: ['organizer'],
      login_app_id: null,
      status: 'active',
    },
  ];
  tables.bookings = [{ id: BOOKING_ID, organization_id: ORG_ID }];
  tables.invoices = [{ id: INVOICE_ID, booking_id: BOOKING_ID }];
  resolveActingContextMock.mockResolvedValue({ kind: 'organizer', roles: ['organizer'] });
  isAccountAllowedOnPlatformMock.mockResolvedValue(true);
  emailInvoiceServiceMock.mockResolvedValue({ success: true, message: 'sent' });
  emailInvoiceLegacyServiceMock.mockResolvedValue({ success: true, message: 'sent' });
});

describe('emailInvoiceToCustomer action', () => {
  it("mails the invoice for an organizer of the booking's organization", async () => {
    const { emailInvoiceToCustomer } = await loadActions();

    const result = await emailInvoiceToCustomer(BOOKING_ID, INVOICE_ID, ORG_ID);

    expect(result).toEqual({ success: true, message: 'sent' });
    expect(emailInvoiceServiceMock).toHaveBeenCalledWith(
      expect.objectContaining({ bookingId: BOOKING_ID, invoiceId: INVOICE_ID }),
    );
  });

  it('refuses a caller without a session and sends nothing', async () => {
    signedInUser = null;
    const { emailInvoiceToCustomer } = await loadActions();

    const result = await emailInvoiceToCustomer(BOOKING_ID, INVOICE_ID, ORG_ID);

    expect(result).toEqual({ success: false, message: NO_ACCESS_NL });
    expectNothingSent();
  });

  it('refuses a call without an organization', async () => {
    const { emailInvoiceToCustomer } = await loadActions();

    const result = await emailInvoiceToCustomer(BOOKING_ID, INVOICE_ID, null);

    expect(result).toEqual({ success: false, message: NO_ACCESS_NL });
    expectNothingSent();
  });

  it('refuses an organizer of another organization', async () => {
    const { emailInvoiceToCustomer } = await loadActions();

    const result = await emailInvoiceToCustomer(BOOKING_ID, INVOICE_ID, OTHER_ORG_ID);

    expect(result).toEqual({ success: false, message: NO_ACCESS_NL });
    expectNothingSent();
  });

  it("refuses a booking outside the caller's organization", async () => {
    tables.bookings = [{ id: BOOKING_ID, organization_id: OTHER_ORG_ID }];
    const { emailInvoiceToCustomer } = await loadActions();

    const result = await emailInvoiceToCustomer(BOOKING_ID, INVOICE_ID, ORG_ID);

    expect(result).toEqual({ success: false, message: NO_ACCESS_NL });
    expectNothingSent();
  });

  it('refuses an invoice of another booking', async () => {
    tables.invoices = [{ id: INVOICE_ID, booking_id: 'bk-other' }];
    const { emailInvoiceToCustomer } = await loadActions();

    const result = await emailInvoiceToCustomer(BOOKING_ID, INVOICE_ID, ORG_ID);

    expect(result).toEqual({ success: false, message: NO_ACCESS_NL });
    expectNothingSent();
  });

  it('refuses an account without platform access', async () => {
    isAccountAllowedOnPlatformMock.mockResolvedValue(false);
    const { emailInvoiceToCustomer } = await loadActions();

    const result = await emailInvoiceToCustomer(BOOKING_ID, INVOICE_ID, ORG_ID);

    expect(result).toEqual({ success: false, message: NO_ACCESS_NL });
    expectNothingSent();
  });

  it('allows an admin acting through a grant for that organization', async () => {
    tables.users = [];
    resolveActingContextMock.mockResolvedValue({
      kind: 'admin-as-org',
      organizationId: ORG_ID,
      adminUserId: 'admin-1',
    });
    const { emailInvoiceToCustomer } = await loadActions();

    const result = await emailInvoiceToCustomer(BOOKING_ID, INVOICE_ID, ORG_ID);

    expect(result.success).toBe(true);
    expect(emailInvoiceServiceMock).toHaveBeenCalled();
  });

  it('refuses an admin whose grant covers another organization', async () => {
    tables.users = [];
    resolveActingContextMock.mockResolvedValue({
      kind: 'admin-as-org',
      organizationId: OTHER_ORG_ID,
      adminUserId: 'admin-1',
    });
    const { emailInvoiceToCustomer } = await loadActions();

    const result = await emailInvoiceToCustomer(BOOKING_ID, INVOICE_ID, ORG_ID);

    expect(result).toEqual({ success: false, message: NO_ACCESS_NL });
    expectNothingSent();
  });
});

describe('emailInvoiceToCustomerLegacy action', () => {
  it('refuses a caller without a session and sends nothing', async () => {
    signedInUser = null;
    const { emailInvoiceToCustomerLegacy } = await loadActions();

    const result = await emailInvoiceToCustomerLegacy({
      bookingId: BOOKING_ID,
      invoiceId: INVOICE_ID,
      pdfBase64: 'cGRm',
      organizationId: ORG_ID,
    });

    expect(result).toEqual({ success: false, message: NO_ACCESS_NL });
    expect(emailInvoiceLegacyServiceMock).not.toHaveBeenCalled();
  });

  it("mails the invoice for an organizer of the booking's organization", async () => {
    const { emailInvoiceToCustomerLegacy } = await loadActions();

    const result = await emailInvoiceToCustomerLegacy({
      bookingId: BOOKING_ID,
      invoiceId: INVOICE_ID,
      pdfBase64: 'cGRm',
      organizationId: ORG_ID,
    });

    expect(result.success).toBe(true);
    expect(emailInvoiceLegacyServiceMock).toHaveBeenCalled();
  });
});
