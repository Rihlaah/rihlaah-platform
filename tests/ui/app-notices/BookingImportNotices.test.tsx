import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import BookingImportModal from '@/components/modals/BookingImportModal';

import { intlWrapper } from '../../stubs/intl-wrapper';

// Card #819: the import report must say why a traveller was not added, not only count it.

const DISABLED =
  'De app van dit bedrijf is uitgeschakeld: er kunnen geen personen worden toegevoegd.';

vi.mock('@/hooks/queries/useBookings', () => ({
  useImportBookings: () => ({
    mutateAsync: async () => ({
      importId: 'import-1',
      report: {
        totalRows: 1,
        totalGroups: 1,
        status: 'partial',
        rowErrors: [],
        groupIssues: [],
        results: [
          {
            reference: 'REF-1',
            status: 'success',
            bookingNumber: 'RH-1',
            pilgrimsAttached: 0,
            pilgrimErrors: [DISABLED],
          },
        ],
      },
    }),
  }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

describe('booking import, app notices', () => {
  it('shows the reason a disabled app took no traveller', async () => {
    render(<BookingImportModal isOpen onClose={vi.fn()} onImportComplete={vi.fn()} />, {
      wrapper: await intlWrapper('nl'),
    });
    await userEvent.upload(
      screen.getByLabelText('Upload CSV bestand'),
      new File(['a'], 'a.csv', { type: 'text/csv' }),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Preview tonen' }));

    expect(await screen.findByText(DISABLED)).toBeInTheDocument();
  });
});
