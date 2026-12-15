import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { getDefaultVisaExpiryDate } from '@/lib/visa/visa-dates';
import { VisaRpcError } from '@/lib/visa/visa-labels';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { PilgrimVisa, VisaBoardRow } from '@/lib/types/visa-board';

import PilgrimVisasSection from '@/app/dashboard/organisator/pelgrims/[id]/PilgrimVisasSection';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

const mocks = vi.hoisted(() => ({
  visas: { data: [] as unknown[] },
  board: { data: [] as unknown[] },
  documents: { data: [] as unknown[] },
  saveMutateAsync: vi.fn(),
  deleteMutateAsync: vi.fn(),
}));

vi.mock('@/hooks/queries/usePilgrimVisas', () => ({
  usePilgrimVisas: () => mocks.visas,
  useSavePilgrimVisa: () => ({ mutateAsync: mocks.saveMutateAsync, isPending: false }),
  useDeletePilgrimVisa: () => ({ mutateAsync: mocks.deleteMutateAsync, isPending: false }),
}));
vi.mock('@/hooks/queries/useVisaBoard', () => ({
  useVisaBoardForPilgrim: () => mocks.board,
}));
vi.mock('@/hooks/queries/usePilgrims', () => ({
  usePilgrimDocuments: () => mocks.documents,
}));
vi.mock('@/components/documents/SecureDocumentViewButton', () => ({
  default: ({ documentId }: { documentId: string }) => (
    <button type="button">{`view-${documentId}`}</button>
  ),
}));

