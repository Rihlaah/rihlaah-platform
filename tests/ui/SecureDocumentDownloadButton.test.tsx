import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import SecureDocumentDownloadButton from '@/components/documents/SecureDocumentDownloadButton';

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

interface RecordedDownload {
  href: string;
  filename: string;
}

let openMock: ReturnType<typeof vi.fn>;
let revokeMock: ReturnType<typeof vi.fn>;
let downloads: RecordedDownload[];

beforeEach(() => {
  viewDocumentMock.mockReset();
  downloads = [];
  openMock = vi.fn();
  revokeMock = vi.fn();
  vi.stubGlobal('open', openMock);
  vi.stubGlobal('URL', {
    ...URL,
    createObjectURL: vi.fn(() => OBJECT_URL),
    revokeObjectURL: revokeMock,
  });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    downloads.push({ href: this.href, filename: this.download });
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function renderButton() {
  return render(
    <SecureDocumentDownloadButton
      source="pilgrim_documents"
      documentId="doc-1"
      title="Document downloaden"
    >
      icon
    </SecureDocumentDownloadButton>,
    { wrapper },
  );
}

const PDF_DOCUMENT = {
  blob: new Blob(['bytes'], { type: 'application/pdf' }),
  filename: 'Paspoort v1.2',
};

function reauthRequired() {
  return new FakeSecureDocumentError(
    'Password verification required',
    'reauth_required',
    HTTP_UNAUTHORIZED,
  );
}

async function clickDownload() {
  await userEvent.click(screen.getByRole('button', { name: 'Document downloaden' }));
}

async function submitPassword(password: string) {
  await userEvent.type(await screen.findByLabelText('Wachtwoord'), password);
  await userEvent.click(screen.getByRole('button', { name: 'Downloaden' }));
}

describe('SecureDocumentDownloadButton', () => {
  it('downloads without any prompt in a single password-less call', async () => {
    viewDocumentMock.mockResolvedValue(PDF_DOCUMENT);
    renderButton();

    await clickDownload();

    expect(viewDocumentMock).toHaveBeenCalledTimes(1);
    expect(viewDocumentMock).toHaveBeenCalledWith({
      source: 'pilgrim_documents',
      documentId: 'doc-1',
      password: undefined,
    });
    expect(downloads).toEqual([{ href: OBJECT_URL, filename: 'Paspoort v1.2.pdf' }]);
    expect(screen.queryByLabelText('Wachtwoord')).not.toBeInTheDocument();
    expect(screen.queryByText('Bevestig je identiteit')).not.toBeInTheDocument();
  });

  it('never opens a window', async () => {
    viewDocumentMock.mockResolvedValue(PDF_DOCUMENT);
    renderButton();

    await clickDownload();

    expect(openMock).not.toHaveBeenCalled();
  });

  it('revokes the object url after a delay', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    viewDocumentMock.mockResolvedValue(PDF_DOCUMENT);
    renderButton();

    await clickDownload();
    expect(revokeMock).not.toHaveBeenCalled();
    vi.advanceTimersByTime(60_000);

    expect(revokeMock).toHaveBeenCalledWith(OBJECT_URL);
    vi.useRealTimers();
  });

  it('asks for the password with download wording when the server requires it', async () => {
    viewDocumentMock.mockRejectedValue(reauthRequired());
    renderButton();

    await clickDownload();

    expect(await screen.findByText('Bevestig je identiteit')).toBeInTheDocument();
    expect(
      screen.getByText('Voer je wachtwoord in om dit document te downloaden.'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Wachtwoord').closest('.whitespace-normal')).not.toBeNull();
    expect(downloads).toEqual([]);
  });

  it('downloads after a correct password', async () => {
    viewDocumentMock.mockRejectedValueOnce(reauthRequired()).mockResolvedValueOnce(PDF_DOCUMENT);
    renderButton();

    await clickDownload();
    await submitPassword('hunter2');

    expect(viewDocumentMock).toHaveBeenLastCalledWith({
      source: 'pilgrim_documents',
      documentId: 'doc-1',
      password: 'hunter2',
    });
    expect(downloads).toHaveLength(1);
    expect(screen.queryByText('Bevestig je identiteit')).not.toBeInTheDocument();
  });

  it('keeps the modal open and downloads nothing on a wrong password', async () => {
    viewDocumentMock
      .mockRejectedValueOnce(reauthRequired())
      .mockRejectedValueOnce(
        new FakeSecureDocumentError('Invalid password', 'invalid_password', HTTP_UNAUTHORIZED),
      );
    renderButton();

    await clickDownload();
    await submitPassword('wrong');

    expect(await screen.findByText('Onjuist wachtwoord. Probeer het opnieuw.')).toBeInTheDocument();
    expect(screen.getByLabelText('Wachtwoord')).toBeInTheDocument();
    expect(downloads).toEqual([]);
  });

  it('shows not found without a password field when the first attempt fails', async () => {
    viewDocumentMock.mockRejectedValue(
      new FakeSecureDocumentError('Document not found', 'not_found', 404),
    );
    renderButton();

    await clickDownload();

    expect(await screen.findByText('Document niet gevonden.')).toBeInTheDocument();
    expect(screen.queryByLabelText('Wachtwoord')).not.toBeInTheDocument();
    expect(downloads).toEqual([]);
  });

  it('shows download wording for a generic first-attempt error and can be closed', async () => {
    viewDocumentMock.mockRejectedValue(new Error('boom'));
    renderButton();

    await clickDownload();

    expect(
      await screen.findByText(
        'Het document kon niet worden gedownload. Probeer het later opnieuw.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText('Wachtwoord')).not.toBeInTheDocument();
    expect(
      screen
        .getByText('Het document kon niet worden gedownload. Probeer het later opnieuw.')
        .closest('.whitespace-normal'),
    ).not.toBeNull();
    await userEvent.click(screen.getAllByRole('button', { name: 'Sluiten' })[0]);
    expect(
      screen.queryByText('Het document kon niet worden gedownload. Probeer het later opnieuw.'),
    ).not.toBeInTheDocument();
  });
});

describe('SecureDocumentDownloadButton for a Hajj registration (card #683)', () => {
  it('asks for the document kind of the registration', async () => {
    viewDocumentMock.mockResolvedValue(PDF_DOCUMENT);
    render(
      <SecureDocumentDownloadButton
        source="hajj_registrations"
        documentId="registration-1"
        documentKind="photo"
        title="Pasfoto downloaden"
      >
        icon
      </SecureDocumentDownloadButton>,
      { wrapper },
    );

    await userEvent.click(screen.getByRole('button', { name: 'Pasfoto downloaden' }));

    expect(viewDocumentMock).toHaveBeenCalledWith({
      source: 'hajj_registrations',
      documentId: 'registration-1',
      documentKind: 'photo',
      password: undefined,
    });
  });
});
