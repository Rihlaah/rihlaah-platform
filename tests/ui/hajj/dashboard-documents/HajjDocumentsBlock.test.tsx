import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import HajjDocumentsBlock from '@/components/hajj/dashboard/HajjDocumentsBlock';

import { detailPerson, registrationDetail } from '../../../stubs/hajj-detail';
import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { HajjRegistrationDetail } from '@/lib/services/hajj-dashboard/hajj-dashboard-types';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

// Card #683/#770: the documents of a registration: pasfoto and passport copy of every traveller and
// the Nusuk confirmation. A stored file opens through the secure flow; until the conversion a file
// can be added or replaced, with the same photo tool as the public form.

const mocks = vi.hoisted(() => ({
  upload: vi.fn(),
  viewDocument: vi.fn(),
  toolProps: [] as Record<string, unknown>[],
}));

vi.mock('@/lib/repositories/hajj-dashboard-client', () => ({
  uploadHajjRegistrationDocument: mocks.upload,
}));
vi.mock('@/lib/repositories/secure-document-repository', () => ({
  viewDocument: (params: unknown) => mocks.viewDocument(params),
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

const COMPANION = detailPerson({
  id: 'person-2',
  isMainApplicant: false,
  firstName: 'Omar',
  hasPhoto: false,
  hasPassportCopy: false,
});

function renderBlock(overrides: Partial<HajjRegistrationDetail> = {}) {
  const queryClient = new QueryClient();
  const registration = registrationDetail({
    persons: [detailPerson(), COMPANION],
    ...overrides,
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <HajjDocumentsBlock registration={registration} />
    </QueryClientProvider>,
    { wrapper },
  );
}

function groupOf(name: string) {
  return within(screen.getByRole('region', { name }));
}

const MAIN = 'Aisha Jansen (hoofdaanvrager)';
const OTHER = 'Omar Jansen';
const CONFIRMATION = 'Nusuk-bevestiging';

describe('a traveller who is no longer on the trip', () => {
  it('is marked at their documents', () => {
    renderBlock({
      status: 'converted',
      persons: [detailPerson(), { ...COMPANION, isOffTrip: true }],
    });
    expect(
      screen.getByRole('region', { name: /^Omar Jansen\s*Niet meer op de reis$/ }),
    ).toBeInTheDocument();
    expect(screen.getAllByText('Niet meer op de reis')).toHaveLength(1);
  });
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.toolProps = [];
  mocks.viewDocument.mockResolvedValue({ blob: new Blob(['x']), filename: 'x.jpg' });
  mocks.upload.mockResolvedValue({ ok: true });
});

describe('HajjDocumentsBlock states', () => {
  it('offers viewing, downloading and replacing for a stored file', () => {
    renderBlock();
    const main = groupOf(MAIN);

    expect(main.getByRole('button', { name: 'Bekijken pasfoto' })).toBeInTheDocument();
    expect(main.getByRole('button', { name: 'Downloaden paspoortkopie' })).toBeInTheDocument();
    expect(main.getByRole('button', { name: 'Vervangen pasfoto' })).toBeInTheDocument();
    expect(main.queryByRole('button', { name: /Document toevoegen/ })).not.toBeInTheDocument();
  });

  it('offers adding for every missing file of a traveller and the confirmation', () => {
    renderBlock();

    const other = groupOf(OTHER);
    expect(other.getAllByText('Niet aangeleverd')).toHaveLength(2);
    expect(other.getByRole('button', { name: 'Document toevoegen pasfoto' })).toBeInTheDocument();
    expect(
      groupOf(CONFIRMATION).getByRole('button', { name: 'Document toevoegen nusuk-bevestiging' }),
    ).toBeInTheDocument();
  });

  it('is read-only after the conversion: viewing stays, nothing to add or replace', () => {
    renderBlock({ status: 'converted', hasNusukConfirmation: true });

    expect(groupOf(MAIN).getByRole('button', { name: 'Bekijken pasfoto' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Vervangen|Document toevoegen/ })).toBeNull();
  });

  it('opens the file of a traveller with their id, and the main applicant without one', async () => {
    vi.stubGlobal(
      'open',
      vi.fn(() => ({})),
    );
    vi.stubGlobal('URL', { ...URL, createObjectURL: () => 'blob:x', revokeObjectURL: vi.fn() });
    renderBlock({ persons: [detailPerson(), { ...COMPANION, hasPhoto: true }] });

    await userEvent.click(groupOf(OTHER).getByRole('button', { name: 'Bekijken pasfoto' }));
    await userEvent.click(groupOf(MAIN).getByRole('button', { name: 'Bekijken pasfoto' }));

    expect(mocks.viewDocument.mock.calls.map(([params]) => params)).toEqual([
      expect.objectContaining({ documentKind: 'photo', personId: 'person-2' }),
      expect.objectContaining({ documentKind: 'photo', personId: undefined }),
    ]);
    vi.unstubAllGlobals();
  });
});

describe('HajjDocumentsBlock adding a document', () => {
  it('opens the photo tool of that kind without saving on the device', async () => {
    renderBlock();

    await userEvent.click(
      groupOf(OTHER).getByRole('button', { name: 'Document toevoegen paspoortkopie' }),
    );

    expect(screen.getByRole('button', { name: 'Testfoto gebruiken (passport)' })).toBeVisible();
    expect(mocks.toolProps.at(-1)).toMatchObject({
      kind: 'passport',
      downloadOnUse: false,
      showDownload: false,
    });
  });

  it('sends the prepared file for that traveller, closes the tool and confirms', async () => {
    renderBlock();

    await userEvent.click(
      groupOf(OTHER).getByRole('button', { name: 'Document toevoegen pasfoto' }),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Testfoto gebruiken (pasfoto)' }));

    expect(mocks.upload).toHaveBeenCalledWith(
      'reg-1',
      { kind: 'photo', personId: 'person-2' },
      expect.any(File),
    );
    expect(await screen.findByText('De pasfoto is toegevoegd.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Testfoto gebruiken/ })).not.toBeInTheDocument();
  });

  it('sends the chosen confirmation file', async () => {
    renderBlock();
    const file = new File(['%PDF'], 'bevestiging.pdf', { type: 'application/pdf' });

    await userEvent.click(
      screen.getByRole('button', { name: 'Document toevoegen nusuk-bevestiging' }),
    );
    await userEvent.upload(screen.getByLabelText(/Kies de Nusuk-bevestiging/), file);

    expect(mocks.upload).toHaveBeenCalledWith(
      'reg-1',
      { kind: 'nusuk_confirmation', personId: undefined },
      file,
    );
    expect(await screen.findByText('De Nusuk-bevestiging is toegevoegd.')).toBeInTheDocument();
  });

  it('keeps the tool open and shows the refusal', async () => {
    mocks.upload.mockResolvedValue({
      ok: false,
      status: HTTP_CONFLICT,
      message: 'Deze aanmelding is al ingedeeld op een reis.',
    });
    renderBlock();

    await userEvent.click(groupOf(MAIN).getByRole('button', { name: 'Vervangen pasfoto' }));
    await userEvent.click(screen.getByRole('button', { name: 'Testfoto gebruiken (pasfoto)' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('al ingedeeld');
    expect(screen.getByRole('button', { name: 'Testfoto gebruiken (pasfoto)' })).toBeVisible();
  });

  it('closes the tool on "Annuleren" without sending anything', async () => {
    renderBlock();

    await userEvent.click(groupOf(MAIN).getByRole('button', { name: 'Vervangen pasfoto' }));
    await userEvent.click(screen.getByRole('button', { name: 'Annuleren' }));

    expect(screen.queryByRole('button', { name: /Testfoto gebruiken/ })).not.toBeInTheDocument();
    expect(mocks.upload).not.toHaveBeenCalled();
  });
});
