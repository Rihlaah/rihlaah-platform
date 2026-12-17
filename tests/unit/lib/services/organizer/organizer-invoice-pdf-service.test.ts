import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  OrganizerNotFoundError,
  OrganizerValidationError,
} from '@/lib/services/organizer/organizer-service-errors';

// Card #650 round 3: the app's "PDF downloaden" serves the same server-rendered
// PDF as the mail attachments, only for an invoice of the caller's organization.

const ORG_ID = 'org-1';
const BOOKING_ID = 'bk-1';
const INVOICE_ID = 'inv-1';

const authenticateOrganizerMock = vi.fn();
const renderInvoicePdfMock = vi.fn();
const rows: Record<string, unknown> = {};
const filters: Array<[string, string, unknown]> = [];

vi.mock('@/lib/services/organizer/organizer-auth', () => ({
  authenticateOrganizer: authenticateOrganizerMock,
}));
vi.mock('@/lib/services/invoice/render-invoice-pdf', () => ({
  renderInvoicePdf: renderInvoicePdfMock,
}));
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: (table: string) => {
      const query = {
        select: () => query,
        eq: (column: string, value: unknown) => {
          filters.push([table, column, value]);
          return query;
        },
        maybeSingle: async () => ({ data: rows[table] ?? null, error: null }),
      };
      return query;
    },
  }),
}));

async function loadService() {
  return import('@/lib/services/organizer/organizer-invoice-pdf-service');
}

const input = {
  bookingId: BOOKING_ID,
  invoiceId: INVOICE_ID,
  authHeader: 'Bearer token',
  organizationId: ORG_ID,
};

beforeEach(() => {
  vi.clearAllMocks();
  filters.length = 0;
  rows.bookings = { id: BOOKING_ID };
  rows.invoices = { id: INVOICE_ID };
  authenticateOrganizerMock.mockResolvedValue({ organizationId: ORG_ID });
  renderInvoicePdfMock.mockResolvedValue({
    buffer: Buffer.from('%PDF-'),
    filename: 'factuur-1.pdf',
  });
});

describe('getOrganizerInvoicePdf', () => {
  it("renders the invoice of a booking of the caller's organization", async () => {
    const { getOrganizerInvoicePdf } = await loadService();

    const pdf = await getOrganizerInvoicePdf(input);

    expect(pdf.filename).toBe('factuur-1.pdf');
    expect(renderInvoicePdfMock).toHaveBeenCalledWith(INVOICE_ID);
    expect(filters).toContainEqual(['bookings', 'organization_id', ORG_ID]);
    expect(filters).toContainEqual(['invoices', 'booking_id', BOOKING_ID]);
  });

  it('refuses a booking of another organization without rendering', async () => {
    rows.bookings = null;
    const { getOrganizerInvoicePdf } = await loadService();

    await expect(getOrganizerInvoicePdf(input)).rejects.toBeInstanceOf(OrganizerNotFoundError);
    expect(renderInvoicePdfMock).not.toHaveBeenCalled();
  });

  it('refuses an invoice that does not belong to the booking', async () => {
    rows.invoices = null;
    const { getOrganizerInvoicePdf } = await loadService();

    await expect(getOrganizerInvoicePdf(input)).rejects.toBeInstanceOf(OrganizerNotFoundError);
    expect(renderInvoicePdfMock).not.toHaveBeenCalled();
  });

  it('asks for both ids before authenticating', async () => {
    const { getOrganizerInvoicePdf } = await loadService();

    await expect(getOrganizerInvoicePdf({ ...input, invoiceId: '' })).rejects.toBeInstanceOf(
      OrganizerValidationError,
    );
    expect(authenticateOrganizerMock).not.toHaveBeenCalled();
  });
});
