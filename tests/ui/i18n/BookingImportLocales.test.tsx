import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import BookingImportButton from '@/components/dashboard/BookingImportButton';

import { intlWrapper } from '../../stubs/intl-wrapper';

// Card #703: the dev/staging booking import tool. Dutch stays as it was ("CSV
// import" was English in every language); English and Arabic read their own copy.

vi.mock('@/hooks/queries/useBookings', () => ({
  useImportBookings: () => ({ mutateAsync: vi.fn() }),
}));

async function openImportDialog(locale: 'nl' | 'en' | 'ar') {
  render(<BookingImportButton onImportComplete={vi.fn()} />, {
    wrapper: await intlWrapper(locale),
  });
  await userEvent.click(screen.getByRole('button', { name: /CSV|استيراد/ }));
}

describe('booking import button and dialog', () => {
  it('keeps the Dutch copy', async () => {
    await openImportDialog('nl');

    expect(screen.getByText('Boekingen importeren (dev/staging)')).toBeInTheDocument();
    expect(screen.getByText('Instructies (alleen dev/staging)')).toBeInTheDocument();
    expect(screen.getByText('Download CSV template')).toBeInTheDocument();
    expect(screen.getByText('Preview (geen wijzigingen opslaan)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Preview tonen' })).toBeInTheDocument();
    expect(screen.getByLabelText('Upload CSV bestand')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sluiten' })).toBeInTheDocument();
  });

  it('speaks English', async () => {
    await openImportDialog('en');

    expect(screen.getByText('Import bookings (dev/staging)')).toBeInTheDocument();
    expect(screen.getByText('Download CSV template')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show preview' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument();
  });

  it('speaks Arabic', async () => {
    await openImportDialog('ar');

    expect(screen.getByText('استيراد الحجوزات (تطوير/اختبار)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'عرض المعاينة' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'إغلاق' })).toBeInTheDocument();
  });

  it('labels the button in the language of the page', async () => {
    render(<BookingImportButton onImportComplete={vi.fn()} />, {
      wrapper: await intlWrapper('ar'),
    });

    expect(screen.getByRole('button', { name: 'استيراد CSV' })).toBeInTheDocument();
  });
});
