import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { DEFAULT_PERSON_TYPES } from '@/lib/types/person-type';

import { intlWrapper } from '../../stubs/intl-wrapper';

import type { MutableRefObject } from 'react';

import BookingFormSection from '@/app/(public)/book/[orgSlug]/[tripSlug]/BookingFormSection';
import BookingSummary from '@/app/(public)/book/[orgSlug]/[tripSlug]/BookingSummary';
import PaymentSection from '@/app/(public)/book/[orgSlug]/[tripSlug]/PaymentSection';

vi.mock('@/lib/actions/validate-discount', () => ({
  validateDiscountCode: vi.fn(async () => ({
    success: false,
    message: 'refused',
    discountAmount: 0,
  })),
}));

// Card #703: the details form, the payment section and the summary of the
// default booking page in English and Arabic. Dutch is covered by the existing
// tests of the booking flow.

const noop = vi.fn();

function formProps(overrides: Record<string, unknown> = {}) {
  return {
    aanhef: '' as const,
    setAanhef: noop,
    first_name: '',
    setFirstName: noop,
    last_name: '',
    setLastName: noop,
    address: '',
    setAddress: noop,
    postal_code: '',
    setPostalCode: noop,
    city: '',
    setCity: noop,
    land: '',
    setLand: noop,
    date_of_birth: '',
    setDateOfBirth: noop,
    phone: '',
    setPhone: noop,
    emailadres: '',
    setEmailadres: noop,
    validationErrors: {},
    setValidationErrors: noop,
    trackEvent: vi.fn(async () => {}),
    hasTrackedFormInteraction: { current: false } as MutableRefObject<boolean>,
    ...overrides,
  };
}

describe('booking details form', () => {
  it('words the labels, placeholders and passport notice in English', async () => {
    render(<BookingFormSection {...formProps()} />, { wrapper: await intlWrapper('en') });

    expect(screen.getByRole('heading', { name: 'Main booker details' })).toBeInTheDocument();
    expect(screen.getByText('Please note!')).toBeInTheDocument();
    expect(screen.getByText('First name')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Enter your first name')).toBeInTheDocument();
    expect(screen.getByText('Mr')).toBeInTheDocument();
    expect(screen.getByText('Ms')).toBeInTheDocument();
  });

  it('words the form in Arabic and keeps e-mail and phone left-to-right', async () => {
    render(<BookingFormSection {...formProps()} />, { wrapper: await intlWrapper('ar') });

    expect(screen.getByRole('heading', { name: 'بيانات صاحب الحجز الرئيسي' })).toBeInTheDocument();
    expect(screen.getByText('الاسم الأول')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('أدخل بريدك الإلكتروني')).toHaveAttribute('dir', 'ltr');
    expect(screen.getByPlaceholderText('أدخل رقم هاتفك')).toHaveAttribute('dir', 'ltr');
    expect(screen.getByPlaceholderText('أدخل اسمك الأول')).toHaveAttribute('dir', 'auto');
  });

  it('shows the validation text it was given under the field', async () => {
    render(
      <BookingFormSection
        {...formProps({ validationErrors: { first_name: 'First name is required' } })}
      />,
      { wrapper: await intlWrapper('en') },
    );

    expect(screen.getByText('First name is required')).toBeInTheDocument();
  });
});

function paymentProps(overrides: Record<string, unknown> = {}) {
  return {
    paymentProviders: { ideal: true, cash: true } as never,
    paymentProvider: 'ideal',
    setPaymentProvider: vi.fn(),
    termsAccepted: true,
    setTermsAccepted: vi.fn(),
    isBooking: false,
    onBook: vi.fn(),
    trackEvent: vi.fn(async () => {}),
    ...overrides,
  };
}

describe('booking payment section', () => {
  it('words the methods, the terms line and the book button in English', async () => {
    render(<PaymentSection {...paymentProps()} />, { wrapper: await intlWrapper('en') });

    expect(screen.getByRole('heading', { name: 'Payment method' })).toBeInTheDocument();
    expect(screen.getByText('Pay cash at the office')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'terms and conditions' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'privacy policy' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Book' })).toBeEnabled();
  });

  it('words the payment section in Arabic and keeps brand names', async () => {
    render(<PaymentSection {...paymentProps()} />, { wrapper: await intlWrapper('ar') });

    expect(screen.getByRole('heading', { name: 'طريقة الدفع' })).toBeInTheDocument();
    expect(screen.getByText('iDEAL')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'احجز' })).toBeEnabled();
  });

  it('asks to confirm and pay after a price change', async () => {
    render(<PaymentSection {...paymentProps({ confirmationRequired: true })} />, {
      wrapper: await intlWrapper('en'),
    });

    expect(screen.getByRole('button', { name: 'Confirm and pay' })).toBeInTheDocument();
  });

  it('writes the progress text while booking', async () => {
    render(<PaymentSection {...paymentProps({ isBooking: true })} />, {
      wrapper: await intlWrapper('ar'),
    });

    expect(screen.getByRole('button', { name: 'جار المعالجة...' })).toBeDisabled();
  });
});

