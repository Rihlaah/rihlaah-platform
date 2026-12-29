import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import BookingImportButton from '@/components/dashboard/BookingImportButton';

import { intlWrapper } from '../../stubs/intl-wrapper';

// Card #819: an import with errors keeps its window open and never reads as a success.

const DISABLED =
  'De app van dit bedrijf is uitgeschakeld: er kunnen geen personen worden toegevoegd.';

const { mutateAsyncMock, toastMock } = vi.hoisted(() => ({
  mutateAsyncMock: vi.fn(),
  toastMock: { success: vi.fn(), error: vi.fn() },
}));
vi.mock('@/hooks/queries/useBookings', () => ({
  useImportBookings: () => ({ mutateAsync: mutateAsyncMock }),
}));
vi.mock('sonner', () => ({ toast: toastMock }));
vi.mock('@/lib/helpers/env', () => ({ isDevEnv: () => true }));

const booked = (reference: string, pilgrimsAttached: number, pilgrimErrors: string[] = []) => ({
  reference,
  status: 'success',
  bookingNumber: `RH-${reference}`,
  pilgrimsAttached,
  pilgrimErrors,
});

function answer(status: string, results: unknown[]) {
  mutateAsyncMock.mockResolvedValue({
    importId: 'import-1',
    report: { totalRows: 3, totalGroups: 2, status, rowErrors: [], groupIssues: [], results },
  });
}

const onImportComplete = vi.fn();

async function runImport() {
  render(<BookingImportButton onImportComplete={onImportComplete} />, {
    wrapper: await intlWrapper('nl'),
  });
  await userEvent.click(screen.getByRole('button', { name: 'CSV import' }));
  await userEvent.upload(
    screen.getByLabelText('Upload CSV bestand'),
    new File(['a'], 'a.csv', { type: 'text/csv' }),
  );
  await userEvent.click(screen.getByRole('checkbox'));
  await userEvent.click(screen.getByRole('button', { name: 'Importeren' }));
}

const windowTitle = () => screen.queryByText('Boekingen importeren (dev/staging)');

beforeEach(() => {
  vi.clearAllMocks();
});

describe('booking import with errors', () => {
  it('stays open on traveller errors and does not say Geslaagd', async () => {
    answer('succeeded', [booked('A', 0, [DISABLED])]);

    await runImport();

    expect(await screen.findByText(DISABLED)).toBeInTheDocument();
    expect(windowTitle()).toBeInTheDocument();
    expect(screen.getByText('Gedeeltelijk geslaagd')).toBeInTheDocument();
    expect(screen.queryByText('Geslaagd')).not.toBeInTheDocument();
    expect(screen.getByText('Succes: 1 · Fouten: 1')).toBeInTheDocument();
    expect(screen.getByText('Geïmporteerd: 1 boeking en 0 pelgrims')).toBeInTheDocument();
    expect(toastMock.success).not.toHaveBeenCalled();
    expect(toastMock.error).toHaveBeenCalledWith('Import voltooid: Gedeeltelijk geslaagd');
  });

  it('says what was imported and what failed of a partial import', async () => {
    answer('partial', [booked('A', 2), { reference: 'B', status: 'error', error: DISABLED }]);

    await runImport();

    expect(await screen.findByText('Geïmporteerd: 1 boeking en 2 pelgrims')).toBeInTheDocument();
    expect(screen.getByText(new RegExp(`B: ${DISABLED}`))).toBeInTheDocument();
    expect(windowTitle()).toBeInTheDocument();
    expect(toastMock.success).not.toHaveBeenCalled();
    expect(onImportComplete).not.toHaveBeenCalled();
  });

  it('shows the refusal of the whole import and stays open', async () => {
    mutateAsyncMock.mockRejectedValue(new Error(DISABLED));

    await runImport();

    expect(await screen.findByText(DISABLED)).toBeInTheDocument();
    expect(windowTitle()).toBeInTheDocument();
    expect(toastMock.success).not.toHaveBeenCalled();
  });

  it('closes after an import without errors', async () => {
    answer('succeeded', [booked('A', 1)]);

    await runImport();

    expect(windowTitle()).not.toBeInTheDocument();
    expect(toastMock.success).toHaveBeenCalledWith('Import voltooid: Geslaagd');
    expect(onImportComplete).toHaveBeenCalledOnce();
  });
});

// A second click must not book the travellers of the successful bookings again.
describe('booking import: the file that was imported', () => {
  const submit = () => screen.getByRole('button', { name: 'Importeren' });
  const picker = () => screen.getByLabelText<HTMLInputElement>('Upload CSV bestand');
  const csv = () => new File(['a'], 'a.csv', { type: 'text/csv' });

  it('cannot be submitted again after a partial import', async () => {
    answer('partial', [booked('A', 2), { reference: 'B', status: 'error', error: DISABLED }]);

    await runImport();

    expect(await screen.findByText('Geïmporteerd: 1 boeking en 2 pelgrims')).toBeInTheDocument();
    expect(submit()).toBeDisabled();
    expect(picker().files).toHaveLength(0);
  });

  it('can be submitted again once it is picked again', async () => {
    answer('partial', [booked('A', 2), { reference: 'B', status: 'error', error: DISABLED }]);
    await runImport();

    await userEvent.upload(picker(), csv());

    expect(submit()).toBeEnabled();
  });

  it('is kept after an import that booked nothing', async () => {
    answer('failed', [{ reference: 'A', status: 'error', error: DISABLED }]);

    await runImport();

    expect(submit()).toBeEnabled();
  });

  it('is kept after a preview', async () => {
    answer('dry_run', []);

    await runImport();

    expect(submit()).toBeEnabled();
  });

  it('is gone when the window is opened again after a full import', async () => {
    answer('succeeded', [booked('A', 1)]);
    await runImport();

    await userEvent.click(screen.getByRole('button', { name: 'CSV import' }));

    expect(submit()).toBeDisabled();
  });
});
