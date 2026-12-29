import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../../stubs/intl-wrapper';

import InvoicePage from '@/app/dashboard/organisator/boekingen/[id]/invoice/page';

// Card #703: the invoice page chrome (actions, back link) follows the language;
// the invoice paper itself is a fixed-format Dutch document (VAT scheme text,
// KvK, BTW) and is never translated.

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useParams: () => ({ id: 'bk-1' }),
}));
vi.mock('@/hooks/useDashboardGuard', () => ({ useDashboardGuard: () => undefined }));
vi.mock('@/components/layout/OrganizerHeader', () => ({ default: () => null }));
vi.mock('@/lib/actions/invoice', () => ({ emailInvoiceToCustomer: vi.fn() }));
vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    auth: { getSession: async () => ({ data: { session: { access_token: 'token' } } }) },
  },
}));
vi.mock('@/lib/storage/organization-storage', () => ({ getCurrentOrganizationId: () => null }));

const PAYLOAD = {
  invoice: {
    id: 'inv-1',
    invoice_number: 'INV-0001',
    type: 'invoice',
    total_amount: 500,
    correction_amount: null,
  },
  booking: {
    id: 'bk-1',
    booking_number: 'BK-0001',
    total_amount: 500,
    room_selection: [{ room_type_label: 'Standaard', quantity: 1, unit_price_per_person: 500 }],
    extras_selection: null,
    discount_amount: null,
    booking_pilgrims: [],
  },
  customer: { first_name: 'Ahmed', last_name: 'Yilmaz', email: null },
  organization: { id: 'org-1', company_name: 'Test Reisbureau', email: 'info@test.nl' },
  branding: { logo_url: null, button_color: '#123456' },
  amounts: { total: 500 },
  trip: { trip_name: 'Umrah Reis' },
  discount_code_name: null,
  invoice_date: '15-01-2026',
  original_invoice_number: null,
};

beforeEach(() => {
  global.fetch = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => PAYLOAD,
  }) as unknown as typeof fetch;
});

describe('invoice page chrome', () => {
  it.each([
    ['en', 'Actions', 'Back to booking', 'Send to customer'],
    ['ar', 'الإجراءات', 'العودة إلى الحجز', 'إرسال إلى العميل'],
  ] as const)(
    'shows the %s actions and keeps the paper Dutch',
    async (locale, actions, back, send) => {
      render(<InvoicePage />, { wrapper: await intlWrapper(locale) });

      expect(await screen.findByText('Factuurnr INV-0001')).toBeInTheDocument();
      expect(screen.getByText(actions)).toBeInTheDocument();
      expect(screen.getByText(back)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: send })).toBeDisabled();
      expect(screen.getByText('Totaalprijs')).toBeInTheDocument();
    },
  );
});