function summaryProps(overrides: Record<string, unknown> = {}) {
  return {
    tripName: 'Umrah December',
    startDate: '2026-12-05',
    endDate: '2026-12-19',
    durationDays: 14,
    personTypes: DEFAULT_PERSON_TYPES,
    travelers: { Volwassenen: 2 },
    roomtypes: [{ id: 'double', room_type: 'Dubbel', price_per_person: 1500, places: 2 }],
    selectedRooms: { double: 2 },
    extras: [
      { code: 'zam', name: 'Zamzam', price_per_person: 10, price_type: 'per_person' as const },
    ],
    selectedExtras: { 'extra-0-zam': 2 },
    depositEnabled: true,
    depositPercentage: 25,
    totalTravelers: 2,
    totalBookedPlaces: 2,
    totalSelectedSpots: 2,
    bookingStep: 1 as const,
    setBookingStep: vi.fn(),
    paymentRegulation: 'deposit' as const,
    setPaymentRegulation: vi.fn(),
    tripId: 'trip-1',
    organizationId: 'org-1',
    discountCodeId: null,
    discountAmount: 0,
    setDiscountCodeId: vi.fn(),
    setDiscountAmount: vi.fn(),
    ...overrides,
  };
}

describe('booking summary', () => {
  it('words step 1 in English with dates and amounts in the language', async () => {
    const { container } = render(<BookingSummary {...summaryProps()} />, {
      wrapper: await intlWrapper('en'),
    });

    expect(screen.getByText('Booking summary')).toBeInTheDocument();
    expect(screen.getByText('Number of days:')).toBeInTheDocument();
    expect(screen.getByText('05/12/2026')).toBeInTheDocument();
    expect(container.textContent).toContain('Deposit (25%)');
    expect(screen.getByRole('button', { name: 'Continue to your details' })).toBeEnabled();
    await userEvent.click(screen.getByRole('button', { name: 'Do you have a discount code?' }));
    expect(screen.getByPlaceholderText('Discount code')).toHaveAttribute('dir', 'ltr');
  });

  it('words step 2 in English: overview, invoice lines and totals', async () => {
    const { container } = render(<BookingSummary {...summaryProps({ bookingStep: 2 })} />, {
      wrapper: await intlWrapper('en'),
    });

    expect(screen.getByText('Your booking')).toBeInTheDocument();
    expect(screen.getByText('5 December 2026 to 19 December 2026')).toBeInTheDocument();
    expect(screen.getByText('(14 days)')).toBeInTheDocument();
    expect(screen.getByText('Extra - Zamzam')).toBeInTheDocument();
    expect(container.textContent).toContain('€3,000.00');
    expect(screen.getByText('To pay now:')).toBeInTheDocument();
  });

  it('words step 2 in Arabic with Western digits and the euro after the amount', async () => {
    const { container } = render(<BookingSummary {...summaryProps({ bookingStep: 2 })} />, {
      wrapper: await intlWrapper('ar'),
    });

    expect(screen.getByText('حجزك')).toBeInTheDocument();
    expect(screen.getByText('ملخص الدفع')).toBeInTheDocument();
    expect(container.textContent).toContain('3,000.00');
    expect(container.textContent).not.toMatch(/[٠-٩]/);
    const overview = screen.getByText('نظرة عامة على الحجز').parentElement as HTMLElement;
    expect(within(overview).getByText('عدد المسافرين')).toBeInTheDocument();
  });
});
