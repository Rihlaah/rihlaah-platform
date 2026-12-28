import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import SecureDocumentViewButton from '@/components/documents/SecureDocumentViewButton';

import { intlWrapper } from '../stubs/intl-wrapper';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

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
    { wrapper },
  );
}

const DOCUMENT = { blob: new Blob(['bytes']), filename: 'paspoort.pdf' };

function reauthRequired() {
  return new FakeSecureDocumentError(
    'Password verification required',
    'reauth_required',
    HTTP_UNAUTHORIZED,
  );
}

async function clickAndSubmit(password: string) {
  await userEvent.click(screen.getByRole('button', { name: 'icon' }));
  await userEvent.type(await screen.findByLabelText('Wachtwoord'), password);
  await userEvent.click(screen.getByRole('button', { name: 'Bekijken' }));
}

describe('SecureDocumentViewButton', () => {
  it('opens the document without a prompt while the server window is valid', async () => {
    viewDocumentMock.mockResolvedValue(DOCUMENT);
    renderButton();

    await userEvent.click(screen.getByRole('button', { name: 'icon' }));

    expect(viewDocumentMock).toHaveBeenCalledWith({
      source: 'pilgrim_documents',
      documentId: 'doc-1',
      password: undefined,
    });
    expect(openMock).toHaveBeenCalledWith(OBJECT_URL, '_blank');
    expect(screen.queryByText('Bevestig je identiteit')).not.toBeInTheDocument();
  });

  it('asks for the password only when the server requires it', async () => {
    viewDocumentMock.mockRejectedValue(reauthRequired());
    renderButton();

    await userEvent.click(screen.getByRole('button', { name: 'icon' }));

    expect(await screen.findByText('Bevestig je identiteit')).toBeInTheDocument();
    expect(
      screen.getByText('Je blijft daarna 60 minuten ingelogd voor paspoorten en visa.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Onjuist wachtwoord. Probeer het opnieuw.')).not.toBeInTheDocument();
    expect(openMock).not.toHaveBeenCalled();
  });

  it('retries the original open with the password after a correct check', async () => {
    viewDocumentMock.mockRejectedValueOnce(reauthRequired()).mockResolvedValueOnce(DOCUMENT);
    renderButton();

    await clickAndSubmit('hunter2');

    expect(viewDocumentMock).toHaveBeenLastCalledWith({
      source: 'pilgrim_documents',
      documentId: 'doc-1',
      password: 'hunter2',
    });
    expect(openMock).toHaveBeenCalledWith(OBJECT_URL, '_blank');
    expect(screen.queryByText('Bevestig je identiteit')).not.toBeInTheDocument();
  });

  it('keeps the modal open for a retry when the password is wrong', async () => {
    viewDocumentMock
      .mockRejectedValueOnce(reauthRequired())
      .mockRejectedValueOnce(
        new FakeSecureDocumentError('Invalid password', 'invalid_password', HTTP_UNAUTHORIZED),
      );
    renderButton();

    await clickAndSubmit('wrong');

    expect(await screen.findByText('Onjuist wachtwoord. Probeer het opnieuw.')).toBeInTheDocument();
    expect(screen.getByLabelText('Wachtwoord')).toBeInTheDocument();
    expect(openMock).not.toHaveBeenCalled();
  });

  it('prompts again with an empty field when the window has ended', async () => {
    viewDocumentMock
      .mockRejectedValueOnce(reauthRequired())
      .mockResolvedValueOnce(DOCUMENT)
      .mockRejectedValueOnce(reauthRequired());
    renderButton();

    await clickAndSubmit('hunter2');
    await userEvent.click(screen.getByRole('button', { name: 'icon' }));

    expect(await screen.findByText('Bevestig je identiteit')).toBeInTheDocument();
    expect(screen.getByLabelText('Wachtwoord')).toHaveValue('');
  });

  it('shows other errors of the first attempt in the modal', async () => {
    viewDocumentMock.mockRejectedValue(
      new FakeSecureDocumentError('Document not found', 'not_found', 404),
    );
    renderButton();

    await userEvent.click(screen.getByRole('button', { name: 'icon' }));

    expect(await screen.findByText('Document niet gevonden.')).toBeInTheDocument();
  });
});

describe('SecureDocumentViewButton for a Hajj registration (card #683)', () => {
  it('asks for the document kind of the registration', async () => {
    viewDocumentMock.mockResolvedValue(DOCUMENT);
    render(
      <SecureDocumentViewButton
        source="hajj_registrations"
        documentId="registration-1"
        documentKind="passport"
        title="Bekijken"
      >
        icon
      </SecureDocumentViewButton>,
      { wrapper },
    );

    await userEvent.click(screen.getByRole('button', { name: 'icon' }));

    expect(viewDocumentMock).toHaveBeenCalledWith({
      source: 'hajj_registrations',
      documentId: 'registration-1',
      documentKind: 'passport',
      password: undefined,
    });
  });
});
