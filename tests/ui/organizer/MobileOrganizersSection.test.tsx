import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import MobileOrganizersSection from '@/components/organizer/mobile-organizers/MobileOrganizersSection';

import { intlWrapper } from '../../stubs/intl-wrapper';

import type { MobileOrganizer } from '@/lib/types/mobile-organizer';

// Card #817: the "Mobiele organisatoren" section of Mijn organisatie.

vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    auth: { getSession: async () => ({ data: { session: { access_token: 'token' } } }) },
  },
}));

const resend = vi.fn(async (): Promise<{ ok: boolean; errorCode?: string }> => ({ ok: true }));
vi.mock('@/lib/activation/activation-api', () => ({
  resendActivationByOrganizer: () => resend(),
}));

const ORG = 'org-1';
const BASE = '/api/organizer/mobile-organizers';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;
let organizers: MobileOrganizer[];
let writeAnswer: () => Response;
const fetchMock = vi.fn(async (_url: string, init?: RequestInit) =>
  init?.method ? writeAnswer() : Response.json({ organizers }),
);
const confirmMock = vi.fn(() => true);

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

beforeEach(() => {
  organizers = [];
  writeAnswer = () => Response.json({ success: true });
  fetchMock.mockClear();
  confirmMock.mockReset().mockReturnValue(true);
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('confirm', confirmMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function person(patch: Partial<MobileOrganizer> = {}): MobileOrganizer {
  return {
    id: 'user-1',
    firstName: 'Fatima',
    lastName: 'Ali',
    email: 'fatima@example.test',
    status: 'active',
    signedIn: true,
    otherRoles: [],
    ...patch,
  };
}

function renderSection() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const Intl = wrapper;
  render(
    <Intl>
      <QueryClientProvider client={client}>
        <MobileOrganizersSection organizationId={ORG} />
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

describe('MobileOrganizersSection', () => {
  it('explains the role and says when there is nobody', async () => {
    renderSection();

    expect(await screen.findByText('Geen mobiele organisatoren gevonden')).toBeInTheDocument();
    expect(screen.getByText(/geen toegang tot dit portaal/)).toBeInTheDocument();
  });

  it('adds a person with first name, last name and e-mail only', async () => {
    renderSection();
    await click('Toevoegen');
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
    renderSection();
    await click('Toevoegen');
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
    renderSection();
    await click('Toevoegen');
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
    renderSection();
    await click('Toevoegen');
    await userEvent.type(screen.getByLabelText('Voornaam'), 'Fatima');
    await userEvent.type(screen.getByLabelText('Achternaam'), 'Ali');
    await userEvent.type(screen.getByLabelText('E-mailadres'), 'fatima@example.test');
    await click('Toevoegen');

    await waitFor(() => expect(confirmMock).toHaveBeenCalled());
    expect(writes()).toHaveLength(1);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Voornaam')).toHaveValue('Fatima');
  });

  it('shows invited, with a new link, until the person signs in', async () => {
    organizers = [person({ signedIn: false })];
    renderSection();

    expect(await screen.findByText('Uitgenodigd')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Activatielink opnieuw versturen' }),
    ).toBeInTheDocument();
  });

  it('shows somebody who signed in as such', async () => {
    organizers = [person()];
    renderSection();

    expect(await screen.findByText('Ingelogd')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Activatielink/ })).not.toBeInTheDocument();
  });

  it.each([
    ['a link went out', { ok: true }],
    ['the address already has a password', { ok: false, errorCode: 'already_activated' }],
  ])('answers a new link the same way when %s', async (_case, outcome) => {
    organizers = [person({ signedIn: false })];
    resend.mockResolvedValueOnce(outcome);
    renderSection();
    await screen.findByText('Uitgenodigd');
    await click('Activatielink opnieuw versturen');

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Als deze persoon nog geen wachtwoord heeft',
    );
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('blocks without a question when the row holds only this role', async () => {
    organizers = [person()];
    renderSection();
    await screen.findByText('Fatima Ali');
    await click('Blokkeren');

    expect(confirmMock).not.toHaveBeenCalled();
    expect(writes()).toEqual([
      {
        url: `${BASE}/user-1`,
        method: 'PATCH',
        body: { organization_id: ORG, status: 'inactive', confirm_shared_access: false },
      },
    ]);
  });

  it('asks first when a block also counts for another role', async () => {
    organizers = [person({ otherRoles: ['guide'] })];
    confirmMock.mockReturnValueOnce(false);
    renderSection();
    await screen.findByText('Fatima Ali');
    await click('Blokkeren');
    expect(writes()).toEqual([]);

    await click('Blokkeren');

    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0]?.body).toMatchObject({ confirm_shared_access: true });
  });

  it('unblocks a blocked person', async () => {
    organizers = [person({ status: 'inactive' })];
    renderSection();
    await screen.findByText('Fatima Ali');
    await click('Deblokkeren');

    expect(writes()[0]?.body).toMatchObject({ status: 'active' });
  });

  it('removes only after a confirmation', async () => {
    organizers = [person()];
    renderSection();
    await screen.findByText('Fatima Ali');
    await click('Verwijderen');

    expect(confirmMock).toHaveBeenCalled();
    expect(writes()).toEqual([
      { url: `${BASE}/user-1?organization_id=${ORG}`, method: 'DELETE', body: undefined },
    ]);
  });
});

describe('adding without account pages (card #819)', () => {
  it('tells the organizer that no activation mail went out', async () => {
    writeAnswer = () => Response.json({ success: true, accountPagesMissing: true });
    const client = new QueryClient();
    render(
      <QueryClientProvider client={client}>
        <MobileOrganizersSection organizationId={ORG} />
      </QueryClientProvider>,
      { wrapper },
    );

    await userEvent.click(await screen.findByRole('button', { name: 'Toevoegen' }));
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
    renderSection();

    await click('Toevoegen');
    await userEvent.type(screen.getByLabelText('Voornaam'), 'Fatima');
    await userEvent.type(screen.getByLabelText('Achternaam'), 'Ali');
    await userEvent.type(screen.getByLabelText('E-mailadres'), 'fatima@example.test');
    await click('Toevoegen');

    expect(await screen.findByRole('alert')).toHaveTextContent(error);
  });
});
