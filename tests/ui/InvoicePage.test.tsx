import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../stubs/intl-wrapper';

import InvoicePage from '@/app/dashboard/organisator/boekingen/[id]/invoice/page';

// Card #192: "Cannot read properties of null (reading 'map')" on the
// organizer invoice page. Root cause - `extras_selection` is a nullable
// jsonb column (NULL when a booking has no extras), and the page called
// `.map()` on it unconditionally. This test drives the page through a
// mocked API response shaped exactly like the one that crashed in
// production (`booking.extras_selection: null`) and asserts the invoice
// renders instead of throwing.

const BOOKING_ID = 'bk-1';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => `/dashboard/organisator/boekingen/${BOOKING_ID}/invoice`,
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({ id: BOOKING_ID }),
}));

vi.mock('@/hooks/useDashboardGuard', () => ({
  useDashboardGuard: () => undefined,
}));

vi.mock('@/components/layout/OrganizerHeader', () => ({
  default: () => <div data-testid="organizer-header-stub" />,
}));

vi.mock('@/lib/actions/invoice', () => ({
  emailInvoiceToCustomer: vi.fn(),
}));

const getSessionMock = vi.fn();
vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    auth: {
      getSession: (...args: unknown[]) => getSessionMock(...args),
    },
  },
}));

vi.mock('@/lib/storage/organization-storage', () => ({
  getCurrentOrganizationId: () => null,
}));

// Mirrors the exact shape organizer-invoice-service.ts used to return
// before the fix - a booking with no extras purchased has `extras_selection`
// as SQL NULL, not `[]`.
const invoiceApiPayload = {
  invoice: {
    id: 'inv-1',
    invoice_number: 'INV-0001',
    type: 'invoice',
    total_amount: 500,
    correction_amount: null,
    invoice_date: '15-01-2026',
    created_at: '2026-01-15T00:00:00.000Z',
    updated_at: '2026-01-15T00:00:00.000Z',
  },
  booking: {
    id: BOOKING_ID,
    booking_number: 'BK-0001',
    total_amount: 500,
    room_selection: [{ room_type_label: 'Standaard', quantity: 1, unit_price_per_person: 500 }],
    extras_selection: null,
    discount_amount: null,
    discount_code_id: null,
    created_at: '2026-01-01T00:00:00.000Z',
    booking_pilgrims: [
      { id: 'p-1', person_type_label: 'Volwassenen', preferred_roomtype: 'Standaard' },
    ],
  },
  customer: {
    first_name: 'Ahmed',
    last_name: 'Yilmaz',
    email: 'ahmed@example.com',
    phone: '0600000000',
    address: 'Straat 1',
    postal_code: '1000AA',
    city: 'Amsterdam',
  },
  organization: {
    id: 'org-1',
    company_name: 'Test Reisbureau',
    address: 'Bedrijfsstraat 1',
    postal_code: '2000BB',
    city: 'Rotterdam',
    phone: '0100000000',
    email: 'info@test.nl',
    coc_number: '12345678',
    vat_number: 'NL123456789B01',
    bankrekening: 'NL00BANK0123456789',
  },
  branding: { logo_url: null, button_color: '#123456' },
  amounts: { total: 500 },
  trip: { id: 'trip-1', trip_name: 'Umrah Reis' },
  discount_code_name: null,
  invoice_date: '15-01-2026',
  original_invoice_number: null,
};

beforeEach(() => {
  getSessionMock
    .mockReset()
    .mockResolvedValue({ data: { session: { access_token: 'test-token' } } });
  global.fetch = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => invoiceApiPayload,
  }) as unknown as typeof fetch;
});

const wrapper = await intlWrapper('nl');

describe('TC-BUG-192: invoice page renders when extras_selection is null', () => {
  it('renders the invoice content instead of throwing', async () => {
    render(<InvoicePage />, { wrapper });

    expect(await screen.findByText('Factuurnr INV-0001')).toBeInTheDocument();
    expect(screen.getByText('Test Reisbureau')).toBeInTheDocument();
    expect(screen.getByText('Ahmed Yilmaz')).toBeInTheDocument();
    // The pilgrim-derived product line still renders correctly.
    expect(screen.getByText('Volwassene - Standaard')).toBeInTheDocument();
    // Never surfaces the generic error-boundary fallback for this page.
    expect(screen.queryByText('Er is iets misgegaan')).not.toBeInTheDocument();
  });

  it('still exposes working download/print/email actions', async () => {
    render(<InvoicePage />, { wrapper });

    await screen.findByText('Factuurnr INV-0001');

    expect(screen.getByRole('button', { name: /download pdf/i })).toBeEnabled();
    expect(screen.getByRole('button', { name: /print/i })).toBeEnabled();
    expect(screen.getByRole('button', { name: /verstuur naar klant/i })).toBeEnabled();
  });
});

