import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { translatorFor } from '@/lib/i18n/server/translator';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type { ResultLanguage } from '@/lib/utils/booking-result-language';

// Card #703: the success and cancel pages of the default booking template in
// English and Arabic. Dutch is covered by the existing result page tests.

vi.mock('next/font/google', () => ({
  Roboto: () => ({ className: 'roboto-mock', variable: '--font-roboto' }),
}));
vi.mock('@/lib/supabase/client', () => ({ supabase: {} }));
vi.mock('@/components/booking/templates/TemplateRegistry', () => ({
  resolveCustomSuccessTemplate: () => null,
  resolveCustomCancelTemplate: () => null,
}));
vi.mock('@/components/public/PublicPageLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

const { SuccessContent, buildSuccessViewProps } =
  await import('@/app/(public)/booking/success/BookingSuccessPage');
const { BasicCancelContent } = await import('@/app/(public)/booking/cancel/BookingCancelPage');

async function languageOf(locale: EnabledLocale): Promise<ResultLanguage> {
  return { locale, translate: await translatorFor(locale, 'public') };
}

type SuccessData = Parameters<typeof buildSuccessViewProps>[0];

function successData(overrides: Partial<SuccessData['booking']> = {}): SuccessData {
  return {
    booking: {
      id: 'bk-1',
      booking_number: 'BK-2026-1',
      organization_id: 'org-1',
      trip_id: 'trip-1',
      pilgrims_count: 2,
      total_amount: 3000,
      deposit_amount: null,
      payment_method: 'full',
      payment_provider: 'ideal',
      payment_status: 'paid',
      booking_status: 'confirmed',
      ...overrides,
    },
    trip: {
      id: 'trip-1',
      trip_name: 'Umrah winter',
      start_date: '2026-12-05',
      end_date: '2026-12-19',
      slug: 'umrah-winter',
    },
    organization: {
      id: 'org-1',
      company_name: 'Travel Co',
      email: 'info@travel.test',
      phone: '0600000000',
      slug: 'travel-co',
    },
    orgSettings: null,
    analyticsConfig: {} as SuccessData['analyticsConfig'],
    faviconUrl: null,
    cspNonce: undefined,
    travelersCount: 2,
    balance: { balance: 0, net_paid: 3000 } as SuccessData['balance'],
  };
}

async function renderSuccess(locale: EnabledLocale, method?: string) {
  const cashBooking =
    method === 'cash'
      ? { payment_provider: 'cash', payment_method: 'cash', payment_status: 'unpaid' }
      : {};
  const props = buildSuccessViewProps(successData(cashBooking), method, await languageOf(locale));
  return render(
    <SuccessContent
      booking={props.booking}
      travelersCount={props.travelersCount}
      isCashBooking={props.resultState === 'cash_received'}
      tripName={props.tripName}
      dateRange={props.dateRange}
      displayPaymentMethod={props.displayPaymentMethod}
      paidAmount={props.paidAmount}
      outstandingAmount={props.outstandingAmount}
      organizationEmail={props.organizationEmail}
      organizationPhone={props.organizationPhone}
      returnLink={props.returnLink}
      secondaryColor="#fff"
      backgroundColor="#eee"
    />,
    { wrapper: await intlWrapper(locale) },
  );
}

describe('the success page in English', () => {
  it('thanks the visitor and lists the booking overview in English', async () => {
    await renderSuccess('en');
    expect(
      screen.getByRole('heading', {
        name: 'Thank you! Your booking has been completed successfully.',
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Booking overview' })).toBeInTheDocument();
    expect(screen.getByText('5 December 2026 to 19 December 2026')).toBeInTheDocument();
    expect(screen.getAllByText('€3,000.00').length).toBeGreaterThan(0);
    expect(screen.getByText('iDEAL')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to trip information' })).toHaveAttribute(
      'href',
      '/book/travel-co/umrah-winter',
    );
  });

  it('says a cash booking is not paid yet', async () => {
    await renderSuccess('en', 'cash');
    expect(screen.getByText(/You pay cash at the office/)).toBeInTheDocument();
    expect(screen.getByText('Pay cash at the office')).toBeInTheDocument();
  });

  it('links the organisation e-mail address left to right', async () => {
    await renderSuccess('en');
    expect(screen.getAllByRole('link', { name: 'info@travel.test' })[0]).toHaveAttribute(
      'dir',
      'ltr',
    );
  });
});

describe('the success page in Arabic', () => {
  it('writes the headline, rows and dates in Arabic with Western digits', async () => {
    const { container } = await renderSuccess('ar');
    expect(
      screen.getByRole('heading', { name: 'شكرا لك! تم إتمام حجزك بنجاح.' }),
    ).toBeInTheDocument();
    expect(screen.getByText('رقم الحجز:')).toBeInTheDocument();
    expect(container.textContent).toContain('من 5 ديسمبر 2026 إلى 19 ديسمبر 2026');
    expect(container.textContent).not.toMatch(/[٠-٩]/);
    expect(screen.getByRole('link', { name: 'العودة إلى معلومات الرحلة' })).toBeInTheDocument();
  });

  it('keeps the booking number and the trip name as stored', async () => {
    await renderSuccess('ar');
    expect(screen.getByText('Umrah winter')).toHaveAttribute('dir', 'auto');
    expect(screen.getByText('⁨BK-2026-1⁩')).toHaveAttribute('dir', 'ltr');
  });
});

describe('the Dutch default of the success view props', () => {
  it('writes the date range and payment method in Dutch without a language', () => {
    const props = buildSuccessViewProps(successData());
    expect(props.dateRange).toBe('5 december 2026 t/m 19 december 2026');
    expect(props.displayPaymentMethod).toBe('iDEAL');
    expect(buildSuccessViewProps(successData(), 'cash').displayPaymentMethod).toBe(
      'Contant betalen op kantoor',
    );
  });
});

type CancelData = Parameters<typeof BasicCancelContent>[0]['data'];

function cancelData(): CancelData {
  const base = successData();
  return {
    booking: {
      id: 'bk-1',
      booking_number: 'BK-2026-1',
      organization_id: 'org-1',
      trip_id: 'trip-1',
      booking_status: 'pending',
      payment_status: 'unpaid',
      payment_method: 'full',
      payment_provider: 'ideal',
      pilgrims_count: 2,
      total_amount: 3000,
      deposit_amount: null,
      room_selection: null,
    },
    trip: {
      id: 'trip-1',
      slug: 'umrah-winter',
      trip_name: 'Umrah winter',
      organization_id: 'org-1',
      start_date: '2027-12-05',
      end_date: '2027-12-19',
    },
    organization: { ...base.organization, website: null },
    orgSettings: null,
    tripSettings: { payment_providers: { ideal: true } },
    processorSettings: null,
  };
}

describe('the cancel page', () => {
  it('words the failed payment and the retry form in English', async () => {
    render(<BasicCancelContent data={cancelData()} />, { wrapper: await intlWrapper('en') });
    expect(screen.getByRole('heading', { name: 'Payment failed' })).toBeInTheDocument();
    expect(
      screen.getByText('Please try again. Your booking has not been completed yet.'),
    ).toBeInTheDocument();
    expect(screen.getByText('not guaranteed yet').tagName).toBe('STRONG');
    expect(screen.getByRole('button', { name: 'Pay again' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to trip information' })).toBeInTheDocument();
  });

  it('words the failed payment, the amount and the contact line in Arabic', async () => {
    const { container } = render(<BasicCancelContent data={cancelData()} />, {
      wrapper: await intlWrapper('ar'),
    });
    expect(screen.getByRole('heading', { name: 'لم تنجح عملية الدفع' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'إعادة الدفع' })).toBeInTheDocument();
    expect(container.textContent).toContain('3,000.00');
    expect(container.textContent).not.toMatch(/[٠-٩]/);
    expect(screen.getByText('info@travel.test')).toHaveAttribute('dir', 'ltr');
  });
});
