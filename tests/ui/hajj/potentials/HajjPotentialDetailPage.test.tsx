import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import HajjPotentialDetailPage from '@/components/hajj/potentials/HajjPotentialDetailPage';

import { potentialDetail } from '../../../stubs/hajj-potential';
import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { HajjPotentialDetail } from '@/lib/services/hajj-potentials/potential-types';

// Card #860: one potential: status, editable fields, photos, comments, delete and move.

const mocks = vi.hoisted(() => ({
  query: vi.fn(),
  send: vi.fn(),
  push: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  notFound: vi.fn(),
  useRouter: () => ({ push: mocks.push }),
}));
vi.mock('@/hooks/useDashboardGuard', () => ({ useDashboardGuard: () => undefined }));
vi.mock('@/hooks/queries/useHajjPotentials', () => ({
  useHajjPotential: mocks.query,
  potentialApiPath: (id: string) => `/api/potentials/${id}`,
}));
vi.mock('@/lib/repositories/hajj-dashboard-client', () => ({ sendHajjRequest: mocks.send }));
vi.mock('@/lib/repositories/secure-document-repository', () => ({
  viewDocument: vi.fn(),
  SecureDocumentError: class extends Error {},
}));

let Intl: Awaited<ReturnType<typeof intlWrapper>>;
beforeAll(async () => {
  Intl = await intlWrapper('nl');
});

function loaded(data: HajjPotentialDetail) {
  mocks.query.mockReturnValue({ data, isPending: false, error: null });
}

