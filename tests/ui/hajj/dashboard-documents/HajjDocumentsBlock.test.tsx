import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import HajjDocumentsBlock from '@/components/hajj/dashboard/HajjDocumentsBlock';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { HajjMainBookerDocuments } from '@/lib/services/hajj-dashboard/hajj-dashboard-types';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

// Card #683: the documents block of a registration. A stored file opens through the secure flow; a
// missing file the season asks for can be added with the same photo tool as the public form (without
// saving it on the organiser's device); a document the season does not ask for offers nothing.

const mocks = vi.hoisted(() => ({
  upload: vi.fn(),
  toolProps: [] as Record<string, unknown>[],
}));

vi.mock('@/lib/repositories/hajj-dashboard-client', () => ({
  uploadHajjRegistrationDocument: mocks.upload,
}));
vi.mock('@/lib/repositories/secure-document-repository', () => ({
  viewDocument: vi.fn(),
  SecureDocumentError: class extends Error {},
}));
vi.mock('@/components/hajj/photo-tool/HajjPhotoTool', () => ({
  default: (props: { kind: string; onReady: (file: File) => Promise<unknown> }) => {
    mocks.toolProps.push(props);
    const file = new File(['x'], `nusuk-${props.kind}`, { type: 'image/png' });
    return (
      <button type="button" onClick={() => void props.onReady(file)}>
        Testfoto gebruiken ({props.kind})
      </button>
    );
  },
}));

const HTTP_CONFLICT = 409;

function renderBlock(documents: HajjMainBookerDocuments | null) {
  const queryClient = new QueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <HajjDocumentsBlock registrationId="reg-1" documents={documents} />
    </QueryClientProvider>,
    { wrapper },
  );
}

function rowOf(label: string) {
  return screen.getByText(label, { selector: 'span' }).closest('li') as HTMLElement;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.toolProps = [];
});

describe('HajjDocumentsBlock states', () => {
  it('offers viewing and downloading for a present file', () => {
    renderBlock({ photo: 'present', passport: 'present' });

    expect(screen.getByRole('button', { name: 'Bekijken pasfoto' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Downloaden paspoortkopie' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Document toevoegen/ })).not.toBeInTheDocument();
  });

  it('offers "Document toevoegen" next to "Niet aangeleverd" for an addable file', () => {
    renderBlock({ photo: 'addable', passport: 'present' });

    const row = rowOf('Pasfoto');
    expect(within(row).getByText('Niet aangeleverd')).toBeInTheDocument();
    expect(
      within(row).getByRole('button', { name: 'Document toevoegen pasfoto' }),
    ).toBeInTheDocument();
  });

  it('offers nothing for a document the season does not ask for', () => {
    renderBlock({ photo: 'not_requested', passport: 'addable' });

    expect(within(rowOf('Pasfoto')).getByText('Niet aangeleverd')).toBeInTheDocument();
    expect(within(rowOf('Pasfoto')).queryByRole('button')).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Document toevoegen paspoortkopie' }),
    ).toBeInTheDocument();
  });

  it('offers nothing without a main booker', () => {
    renderBlock(null);

    expect(screen.getAllByText('Niet aangeleverd')).toHaveLength(2);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});

describe('HajjDocumentsBlock adding a document', () => {
  it('opens the photo tool of that kind without saving on the device', async () => {
    renderBlock({ photo: 'present', passport: 'addable' });

    await userEvent.click(screen.getByRole('button', { name: 'Document toevoegen paspoortkopie' }));

    expect(screen.getByRole('button', { name: 'Testfoto gebruiken (passport)' })).toBeVisible();
    expect(mocks.toolProps.at(-1)).toMatchObject({
      kind: 'passport',
      downloadOnUse: false,
      showDownload: false,
    });
  });

  it('sends the prepared file, closes the tool and confirms', async () => {
    mocks.upload.mockResolvedValue({ ok: true });
    renderBlock({ photo: 'addable', passport: 'present' });

    await userEvent.click(screen.getByRole('button', { name: 'Document toevoegen pasfoto' }));
    await userEvent.click(screen.getByRole('button', { name: 'Testfoto gebruiken (pasfoto)' }));

    expect(mocks.upload).toHaveBeenCalledWith('reg-1', 'photo', expect.any(File));
    expect(await screen.findByText('De pasfoto is toegevoegd.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Testfoto gebruiken/ })).not.toBeInTheDocument();
  });

  it('keeps the tool open and shows the refusal', async () => {
    mocks.upload.mockResolvedValue({
      ok: false,
      status: HTTP_CONFLICT,
      message: 'Dit document is al aangeleverd. Een bestaand document wordt niet vervangen.',
    });
    renderBlock({ photo: 'addable', passport: 'present' });

    await userEvent.click(screen.getByRole('button', { name: 'Document toevoegen pasfoto' }));
    await userEvent.click(screen.getByRole('button', { name: 'Testfoto gebruiken (pasfoto)' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('al aangeleverd');
    expect(screen.getByRole('button', { name: 'Testfoto gebruiken (pasfoto)' })).toBeVisible();
  });

  it('closes the tool on "Annuleren" without sending anything', async () => {
    renderBlock({ photo: 'addable', passport: 'present' });

    await userEvent.click(screen.getByRole('button', { name: 'Document toevoegen pasfoto' }));
    await userEvent.click(screen.getByRole('button', { name: 'Annuleren' }));

    expect(screen.queryByRole('button', { name: /Testfoto gebruiken/ })).not.toBeInTheDocument();
    expect(mocks.upload).not.toHaveBeenCalled();
  });
});
