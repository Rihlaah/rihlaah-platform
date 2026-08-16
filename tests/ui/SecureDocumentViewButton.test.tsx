import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import SecureDocumentViewButton from '@/components/documents/SecureDocumentViewButton';

const { viewDocumentMock, FakeSecureDocumentError } = vi.hoisted(() => {
  class HoistedSecureDocumentError extends Error {
    readonly code: string;
    readonly status: number;
    constructor(message: string, code: string, status: number) {
      super(message);
      this.code = code;
      this.status = status;
    }
  }
  return { viewDocumentMock: vi.fn(), FakeSecureDocumentError: HoistedSecureDocumentError };
});

vi.mock('@/lib/repositories/secure-document-repository', () => ({
  viewDocument: (params: unknown) => viewDocumentMock(params),
  SecureDocumentError: FakeSecureDocumentError,
}));

const HTTP_UNAUTHORIZED = 401;
const OBJECT_URL = 'blob:https://example.test/decrypted';

let openMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  viewDocumentMock.mockReset();
  openMock = vi.fn(() => ({}) as Window);
  vi.stubGlobal('open', openMock);
  vi.stubGlobal('URL', {
    ...URL,
    createObjectURL: vi.fn(() => OBJECT_URL),
    revokeObjectURL: vi.fn(),
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function renderButton() {
  return render(
    <SecureDocumentViewButton source="pilgrim_documents" documentId="doc-1" title="Bekijken">
      icon
    </SecureDocumentViewButton>,
  );
}

describe('SecureDocumentViewButton', () => {
  it('asks for the password instead of opening the document directly', async () => {
    renderButton();
    await userEvent.click(screen.getByRole('button', { name: 'icon' }));

    expect(screen.getByText('Bevestig je identiteit')).toBeInTheDocument();
    expect(viewDocumentMock).not.toHaveBeenCalled();
  });

  it('opens the decrypted blob in a new tab after a correct password', async () => {
    viewDocumentMock.mockResolvedValue({ blob: new Blob(['bytes']), filename: 'paspoort.pdf' });
    renderButton();

    await userEvent.click(screen.getByRole('button', { name: 'icon' }));
    await userEvent.type(screen.getByLabelText('Wachtwoord'), 'hunter2');
    await userEvent.click(screen.getByRole('button', { name: 'Bekijken' }));

    expect(viewDocumentMock).toHaveBeenCalledWith({
      source: 'pilgrim_documents',
      documentId: 'doc-1',
      password: 'hunter2',
    });
    expect(openMock).toHaveBeenCalledWith(OBJECT_URL, '_blank');
    expect(screen.queryByText('Bevestig je identiteit')).not.toBeInTheDocument();
  });

  it('keeps the modal open for a retry when the password is wrong', async () => {
    viewDocumentMock.mockRejectedValue(
      new FakeSecureDocumentError('Invalid password', 'invalid_password', HTTP_UNAUTHORIZED),
    );
    renderButton();

    await userEvent.click(screen.getByRole('button', { name: 'icon' }));
    await userEvent.type(screen.getByLabelText('Wachtwoord'), 'wrong');
    await userEvent.click(screen.getByRole('button', { name: 'Bekijken' }));

    expect(await screen.findByText('Onjuist wachtwoord. Probeer het opnieuw.')).toBeInTheDocument();
    expect(screen.getByLabelText('Wachtwoord')).toBeInTheDocument();
    expect(openMock).not.toHaveBeenCalled();
  });

  it('prompts again on every subsequent click', async () => {
    viewDocumentMock.mockResolvedValue({ blob: new Blob(['bytes']), filename: 'paspoort.pdf' });
    renderButton();

    await userEvent.click(screen.getByRole('button', { name: 'icon' }));
    await userEvent.type(screen.getByLabelText('Wachtwoord'), 'hunter2');
    await userEvent.click(screen.getByRole('button', { name: 'Bekijken' }));

    await userEvent.click(screen.getByRole('button', { name: 'icon' }));

    expect(screen.getByText('Bevestig je identiteit')).toBeInTheDocument();
    expect(screen.getByLabelText('Wachtwoord')).toHaveValue('');
  });
});