function renderPage() {
  const client = new QueryClient();
  return render(<HajjPotentialDetailPage potentialId="pot-1" />, {
    wrapper: ({ children }) => (
      <QueryClientProvider client={client}>
        <Intl>{children}</Intl>
      </QueryClientProvider>
    ),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.send.mockResolvedValue({ ok: true, data: { ok: true } });
  loaded(potentialDetail());
});

const firstName = () => screen.getByRole('textbox', { name: 'Voornaam' });
const save = () => screen.getByRole('button', { name: 'Wijzigingen opslaan' });

describe('HajjPotentialDetailPage', () => {
  it('saves only the changed fields', async () => {
    const user = userEvent.setup();
    renderPage();
    expect(save()).toBeDisabled();

    await user.clear(firstName());
    await user.type(firstName(), 'Anass');
    await user.click(save());

    expect(mocks.send).toHaveBeenCalledWith('/api/potentials/pot-1', 'PATCH', {
      corrections: { first_name: 'Anass' },
    });
    expect(await screen.findByText('De wijzigingen zijn opgeslagen.')).toBeInTheDocument();
  });

  it('keeps what is being typed when the data is read again', async () => {
    const user = userEvent.setup();
    const view = renderPage();
    await user.type(firstName(), 'x');

    loaded(potentialDetail({ typed: { first_name: 'anass', last_name: 'B' } }));
    view.rerender(<HajjPotentialDetailPage potentialId="pot-1" />);

    expect(firstName()).toHaveValue('anassx');
    expect(screen.getByRole('textbox', { name: 'Achternaam' })).toHaveValue('B');
  });

  it('shows what the customer typed next to a correction', () => {
    loaded(potentialDetail({ corrections: { first_name: 'Anass B.' } }));

    renderPage();

    expect(screen.getByText('De klant typte: anass')).toBeInTheDocument();
  });

  it('saves the chosen status at once', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole('radio', { name: 'Afgehandeld' }));

    expect(mocks.send).toHaveBeenCalledWith('/api/potentials/pot-1', 'PATCH', {
      status: 'handled',
    });
  });

  it('offers the stored photo through the secure viewer', () => {
    renderPage();

    expect(screen.getByRole('button', { name: 'Bekijken pasfoto' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Bekijken paspoortkopie' })).toBeNull();
    expect(screen.getByText('Niet aangeleverd')).toBeInTheDocument();
  });

  it('says "Niet aangeleverd" for each of the two missing photos', () => {
    loaded(potentialDetail({ hasPhoto: false, hasPassportCopy: false }));

    renderPage();

    expect(screen.getAllByText('Niet aangeleverd')).toHaveLength(2);
  });

  it('adds and deletes comments', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.type(screen.getByRole('textbox', { name: 'Nieuwe reactie' }), ' Morgen bellen ');
    await user.click(screen.getByRole('button', { name: 'Reactie plaatsen' }));
    await user.click(screen.getByRole('button', { name: 'Reactie van Sara verwijderen' }));

    expect(mocks.send).toHaveBeenCalledWith('/api/potentials/pot-1/comments', 'POST', {
      body: 'Morgen bellen',
    });
    expect(mocks.send).toHaveBeenCalledWith(
      '/api/potentials/pot-1/comments/c1',
      'DELETE',
      undefined,
    );
  });

  it('deletes only after a confirmation and goes back to the list', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole('button', { name: 'Potential verwijderen' }));
    expect(mocks.send).not.toHaveBeenCalled();
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Verwijderen' }),
    );

    expect(mocks.send).toHaveBeenCalledWith('/api/potentials/pot-1', 'DELETE', undefined);
    await waitFor(() =>
      expect(mocks.push).toHaveBeenCalledWith(
        '/dashboard/organisator/hadj/potentials?seizoen=hadj-2027',
      ),
    );
  });

  async function openDialog() {
    await userEvent.click(screen.getByRole('button', { name: 'Verplaatsen naar aanmeldingen' }));
    return within(screen.getByRole('dialog'));
  }

  async function moveWithoutQuestion() {
    const dialog = await openDialog();
    expect(dialog.getByRole('checkbox')).not.toBeChecked();
    await userEvent.click(dialog.getByRole('button', { name: 'Verplaatsen' }));
  }

  it('saves first, moves, and links the new registration', async () => {
    mocks.send.mockImplementation(async (path: string) => ({
      ok: true,
      data: path.endsWith('/registration') ? { id: 'reg-9', registrationNumber: 'HAJ-9' } : {},
    }));
    renderPage();
    await userEvent.type(firstName(), 'x');

    await moveWithoutQuestion();

    expect(mocks.send.mock.calls.map((call) => [call[0], call[1]])).toEqual([
      ['/api/potentials/pot-1', 'PATCH'],
      ['/api/potentials/pot-1/registration', 'POST'],
    ]);
    expect(await screen.findByRole('link', { name: 'Aanmelding openen' })).toHaveAttribute(
      'href',
      '/dashboard/organisator/hadj/registraties/reg-9',
    );
  });

  it('sends the package question only when it is ticked', async () => {
    mocks.send.mockResolvedValue({ ok: true, data: { id: 'reg-9', registrationNumber: 'HAJ-9' } });
    renderPage();

    const dialog = await openDialog();
    await userEvent.click(dialog.getByRole('checkbox', { name: /Stuur direct de pakketvraag/ }));
    await userEvent.click(dialog.getByRole('button', { name: 'Verplaatsen' }));

    await screen.findByRole('link', { name: 'Aanmelding openen' });
    expect(mocks.send).toHaveBeenLastCalledWith(
      expect.stringMatching(/reg-9\/package-link$/),
      'POST',
      { step: 'package_check' },
    );
  });

  it('says that the passport number is optional', () => {
    renderPage();

    expect(screen.getByRole('textbox', { name: 'Paspoortnummer (optioneel)' })).toBeInTheDocument();
  });

  it('marks what the registration misses', async () => {
    mocks.send.mockResolvedValue({
      ok: false,
      status: 422,
      code: 'INVALID_PAYLOAD',
      message: 'Niet alle gegevens zijn geldig.',
      fields: ['last_name', 'email'],
    });
    renderPage();

    await moveWithoutQuestion();

    expect(await screen.findByRole('alert')).toHaveTextContent('Niet alle gegevens zijn geldig.');
    const lastName = screen.getByRole('textbox', { name: 'Achternaam' });
    expect(lastName).toHaveAccessibleDescription('Vul dit veld in.');
    expect(screen.getByRole('textbox', { name: 'E-mailadres' })).toHaveAccessibleDescription(
      'Controleer dit veld.',
    );
    expect(lastName).toHaveFocus();
  });

  it("shows the season's questions", () => {
    loaded(
      potentialDetail({
        season: {
          ...potentialDetail().season,
          features: {
            ...potentialDetail().season.features,
            other: true,
            updates: true,
            questions: ['nusuk', 'call_me'],
          },
          customQuestions: [{ id: 'q1', label: 'Dieet?', kind: 'yes_no', required: false }],
        },
        typed: { registered_for: 'other', custom_answers: { q1: true } },
      }),
    );

    renderPage();

    expect(screen.getByRole('textbox', { name: 'Relatie van de contactpersoon' })).toBeVisible();
    expect(screen.getByRole('combobox', { name: 'Nusuk-account' })).toBeVisible();
    expect(screen.getByRole('checkbox', { name: 'Wil gebeld worden' })).toBeVisible();
    expect(screen.getByRole('checkbox', { name: 'Nieuws per e-mail' })).toBeVisible();
    expect(screen.getByRole('combobox', { name: 'Dieet?' })).toHaveValue('yes');
  });
});
