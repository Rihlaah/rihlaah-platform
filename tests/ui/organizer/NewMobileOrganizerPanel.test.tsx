import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import NewMobileOrganizerPanel from '@/components/organizer/staff/NewMobileOrganizerPanel';

import { intlWrapper } from '../../stubs/intl-wrapper';

// Card #817: adding an "Organisator (app)", since card #869 on "Nieuwe medewerker".

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    auth: { getSession: async () => ({ data: { session: { access_token: 'token' } } }) },
  },
}));

const ORG = 'org-1';
const BASE = '/api/organizer/mobile-organizers';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;
let writeAnswer: () => Response;
const fetchMock = vi.fn(async (_url: string, init?: RequestInit) =>
  init?.method ? writeAnswer() : Response.json({ organizers: [] }),
);
const confirmMock = vi.fn(() => true);

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

beforeEach(() => {
  writeAnswer = () => Response.json({ success: true });
  fetchMock.mockClear();
  confirmMock.mockReset().mockReturnValue(true);
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('confirm', confirmMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function renderPanel() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const Intl = wrapper;
  render(
    <Intl>
      <QueryClientProvider client={client}>
        <NewMobileOrganizerPanel organizationId={ORG} listHref="/list" />
      </QueryClientProvider>
    </Intl>,
  );
}

function writes() {
  return fetchMock.mock.calls
    .filter(([, init]) => init?.method)
    .map(([url, init]) => ({
      url,
      method: init?.method,
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    }));
}

const click = (name: string) => userEvent.click(screen.getByRole('button', { name }));

describe('new Organisator (app)', () => {
  it('adds a person with first name, last name and e-mail only', async () => {
    renderPanel();
    await userEvent.type(screen.getByLabelText('Voornaam'), 'Fatima');
    await userEvent.type(screen.getByLabelText('Achternaam'), 'Ali');
    await userEvent.type(screen.getByLabelText('E-mailadres'), 'fatima@example.test');
    await click('Toevoegen');

    expect(writes()).toEqual([
      {
        url: BASE,
        method: 'POST',
        body: {
          organization_id: ORG,
          first_name: 'Fatima',
          last_name: 'Ali',
          email: 'fatima@example.test',
        },
      },
    ]);
  });

  it('shows why the server refused', async () => {
    writeAnswer = () =>
      Response.json({ error: 'Deze persoon is al organisator.' }, { status: 409 });
    renderPanel();
    await userEvent.type(screen.getByLabelText('Voornaam'), 'Fatima');
    await userEvent.type(screen.getByLabelText('Achternaam'), 'Ali');
    await userEvent.type(screen.getByLabelText('E-mailadres'), 'fatima@example.test');
    await click('Toevoegen');

    expect(await screen.findByRole('alert')).toHaveTextContent('Deze persoon is al organisator.');
  });

  it('asks before adding somebody whose account is not active, then sends it again', async () => {
    let answers = 0;
    writeAnswer = () =>
      (answers += 1) === 1
        ? Response.json({ code: 'SHARED_ACCESS', error: 'bevestig' }, { status: 409 })
        : Response.json({ success: true });
    renderPanel();
    await userEvent.type(screen.getByLabelText('Voornaam'), 'Fatima');
    await userEvent.type(screen.getByLabelText('Achternaam'), 'Ali');
    await userEvent.type(screen.getByLabelText('E-mailadres'), 'fatima@example.test');
    await click('Toevoegen');

    await waitFor(() => expect(writes()).toHaveLength(2));
    expect(confirmMock).toHaveBeenCalledWith(expect.stringContaining('Fatima Ali'));
    expect(writes()[1]?.body).toMatchObject({ confirm_shared_access: true });
  });

  it('keeps the form and shows no error when that add is cancelled', async () => {
    writeAnswer = () =>
      Response.json({ code: 'SHARED_ACCESS', error: 'bevestig' }, { status: 409 });
    confirmMock.mockReturnValue(false);
    renderPanel();
    await userEvent.type(screen.getByLabelText('Voornaam'), 'Fatima');
    await userEvent.type(screen.getByLabelText('Achternaam'), 'Ali');
    await userEvent.type(screen.getByLabelText('E-mailadres'), 'fatima@example.test');
    await click('Toevoegen');

    await waitFor(() => expect(confirmMock).toHaveBeenCalled());
    expect(writes()).toHaveLength(1);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Voornaam')).toHaveValue('Fatima');
  });
});

describe('adding without account pages (card #819)', () => {
  it('tells the organizer that no activation mail went out', async () => {
    writeAnswer = () => Response.json({ success: true, accountPagesMissing: true });
    renderPanel();

    await userEvent.type(screen.getByLabelText('Voornaam'), 'Fatima');
    await userEvent.type(screen.getByLabelText('Achternaam'), 'Ali');
    await userEvent.type(screen.getByLabelText('E-mailadres'), 'fatima@example.test');
    await userEvent.click(screen.getByRole('button', { name: 'Toevoegen' }));

    expect(await screen.findByRole('status')).toHaveTextContent(
      "geen accountpagina's ingesteld voor deze app",
    );
  });
});

describe('adding for a disabled app (card #819)', () => {
  it('shows why the server took nobody', async () => {
    const error =
      'De app van dit bedrijf is uitgeschakeld: er kunnen geen personen worden toegevoegd.';
    writeAnswer = () => Response.json({ code: 'APP_DISABLED', error }, { status: 409 });
    renderPanel();

    await userEvent.type(screen.getByLabelText('Voornaam'), 'Fatima');
    await userEvent.type(screen.getByLabelText('Achternaam'), 'Ali');
    await userEvent.type(screen.getByLabelText('E-mailadres'), 'fatima@example.test');
    await click('Toevoegen');

    expect(await screen.findByRole('alert')).toHaveTextContent(error);
  });
});
