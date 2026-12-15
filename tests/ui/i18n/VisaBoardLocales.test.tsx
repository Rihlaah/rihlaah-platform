import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { translatorFor } from '@/lib/i18n/server/translator';
import { dragAnnouncements, formatPilgrimCount } from '@/lib/visa/visa-board-copy';
import { getVisaCardMessage } from '@/lib/visa/visa-board-logic';
import { DUTCH_VISA_TEXT, type VisaText } from '@/lib/visa/visa-text';

import { intlWrapper } from '../../stubs/intl-wrapper';

import type { VisaBoardRow, VisaBoardTrip } from '@/lib/types/visa-board';

import BulkActionBar from '@/app/dashboard/organisator/visumbord/BulkActionBar';
import TripSectionHeader from '@/app/dashboard/organisator/visumbord/TripSectionHeader';
import VisaBoardHeader from '@/app/dashboard/organisator/visumbord/VisaBoardHeader';
import VisaCardDetails from '@/app/dashboard/organisator/visumbord/VisaCardDetails';

// Card #703: the visa board in English and Arabic. The Dutch copy is covered by
// tests/ui/visumbord and tests/unit/lib/visa.

vi.mock('@/components/documents/SecureDocumentViewButton', () => ({
  default: ({ children }: { children: React.ReactNode }) => <button>{children}</button>,
}));

const ROW = {
  trip_pilgrim_id: 'tp1',
  pilgrim_id: 'p1',
  first_name: 'Samira',
  last_name: 'Bakkali',
  board_column: 'to_request',
  hint_code: 'rejected',
  visa_status_changed_at: '2026-03-04T10:00:00Z',
  previous_rejection_trip_name: 'Umrah 2025',
  previous_rejection_at: '2025-03-04',
  document_missing: false,
} as unknown as VisaBoardRow;

const TRIP = {
  tripId: 't1',
  tripName: 'Umrah mei',
  startDate: '2099-05-01',
  endDate: '2099-05-12',
  counts: { to_request: 3, requested: 2, approved: 5 },
  approvedShare: 0.5,
} as unknown as VisaBoardTrip;

async function textFor(locale: 'en' | 'ar'): Promise<VisaText> {
  const translate = await translatorFor(locale, 'bookings.visa');
  return { translate, locale };
}

describe('visa board in English', () => {
  it('shows the header, bulk bar and trip summary in English', async () => {
    render(
      <>
        <VisaBoardHeader
          search=""
          onSearchChange={vi.fn()}
          attentionOnly={false}
          onAttentionOnlyChange={vi.fn()}
        />
        <BulkActionBar count={2} onRequest={vi.fn()} onCancel={vi.fn()} />
        <TripSectionHeader trip={TRIP} isUrgent={false} isExpanded onToggle={vi.fn()} />
      </>,
      { wrapper: await intlWrapper('en') },
    );

    expect(screen.getByRole('heading', { name: 'Visa board' })).toBeInTheDocument();
    expect(screen.getByText('2 selected')).toBeInTheDocument();
    expect(screen.getByTestId('trip-summary')).toHaveTextContent(
      '3 to request · 2 requested · 5 approved',
    );
    expect(screen.getByRole('progressbar', { name: 'Share approved' })).toBeInTheDocument();
  });

  it('words the card messages and drag announcements in English', async () => {
    const text = await textFor('en');
    expect(getVisaCardMessage(ROW, undefined, text)?.text).toBe('Rejected on 04-03-2026');
    expect(formatPilgrimCount(2, text)).toBe('2 pilgrims');
    const announce = dragAnnouncements(text);
    expect(announce.onDragCancel?.({} as never)).toBe('Move cancelled');
  });
});

describe('visa board in Arabic', () => {
  it('shows Arabic labels, a mirrored chevron and isolated dates', async () => {
    const { container } = render(
      <TripSectionHeader trip={TRIP} isUrgent={false} isExpanded={false} onToggle={vi.fn()} />,
      { wrapper: await intlWrapper('ar') },
    );

    expect(screen.getByRole('progressbar', { name: 'نسبة الموافق عليهم' })).toBeInTheDocument();
    expect(container.querySelector('.lucide-chevron-left')).not.toBeNull();
    expect(container.querySelectorAll('bdi').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByTestId('trip-summary').textContent).toMatch(/3.*2.*5/);
  });

  it('shows the previous rejection with a Gregorian month and Western digits', async () => {
    render(<VisaCardDetails row={ROW} />, { wrapper: await intlWrapper('ar') });

    expect(screen.getByText(/رفض سابقا — الرحلة \u2068Umrah 2025\u2069/)).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/[٠-٩]/);
  });

  it('keeps Dutch for the default text', () => {
    expect(getVisaCardMessage(ROW, undefined, DUTCH_VISA_TEXT)?.text).toBe(
      'Afgewezen op 04-03-2026',
    );
  });
});
