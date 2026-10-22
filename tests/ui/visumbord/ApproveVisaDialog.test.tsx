import React from 'react';

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { VisaRpcError } from '@/lib/visa/visa-labels';

import { makeRow, withQueryClient } from './visa-board-fixtures';

import type { PilgrimVisa } from '@/lib/types/visa-board';

import ApproveVisaDialog from '@/app/dashboard/organisator/visumbord/ApproveVisaDialog';

const mocks = vi.hoisted(() => ({ visas: [] as unknown[] }));

vi.mock('@/hooks/queries/usePilgrimVisas', () => ({
  usePilgrimVisas: () => ({ data: mocks.visas, isPending: false }),
}));
vi.mock('@/hooks/queries/usePilgrims', () => ({
  usePilgrimDocuments: () => ({ data: [] }),
}));

function makeVisa(id: string, expiryDate: string): PilgrimVisa {
  return {
    id,
    organization_id: 'org-1',
    pilgrim_id: 'p-1',
    expiry_date: expiryDate,
    visa_number: `NR-${id}`,
    document_id: null,
    created_at: '2026-01-01T00:00:00Z',
    created_by: null,
    updated_at: '2026-01-01T00:00:00Z',
  };
}

const row = makeRow({ candidate_visa_id: 'v-cover' });

function renderDialog(onSubmit = vi.fn().mockResolvedValue(undefined)) {
  render(withQueryClient(<ApproveVisaDialog row={row} onSubmit={onSubmit} onCancel={vi.fn()} />));
  return onSubmit;
}

function approveButton() {
  return screen.getByRole('button', { name: 'Goedkeuren' });
}

beforeEach(() => {
  mocks.visas = [];
});

describe('ApproveVisaDialog', () => {
  it('shows the pilgrim, trip and return date', () => {
    renderDialog();
    expect(screen.getByText('Ahmed Bakker · Umrah Mei · terug op 15-05-2026')).toBeInTheDocument();
  });

  it('offers only covering visas and gates approval on the checkbox', async () => {
    mocks.visas = [makeVisa('v-cover', '2026-06-01'), makeVisa('v-equal', '2026-05-15')];
    const onSubmit = renderDialog();
    expect(screen.getByLabelText('Bestaand visum koppelen')).toBeChecked();
    expect(screen.getByText('01-06-2026')).toBeInTheDocument();
    expect(screen.queryByText('15-05-2026')).not.toBeInTheDocument();
    expect(approveButton()).toBeDisabled();

    const user = userEvent.setup();
    await user.click(
      screen.getByLabelText('Ik heb de vervaldatum en het visumdocument gecontroleerd'),
    );
    expect(approveButton()).toBeEnabled();
    await user.click(approveButton());
    expect(onSubmit).toHaveBeenCalledWith({
      tripPilgrimId: 'tp-1',
      status: 'approved',
      expectedStatus: 'to_request',
      visaId: 'v-cover',
    });
  });

  it('requires a new expiry date after the return date', async () => {
    mocks.visas = [makeVisa('v-equal', '2026-05-15')];
    const onSubmit = renderDialog();
    expect(screen.queryByLabelText('Bestaand visum koppelen')).not.toBeInTheDocument();
    expect(approveButton()).toBeDisabled();

    const dateInput = screen.getByLabelText('Vervaldatum visum *');
    fireEvent.change(dateInput, { target: { value: '2026-05-15' } });
    expect(
      screen.getByText('Het visum moet geldig zijn tot na de terugreis op 15-05-2026'),
    ).toBeInTheDocument();
    expect(approveButton()).toBeDisabled();

    fireEvent.change(dateInput, { target: { value: '2026-05-16' } });
    expect(screen.queryByText(/moet geldig zijn/)).not.toBeInTheDocument();
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Visumnummer (optioneel)'), ' A123 ');
    await user.click(approveButton());
    expect(onSubmit).toHaveBeenCalledWith({
      tripPilgrimId: 'tp-1',
      status: 'approved',
      expectedStatus: 'to_request',
      newExpiryDate: '2026-05-16',
      newVisaNumber: 'A123',
      newDocumentId: null,
    });
  });

  it('shows an RPC error inside the dialog', async () => {
    const onSubmit = vi.fn().mockRejectedValue(new VisaRpcError('VISA_STATUS_CHANGED_ELSEWHERE'));
    renderDialog(onSubmit);
    fireEvent.change(screen.getByLabelText('Vervaldatum visum *'), {
      target: { value: '2026-06-01' },
    });
    await userEvent.setup().click(approveButton());
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Deze pelgrim is intussen door iemand anders gewijzigd.',
      ),
    );
  });
});
