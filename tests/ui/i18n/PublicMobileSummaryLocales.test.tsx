import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import MobileBookingHeader from '@/components/booking/MobileBookingHeader';
import MobileSummaryStep, {
  type MobileSummaryStepProps,
} from '@/components/booking/MobileSummaryStep';

import { intlWrapper } from '../../stubs/intl-wrapper';

// Card #703: the mobile header and the details step of the default booking
// page in English and Arabic. Dutch is covered by the existing tests.

function summaryProps(overrides: Partial<MobileSummaryStepProps> = {}): MobileSummaryStepProps {
  return {
    aanhef: '',
    setAanhef: vi.fn(),
    first_name: '',
    setFirstName: vi.fn(),
    last_name: '',
    setLastName: vi.fn(),
    address: '',
    setAddress: vi.fn(),
    postal_code: '',
    handlePostalCodeChange: vi.fn(),
    city: '',
    setCity: vi.fn(),
    land: '',
    setLand: vi.fn(),
    date_of_birth: '',
    handleBirthdateChange: vi.fn(),
    phone: '',
    setPhone: vi.fn(),
    emailadres: '',
    setEmailadres: vi.fn(),
    paymentProvider: '',
    setPaymentProvider: vi.fn(),
    termsAccepted: false,
    setTermsAccepted: vi.fn(),
    validationErrors: {},
    setValidationErrors: vi.fn(),
    isSubmitting: false,
    isFormValid: false,
    handleSubmit: vi.fn(),
    setBookingStep: vi.fn(),
    paymentProviders: { ideal: true, cash: true },
    buttonColor: null,
    headerBackgroundColor: '#fff',
    trackEvent: vi.fn().mockResolvedValue(undefined),
    hasTrackedFormInteraction: { current: false },
    ...overrides,
  };
}

function header() {
  return (
    <MobileBookingHeader
      trip={{ trip_name: 'Umrah Ramadan' }}
      formattedStartDate="1-3-2027"
      formattedEndDate="10-3-2027"
      headerImageUrl={null}
      buttonColor={null}
      backgroundColor="#ffffff"
      modalConfig={null}
      isSoldOut={false}
      minPrice={1500}
      formattedPrice="1.500"
    />
  );
}

describe('mobile header', () => {
  it('words the header in English', async () => {
    render(header(), { wrapper: await intlWrapper('en') });

    expect(screen.getByText('Best deal!')).toBeInTheDocument();
    expect(screen.getByText('Umrah Ramadan')).toBeInTheDocument();
    expect(screen.getByText('from p.p.')).toBeInTheDocument();
  });

  it('words the header in Arabic', async () => {
    render(header(), { wrapper: await intlWrapper('ar') });

    expect(screen.getByText('أفضل عرض!')).toBeInTheDocument();
    expect(screen.getByText('ابتداء من (للشخص)')).toBeInTheDocument();
  });
});

describe('mobile details step', () => {
  it('words the form, the payment methods and the book button in English', async () => {
    render(<MobileSummaryStep {...summaryProps()} />, { wrapper: await intlWrapper('en') });

    expect(screen.getByRole('heading', { name: 'Main booker details' })).toBeInTheDocument();
    expect(screen.getByText('Please note!')).toBeInTheDocument();
    expect(screen.getByText('First name')).toBeInTheDocument();
    expect(screen.getByText('Payment method')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Book' })).toBeInTheDocument();
    expect(screen.getByText('Pay cash')).toBeInTheDocument();
  });

  it('words the step in Arabic and keeps e-mail and phone left-to-right', async () => {
    render(<MobileSummaryStep {...summaryProps()} />, { wrapper: await intlWrapper('ar') });

    expect(screen.getByRole('heading', { name: 'بيانات صاحب الحجز الرئيسي' })).toBeInTheDocument();
    expect(screen.getByText('الاسم الأول')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'احجز' })).toBeInTheDocument();
    expect(screen.getByPlaceholderText('أدخل بريدك الإلكتروني')).toHaveAttribute('dir', 'ltr');
    expect(screen.getByPlaceholderText('أدخل رقم هاتفك')).toHaveAttribute('dir', 'ltr');
  });

  it('keeps the brand names of the payment methods in every language', async () => {
    render(<MobileSummaryStep {...summaryProps()} />, { wrapper: await intlWrapper('ar') });

    expect(screen.getByText('iDEAL')).toBeInTheDocument();
  });

  it('shows the confirm label after a price change', async () => {
    const priceConfirmation = {
      message: 'The price changed.',
      confirmedTotalCents: 300000,
      displayedTotalCents: 300000,
      removesDiscount: false,
    };
    render(<MobileSummaryStep {...summaryProps({ priceConfirmation })} />, {
      wrapper: await intlWrapper('en'),
    });

    expect(screen.getByRole('button', { name: 'Confirm and pay' })).toBeInTheDocument();
  });
});