// Card #240 P3: an organiser looking at a booking with a fixed-price person
// type (e.g. "Kinderen zonder bed") must see that fixed line on the invoice
// page, driven by the real `person_types` the route now returns — never
// DEFAULT_PERSON_TYPES.
describe('Card #240 P3: invoice page renders fixed lines from person_types', () => {
  it('shows a fixed-price line for a roomless person type with a fixed rule', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        ...invoiceApiPayload,
        booking: {
          ...invoiceApiPayload.booking,
          booking_pilgrims: [
            { id: 'p-1', person_type_label: 'Volwassenen', preferred_roomtype: 'Standaard' },
            { id: 'p-2', person_type_label: 'Kinderen zonder bed', preferred_roomtype: null },
          ],
        },
        person_types: [
          {
            name: 'Volwassenen',
            price_rule: { kind: 'none' },
            room_places: 1,
            label_singular: 'Volwassene',
          },
          {
            name: 'Kinderen zonder bed',
            price_rule: { kind: 'fixed', amount: 1375 },
            room_places: 0,
          },
        ],
      }),
    }) as unknown as typeof fetch;

    render(<InvoicePage />, { wrapper });

    expect(await screen.findByText('Factuurnr INV-0001')).toBeInTheDocument();
    expect(screen.getByText('Volwassene - Standaard')).toBeInTheDocument();
    expect(screen.getByText('Kinderen zonder bed')).toBeInTheDocument();
  });
});

// Card #634: an invoice with a frozen snapshot renders the lines the server
// built from it (rooms, extras with different prices, the amendment fee).
describe('Card #634: invoice page renders snapshot lines', () => {
  it('shows the snapshot lines instead of deriving them from the live booking', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        ...invoiceApiPayload,
        amounts: { total: 3240 },
        lines: [
          { description: 'Volwassene - Standaard', quantity: 2, unitPrice: 1925, total: 3850 },
          { description: 'Rolstoel', quantity: 1, unitPrice: 100, total: 100 },
          { description: 'Rolstoel', quantity: 1, unitPrice: 120, total: 120 },
          { description: 'Wijzigingskosten', quantity: 1, unitPrice: 90, total: 90 },
        ],
      }),
    }) as unknown as typeof fetch;

    render(<InvoicePage />, { wrapper });

    expect(await screen.findByText('Factuurnr INV-0001')).toBeInTheDocument();
    expect(screen.getByText('Volwassene - Standaard')).toBeInTheDocument();
    expect(screen.getAllByText('Rolstoel')).toHaveLength(2);
    expect(screen.getByText('Wijzigingskosten')).toBeInTheDocument();
  });
});

// Card #650 round 3: "PDF downloaden" and "Printen" use the server-rendered PDF,
// the same file the invoice mails attach, instead of a screenshot of the page.
describe('Card #650: the invoice PDF comes from the server', () => {
  const pdfBlob = new Blob(['%PDF-'], { type: 'application/pdf' });
  const pdfUrl = `/api/organizer/bookings/${BOOKING_ID}/invoices/inv-1/pdf`;

  function mockInvoiceAndPdf() {
    const fetchMock = vi.fn(async (url: string) =>
      url === pdfUrl
        ? {
            ok: true,
            headers: new Headers({
              'content-disposition': 'attachment; filename="factuur-INV-0001.pdf"',
            }),
            blob: async () => pdfBlob,
          }
        : { ok: true, json: async () => invoiceApiPayload },
    );
    global.fetch = fetchMock as unknown as typeof fetch;
    URL.createObjectURL = vi.fn(() => 'blob:invoice-pdf');
    URL.revokeObjectURL = vi.fn();
    return fetchMock;
  }

  it('downloads the PDF the server renders for this invoice', async () => {
    const fetchMock = mockInvoiceAndPdf();
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    render(<InvoicePage />, { wrapper });
    await screen.findByText('Factuurnr INV-0001');

    fireEvent.click(screen.getByRole('button', { name: /download pdf/i }));

    await waitFor(() => expect(clickSpy).toHaveBeenCalled());
    expect(fetchMock).toHaveBeenCalledWith(
      pdfUrl,
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: 'Bearer test-token' }),
      }),
    );
    expect(URL.createObjectURL).toHaveBeenCalledWith(pdfBlob);
    const anchor = clickSpy.mock.contexts[0] as HTMLAnchorElement;
    expect(anchor.download).toBe('factuur-INV-0001.pdf');
    clickSpy.mockRestore();
  });

  it('opens the server PDF for printing', async () => {
    mockInvoiceAndPdf();
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    render(<InvoicePage />, { wrapper });
    await screen.findByText('Factuurnr INV-0001');

    fireEvent.click(screen.getByRole('button', { name: /print/i }));

    await waitFor(() => expect(openSpy).toHaveBeenCalledWith('blob:invoice-pdf', '_blank'));
    openSpy.mockRestore();
  });
});

// Card #754: the page names the trip like the PDF does. The server sends the name frozen on the
// invoice, so an old invoice keeps the old trip after the booking moved.
describe('Card #754: the invoice page names the trip', () => {
  it('shows the trip under the booking number', async () => {
    render(<InvoicePage />, { wrapper });

    const bookingNumber = await screen.findByText('Boekingnr BK-0001');
    expect(bookingNumber.nextElementSibling).toHaveTextContent('Reis Umrah Reis');
  });

  it('has no trip line when the trip is unknown', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ ...invoiceApiPayload, trip: null }),
    }) as unknown as typeof fetch;
    render(<InvoicePage />, { wrapper });

    const bookingNumber = await screen.findByText('Boekingnr BK-0001');
    expect(bookingNumber.nextElementSibling).toBeNull();
  });
});
