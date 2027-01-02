import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../../stubs/intl-wrapper';

import type { MobileOrganizer } from '@/lib/types/mobile-organizer';

import AppOrganizerPage from '@/app/dashboard/organisator/medewerkers/app-organisator/[userId]/page';

// Cards #817, #869: the page of one "Organisator (app)" on Medewerkers.

const LIST = '/dashboard/organisator/medewerkers';
const ORG = 'org-1';
const BASE = '/api/organizer/mobile-organizers';

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
  useParams: () => ({ userId: 'user-1' }),
}));
vi.mock('@/components/layout/OrganizerHeader', () => ({ default: () => null }));
vi.mock('@/hooks/useDashboardGuard', () => ({ useDashboardGuard: () => undefined }));
vi.mock('@/hooks/queries/useCurrentUser', () => ({
  useCurrentUser: () => ({ data: { organization_id: 'org-1' }, isPending: false }),
}));
vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    auth: { getSession: async () => ({ data: { session: { access_token: 'token' } } }) },
  },
}));
const resend = vi.fn(async (): Promise<{ ok: boolean; errorCode?: string }> => ({ ok: true }));
vi.mock('@/lib/activation/activation-api', () => ({
  resendActivationByOrganizer: () => resend(),
}));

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
  organizers = [person()];
  writeAnswer = () => Response.json({ success: true });
  push.mockReset();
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

async function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <AppOrganizerPage />
    </QueryClientProvider>,
    { wrapper },
  );
  await screen.findByRole('heading', { name: 'Organisator (app)' });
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

const click = async (name: string) => userEvent.click(await screen.findByRole('button', { name }));

describe('Organisator (app) page', () => {
  it('shows name, e-mail and status', async () => {
    await renderPage();

    expect(await screen.findByText('Fatima')).toBeInTheDocument();
    expect(screen.getByText('Ali')).toBeInTheDocument();
    expect(screen.getByText('fatima@example.test')).toBeInTheDocument();
    expect(screen.getByText('Actief')).toBeInTheDocument();
    expect(screen.getByText('Ingelogd')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Activatielink/ })).not.toBeInTheDocument();
  });

  it('goes back to the staff list', async () => {
    await renderPage();
    await click('Terug naar Medewerkers');

    expect(push).toHaveBeenCalledWith(LIST);
  });

  it('says when the person is not an Organisator (app)', async () => {
    organizers = [];
    await renderPage();

    expect(await screen.findByText('Organisator (app) niet gevonden.')).toBeInTheDocument();
  });

  it.each([
    ['a link went out', { ok: true }],
    ['the address already has a password', { ok: false, errorCode: 'already_activated' }],
  ])('answers a new link the same way when %s', async (_case, outcome) => {
    organizers = [person({ signedIn: false })];
    resend.mockResolvedValueOnce(outcome);
    await renderPage();
    expect(await screen.findByText('Uitgenodigd')).toBeInTheDocument();
    await click('Activatielink opnieuw versturen');

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Als deze persoon nog geen wachtwoord heeft',
    );
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('blocks without a question when the row holds only this role', async () => {
    await renderPage();
    await click('Blokkeren');

    expect(confirmMock).not.toHaveBeenCalled();
    expect(writes()).toEqual([
      {
        url: `${BASE}/user-1`,
        method: 'PATCH',
        body: { organization_id: ORG, status: 'inactive', confirm_shared_access: false },
      },
    ]);
    expect(push).not.toHaveBeenCalled();
  });

  it('asks first when a block also counts for another role', async () => {
    organizers = [person({ otherRoles: ['guide'] })];
    confirmMock.mockReturnValueOnce(false);
    await renderPage();
    await click('Blokkeren');
    expect(writes()).toEqual([]);

    await click('Blokkeren');

    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0]?.body).toMatchObject({ confirm_shared_access: true });
  });

  it('unblocks a blocked person', async () => {
    organizers = [person({ status: 'inactive' })];
    await renderPage();
    await click('Deblokkeren');

    await waitFor(() => expect(writes()[0]?.body).toMatchObject({ status: 'active' }));
  });

  it('removes only after a confirmation', async () => {
    confirmMock.mockReturnValueOnce(false);
    await renderPage();
    await click('Verwijderen');
    expect(writes()).toEqual([]);
    expect(push).not.toHaveBeenCalled();
  });

  it('returns to the list after removing', async () => {
    writeAnswer = () => {
      organizers = [];
      return Response.json({ success: true });
    };
    await renderPage();
    await click('Verwijderen');

    await waitFor(() => expect(push).toHaveBeenCalledWith(LIST));
    expect(writes()).toEqual([
      { url: `${BASE}/user-1?organization_id=${ORG}`, method: 'DELETE', body: undefined },
    ]);
    expect(screen.queryByText('Organisator (app) niet gevonden.')).not.toBeInTheDocument();
  });

  it('shows why the server refused', async () => {
    writeAnswer = () => Response.json({ error: 'Niet gelukt.' }, { status: 409 });
    await renderPage();
    await click('Verwijderen');

    expect(await screen.findByRole('alert')).toHaveTextContent('Niet gelukt.');
    expect(push).not.toHaveBeenCalled();
  });
});