function makeVisa(overrides: Partial<PilgrimVisa> = {}): PilgrimVisa {
  return {
    id: 'visa-1',
    organization_id: 'org-1',
    pilgrim_id: 'p-1',
    expiry_date: '2099-01-15',
    visa_number: 'NL123',
    document_id: null,
    created_at: '2026-01-01T00:00:00Z',
    created_by: null,
    updated_at: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

function makeBoardRow(overrides: Partial<VisaBoardRow> = {}): VisaBoardRow {
  return {
    trip_id: 'trip-a',
    trip_name: 'Umrah April',
    trip_start_date: '2099-04-01',
    trip_end_date: '2099-04-20',
    organization_id: 'org-1',
    trip_pilgrim_id: 'tp-1',
    pilgrim_id: 'p-1',
    first_name: 'Ahmed',
    last_name: 'Bakker',
    visa_status: 'to_request',
    visa_requested_at: null,
    visa_status_changed_at: null,
    linked_visa_id: null,
    linked_visa_expiry_date: null,
    linked_visa_number: null,
    linked_visa_document_id: null,
    candidate_visa_id: null,
    candidate_visa_expiry_date: null,
    candidate_visa_number: null,
    candidate_visa_document_id: null,
    latest_visa_expiry_date: null,
    previous_rejection_trip_name: null,
    previous_rejection_at: null,
    board_column: 'to_request',
    hint_code: null,
    document_missing: false,
    ...overrides,
  } as VisaBoardRow;
}

function renderSection(uploadedVisaDocumentId: string | null = null) {
  const onDismiss = vi.fn();
  render(
    <PilgrimVisasSection
      pilgrimId="p-1"
      uploadedVisaDocumentId={uploadedVisaDocumentId}
      onDismissUploadPrompt={onDismiss}
    />,
    { wrapper },
  );
  return { onDismiss };
}

beforeEach(() => {
  mocks.visas.data = [];
  mocks.board.data = [];
  mocks.documents.data = [];
  mocks.saveMutateAsync.mockReset().mockResolvedValue({});
  mocks.deleteMutateAsync.mockReset().mockResolvedValue(undefined);
});

describe('PilgrimVisasSection table', () => {
  it('renders visas with geldig and verlopen chips and document state', () => {
    mocks.visas.data = [
      makeVisa({ id: 'v-1', expiry_date: '2099-01-15', document_id: 'doc-9' }),
      makeVisa({ id: 'v-2', expiry_date: '2000-01-15', visa_number: null }),
    ];
    renderSection();

    expect(screen.getByText('15-01-2099')).toBeInTheDocument();
    expect(screen.getByText('geldig')).toBeInTheDocument();
    expect(screen.getByText('verlopen')).toBeInTheDocument();
    expect(screen.getByText('NL123')).toBeInTheDocument();
    expect(screen.getByText('–')).toBeInTheDocument();
    expect(screen.getByText('view-doc-9')).toBeInTheDocument();
    expect(screen.getByText('Geen document')).toBeInTheDocument();
  });

  it('submits the mapped input from the add form', async () => {
    const user = userEvent.setup();
    mocks.documents.data = [
      { id: 'doc-1', document_name: 'Visum scan', document_type: 'visum' },
      { id: 'doc-2', document_name: 'Paspoort', document_type: 'paspoort' },
    ];
    renderSection();

    await user.click(screen.getByRole('button', { name: 'Visum toevoegen' }));
    expect(screen.queryByRole('option', { name: 'Paspoort' })).toBeNull();
    fireEvent.change(screen.getByLabelText('Vervaldatum (optioneel)'), {
      target: { value: '2030-05-01' },
    });
    await user.type(screen.getByLabelText('Visumnummer'), ' AB12 ');
    await user.selectOptions(screen.getByLabelText('Document'), 'doc-1');
    await user.click(screen.getByRole('button', { name: 'Opslaan' }));

    expect(mocks.saveMutateAsync).toHaveBeenCalledWith({
      pilgrimId: 'p-1',
      expiryDate: '2030-05-01',
      visaNumber: 'AB12',
      documentId: 'doc-1',
      visaId: null,
    });
  });

  it('prefills a new visa with an optional date and saves without one when cleared', async () => {
    const user = userEvent.setup();
    renderSection();

    await user.click(screen.getByRole('button', { name: 'Visum toevoegen' }));
    const dateInput = screen.getByLabelText('Vervaldatum (optioneel)');
    expect(dateInput).toHaveValue(getDefaultVisaExpiryDate());
    expect(dateInput).not.toBeRequired();
    fireEvent.change(dateInput, { target: { value: '' } });
    await user.click(screen.getByRole('button', { name: 'Opslaan' }));

    expect(mocks.saveMutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ expiryDate: null, visaId: null }),
    );
  });

  it('prefills the edit form and passes the visa id', async () => {
    const user = userEvent.setup();
    mocks.visas.data = [makeVisa({ id: 'v-7' })];
    renderSection();

    await user.click(screen.getByRole('button', { name: 'Bewerken' }));
    await user.click(screen.getByRole('button', { name: 'Opslaan' }));

    expect(mocks.saveMutateAsync).toHaveBeenCalledWith({
      pilgrimId: 'p-1',
      expiryDate: '2099-01-15',
      visaNumber: 'NL123',
      documentId: null,
      visaId: 'v-7',
    });
  });

  it('shows the error of a failed save inline', async () => {
    const user = userEvent.setup();
    mocks.saveMutateAsync.mockRejectedValue(new VisaRpcError('NOT_AUTHORIZED'));
    renderSection();

    await user.click(screen.getByRole('button', { name: 'Visum toevoegen' }));
    fireEvent.change(screen.getByLabelText('Vervaldatum (optioneel)'), {
      target: { value: '2030-05-01' },
    });
    await user.click(screen.getByRole('button', { name: 'Opslaan' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Je hebt geen toegang tot deze pelgrim of reis.',
    );
  });

  it('deletes after confirmation', async () => {
    const user = userEvent.setup();
    mocks.visas.data = [makeVisa({ id: 'v-3' })];
    renderSection();

    await user.click(screen.getByRole('button', { name: 'Verwijderen' }));
    const confirmButtons = screen.getAllByRole('button', { name: 'Verwijderen' });
    await user.click(confirmButtons[confirmButtons.length - 1]);

    expect(mocks.deleteMutateAsync).toHaveBeenCalledWith('v-3');
  });

  it('shows the linked-trip error when deletion is refused', async () => {
    const user = userEvent.setup();
    mocks.visas.data = [makeVisa()];
    mocks.deleteMutateAsync.mockRejectedValue(new VisaRpcError('VISA_LINKED_TO_APPROVED_TRIP'));
    renderSection();

    await user.click(screen.getByRole('button', { name: 'Verwijderen' }));
    const confirmButtons = screen.getAllByRole('button', { name: 'Verwijderen' });
    await user.click(confirmButtons[confirmButtons.length - 1]);

    expect(
      await screen.findByText('Dit visum is gekoppeld aan een goedgekeurde reis.'),
    ).toBeInTheDocument();
  });
});

describe('PilgrimVisasSection upload prompt', () => {
  it('is hidden without an uploaded visa document', () => {
    renderSection();
    expect(screen.queryByText(/Visumdocument geüpload/)).toBeNull();
  });

  it('opens the form with the uploaded document preselected', async () => {
    const user = userEvent.setup();
    mocks.documents.data = [{ id: 'doc-5', document_name: 'Nieuw visum', document_type: 'visum' }];
    const { onDismiss } = renderSection('doc-5');

    await user.click(screen.getByRole('button', { name: 'Visum vastleggen' }));

    expect(onDismiss).toHaveBeenCalled();
    expect(screen.getByLabelText('Document')).toHaveValue('doc-5');
  });
});

describe('Visumstatus per reis', () => {
  it('renders the empty state', () => {
    renderSection();
    expect(screen.getByText('Geen geplande reizen')).toBeInTheDocument();
  });

  it('renders one row per trip with status, message and board link', () => {
    mocks.board.data = [
      makeBoardRow(),
      makeBoardRow({
        trip_id: 'trip-b',
        trip_name: 'Hajj',
        board_column: 'approved',
        visa_status: 'approved',
        linked_visa_expiry_date: '2099-12-31',
      }),
    ];
    renderSection();

    expect(screen.getByText('Umrah April')).toBeInTheDocument();
    expect(screen.getAllByText('01-04-2099 – 20-04-2099')).toHaveLength(2);
    expect(screen.getByText('Aan te vragen')).toBeInTheDocument();
    expect(screen.getByText('Goedgekeurd')).toBeInTheDocument();
    const links = screen.getAllByRole('link', { name: 'Bekijk op het Visumbord' });
    expect(links[0]).toHaveAttribute('href', '/dashboard/organisator/visumbord?trip=trip-a');
    expect(links[1]).toHaveAttribute('href', '/dashboard/organisator/visumbord?trip=trip-b');
  });
});
