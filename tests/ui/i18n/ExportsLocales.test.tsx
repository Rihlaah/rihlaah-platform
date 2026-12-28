import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { dutchExportText, localizeExportText } from '@/lib/exports/export-text';
import { translatorFor } from '@/lib/i18n/server/translator';
import ExportConfirmFooter from '@/components/organizer/exports/ExportConfirmFooter';
import ExportsCard from '@/components/organizer/exports/ExportsCard';
import { buildExportRows } from '@/components/organizer/exports/TripExportRows';

import { intlWrapper } from '../../stubs/intl-wrapper';

// Card #703: the trip exports card and the export footer in English and
// Arabic. The Dutch copy is covered by tests/ui/organizer and tests/unit/exports.
// The files themselves (headings, sheet names, PDF titles) are made by the
// export edge functions, which this app does not translate.

vi.mock('@/lib/supabase/client', () => ({ supabase: { auth: {} } }));

const INPUT = { tripId: 't1', flights: [], pilgrimCount: 4, accommodations: [] };

describe('exports in English', () => {
  it('shows the rows and the reason of a disabled export in English', async () => {
    render(<ExportsCard rows={buildExportRows(INPUT)} />, { wrapper: await intlWrapper('en') });

    expect(screen.getByText('Airline name list')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Export name list' })).toBeDisabled();
    expect(screen.getByText('First add a flight to this trip.')).toBeInTheDocument();
    expect(screen.getByText('First add an accommodation to this trip.')).toBeInTheDocument();
  });

  it('words the footer in English', async () => {
    render(
      <ExportConfirmFooter
        hasWarnings
        acknowledged={false}
        onAcknowledgedChange={vi.fn()}
        isExporting={false}
        onExport={vi.fn()}
        onBack={vi.fn()}
      />,
      { wrapper: await intlWrapper('en') },
    );

    expect(screen.getByLabelText('I have seen the warnings')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Export anyway' })).toBeDisabled();
  });
});

describe('exports in Arabic', () => {
  it('shows the rows in Arabic', async () => {
    render(<ExportsCard rows={buildExportRows(INPUT)} />, { wrapper: await intlWrapper('ar') });

    expect(screen.getByText('قائمة أسماء شركة الطيران')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'تصدير توزيع الغرف' })).toBeDisabled();
  });

  it('passes an unknown message (a warning from the export function) through', async () => {
    const translate = await translatorFor('ar', 'bookings.exports');

    expect(localizeExportText('Geen paspoort', translate)).toBe('Geen paspoort');
    expect(localizeExportText(dutchExportText('errors.network'), translate)).toBe(
      'لا يوجد اتصال بالخادم. تحقق من الإنترنت وحاول مرة أخرى.',
    );
  });
});
