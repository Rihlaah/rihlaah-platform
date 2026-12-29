import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

// A missing organization phone or e-mail must never surface as a literal
// "[organization.phone]" in the page (card #396).

vi.mock('next/font/google', () => ({
  Roboto: () => ({ className: 'roboto-mock', variable: '--font-roboto' }),
}));
vi.mock('@/components/booking/templates/TemplateRegistry', () => ({
  resolveCustomCancelTemplate: () => null,
}));
vi.mock('@/components/public/PublicPageLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

const { BasicCancelContent } = await import('@/app/(public)/booking/cancel/BookingCancelPage');
const { default: CancelledBookingContent } =
  await import('@/components/booking/CancelledBookingContent');

const { intlWrapper } = await import('../../../stubs/intl-wrapper');

const wrapper = await intlWrapper('nl');

type CancelData = Parameters<typeof BasicCancelContent>[0]['data'];

function cancelData(contact: { email: string | null; phone: string | null }): CancelData {
  return {
    booking: {
      id: 'bk-1',
      booking_number: 'BK-1',
      organization_id: 'org-1',
      trip_id: 'trip-1',
      booking_status: 'pending',
      payment_status: 'unpaid',
      payment_method: 'full',
      payment_provider: null,
      pilgrims_count: 1,
      total_amount: 100,
      deposit_amount: null,
      room_selection: null,
    },
    trip: {
      id: 'trip-1',
      slug: 'umrah',
      trip_name: 'Umrah',
      organization_id: 'org-1',
      start_date: '2027-01-01',
      end_date: '2027-01-08',
    },
    organization: { id: 'org-1', company_name: 'Demo', slug: 'demo', website: null, ...contact },
    orgSettings: null,
    tripSettings: null,
    processorSettings: null,
  };
}

describe('contact sentence without placeholders', () => {
  it('cancel page without phone keeps the e-mail and drops the phone', () => {
    const { container } = render(
      <BasicCancelContent data={cancelData({ email: 'info@demo.nl', phone: null })} />,
      { wrapper },
    );
    expect(container.textContent).toContain('mailen op info@demo.nl');
    expect(container.textContent).not.toContain('bellen op');
    expect(container.textContent).not.toMatch(/\[organization\./);
  });

  it('cancel page without any contact data drops the whole sentence', () => {
    const { container } = render(
      <BasicCancelContent data={cancelData({ email: null, phone: null })} />,
      { wrapper },
    );
    expect(container.textContent).not.toContain('Hulp nodig?');
    expect(container.textContent).not.toMatch(/\[organization\./);
  });

  it('cancelled booking page without phone shows no phone sentence', () => {
    const { container } = render(
      <CancelledBookingContent
        organizationEmail="info@demo.nl"
        organizationPhone={null}
        secondaryColor="#ffffff"
      />,
      { wrapper },
    );
    expect(container.textContent).toContain('mailen op info@demo.nl');
    expect(container.textContent).not.toContain('bellen op');
  });
});
