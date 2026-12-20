import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/font/google', () => ({
  Roboto: () => ({ className: 'roboto-mock', variable: '--font-roboto' }),
}));
vi.mock('next/font/local', () => ({
  default: () => ({ className: 'metropolis-mock' }),
}));
vi.mock('@/components/booking/templates/TemplateRegistry', () => ({
  resolveCustomCancelTemplate: () => null,
}));

const { BasicCancelContent } = await import('@/app/(public)/booking/cancel/BookingCancelPage');
const { intlWrapper } = await import('../../../stubs/intl-wrapper');

const wrapper = await intlWrapper('nl');

// Relative dates: a fixed date turns into a departed trip once the calendar passes it.
const DAY_MS = 24 * 60 * 60 * 1000;
const isoDay = (offsetDays: number) =>
  new Date(Date.now() + offsetDays * DAY_MS).toISOString().slice(0, 10);

type LoadedBookingData = Parameters<typeof BasicCancelContent>[0]['data'];

function loadedData(bookingOverrides: Partial<LoadedBookingData['booking']> = {}) {
  const data: LoadedBookingData = {
    booking: {
      id: 'booking-1',
      booking_number: 'BASIC-1',
      organization_id: 'org-1',
      trip_id: 'trip-1',
      booking_status: 'pending',
      payment_status: 'unpaid',
      payment_method: 'full',
      payment_provider: 'ideal',
      pilgrims_count: 2,
      total_amount: 5190,
      deposit_amount: null,
      room_selection: null,
      ...bookingOverrides,
    },
    trip: {
      id: 'trip-1',
      slug: 'umrah-december',
      trip_name: 'Umrah december',
      organization_id: 'org-1',
      start_date: isoDay(30),
      end_date: isoDay(39),
    },
    organization: {
      id: 'org-1',
      company_name: 'Basic Travel',
      email: 'info@basic.test',
      phone: null,
      slug: 'basic-travel',
      website: null,
    },
    orgSettings: null,
    tripSettings: { payment_providers: { ideal: true, creditcard: true } },
    processorSettings: null,
  };
  return data;
}

describe('BasicCancelContent retry form', () => {
  it('keeps the failure message and shows the retry form for a retryable booking', () => {
    render(<BasicCancelContent data={loadedData()} />, { wrapper });

    expect(screen.getByText('Betaling niet gelukt')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Opnieuw betalen' })).toBeEnabled();
    expect(screen.getByText(/5\.190,00/)).toBeInTheDocument();
  });

  it('offers the configured methods and preselects the booking provider', () => {
    render(<BasicCancelContent data={loadedData()} />, { wrapper });

    expect(screen.getByLabelText(/iDEAL/)).toBeChecked();
    expect(screen.getByLabelText(/Credit-\/Debetkaarten/)).not.toBeChecked();
    expect(screen.queryByLabelText(/Bancontact/)).not.toBeInTheDocument();
  });

  it('falls back to the first offered method when the original one is disabled', () => {
    render(<BasicCancelContent data={loadedData({ payment_provider: 'bancontact' })} />, {
      wrapper,
    });

    expect(screen.getByLabelText(/iDEAL/)).toBeChecked();
  });

  it('shows only the text and return link when the booking is no longer retryable', () => {
    render(<BasicCancelContent data={loadedData({ payment_status: 'paid' })} />, { wrapper });

    expect(screen.queryByRole('button', { name: 'Opnieuw betalen' })).not.toBeInTheDocument();
    expect(screen.getByText('Betaling niet gelukt')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Terug naar reisinformatie' })).toBeInTheDocument();
  });
});
