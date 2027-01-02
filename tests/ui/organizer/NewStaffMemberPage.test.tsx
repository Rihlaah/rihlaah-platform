import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../../stubs/intl-wrapper';

import NieuweMedewerkerPage from '@/app/dashboard/organisator/medewerkers/nieuw/page';
import NieuwePelgrimPage from '@/app/dashboard/organisator/pelgrims/nieuw/page';

// Card #869: "Nieuwe medewerker" asks for the role first; a staff pilgrim is created as staff.

const mocks = vi.hoisted(() => ({ createGuide: vi.fn(), push: vi.fn(), fetch: vi.fn() }));

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock('@/lib/actions/guides', () => ({ createGuide: mocks.createGuide }));
vi.mock('@/components/layout/OrganizerHeader', () => ({ default: () => null }));
vi.mock('@/components/organizer/OwnAppSignInNotice', () => ({ default: () => null }));
vi.mock('@/lib/supabase/client', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 't' } } }) } },
}));
vi.mock('@/hooks/queries/useOrganizations', () => ({
  useCanAddOrganizer: () => ({ data: { canAdd: true } }),
}));
vi.mock('@/hooks/useDashboardGuard', () => ({ useDashboardGuard: () => undefined }));
vi.mock('@/hooks/useOrganizationSpokenLanguages', () => ({
  useOrganizationSpokenLanguages: () => ['nl', 'ar'],
}));
vi.mock('@/hooks/useSessionGuard', () => ({
  useSessionGuard: () => ({
    ensureSession: async () => true,
    handleSessionExpired: () => undefined,
  }),
}));
vi.mock('@/hooks/queries/useCurrentUser', () => ({
  useCurrentUser: () => ({ data: { organization_id: 'org-1' }, isPending: false }),
}));

async function renderPage(page: React.ReactElement) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={queryClient}>{page}</QueryClientProvider>, {
    wrapper: await intlWrapper('nl'),
  });
}

function submitForm(container: HTMLElement) {
  fireEvent.submit(container.querySelector('form') as HTMLFormElement);
}

function sentBody(): Record<string, unknown> {
  const [, init] = mocks.fetch.mock.calls[0] as [string, RequestInit];
  return JSON.parse(init.body as string) as Record<string, unknown>;
}

function answer(status: number, body: unknown) {
  mocks.fetch.mockResolvedValue({
    ok: status < 400,
    status,
    json: () => Promise.resolve(body),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  answer(200, { success: true, pilgrim_id: 'pilgrim-1' });
  vi.stubGlobal('fetch', mocks.fetch);
});

describe('new staff member', () => {
  it('has no role selected and nothing to save until a role is chosen', async () => {
    const { container } = await renderPage(<NieuweMedewerkerPage />);

    expect(screen.getByRole('heading', { name: 'Nieuwe medewerker' })).toBeInTheDocument();
    expect(screen.getByLabelText('Rol *')).toHaveValue('');
    expect(screen.getByLabelText('Rol *')).toBeRequired();
    expect(screen.getByText(/Kies eerst een rol/)).toBeInTheDocument();
    expect(container.querySelector('form')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Aanmaken' })).not.toBeInTheDocument();
  });

  it('creates a staff pilgrim and returns to the staff list', async () => {
    const { container } = await renderPage(<NieuweMedewerkerPage />);
    await userEvent.selectOptions(screen.getByLabelText('Rol *'), 'Medereiziger');
    submitForm(container);

    await waitFor(() =>
      expect(mocks.push).toHaveBeenCalledWith('/dashboard/organisator/medewerkers'),
    );
    expect(mocks.fetch.mock.calls[0][0]).toBe('/api/pilgrims');
    expect(sentBody()).toMatchObject({ organization_id: 'org-1', is_staff: true });
    expect(mocks.createGuide).not.toHaveBeenCalled();
  });

  it('creates a guide through the guide action', async () => {
    mocks.createGuide.mockResolvedValue({ success: true, message: 'ok', guideId: 'guide-1' });
    const { container } = await renderPage(<NieuweMedewerkerPage />);
    await userEvent.selectOptions(screen.getByLabelText('Rol *'), 'Begeleider');
    submitForm(container);

    await waitFor(() => expect(mocks.createGuide).toHaveBeenCalled());
    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it('stays on the form when the address is already a pilgrim', async () => {
    answer(409, { error: 'Er bestaat al een pelgrim met dit e-mailadres.' });
    const { container } = await renderPage(<NieuweMedewerkerPage />);
    await userEvent.selectOptions(screen.getByLabelText('Rol *'), 'Medereiziger');
    submitForm(container);

    await waitFor(() => expect(container.querySelector('.text-red-800')).not.toBeNull());
    expect(mocks.push).not.toHaveBeenCalled();
  });
});

describe('new pilgrim', () => {
  it('is not staff and opens the pilgrim after creating', async () => {
    const { container } = await renderPage(<NieuwePelgrimPage />);
    submitForm(container);

    await waitFor(() =>
      expect(mocks.push).toHaveBeenCalledWith('/dashboard/organisator/pelgrims/pilgrim-1'),
    );
    expect(sentBody()).toMatchObject({ is_staff: false });
  });
});

describe('organizer roles on "Nieuwe medewerker" (#870)', () => {
  async function fill(role: string) {
    await renderPage(<NieuweMedewerkerPage />);
    await userEvent.selectOptions(screen.getByLabelText('Rol *'), role);
  }

  function posted(path: string): Record<string, unknown> {
    const call = mocks.fetch.mock.calls.find(([url]) => url === path) as [string, RequestInit];
    return JSON.parse(call[1].body as string) as Record<string, unknown>;
  }

  it('adds an organizer with the data of "Mijn organisatie"', async () => {
    answer(200, { canAdd: true });
    await fill('Organisator');
    await userEvent.type(screen.getByPlaceholderText('Voornaam'), 'Idris');
    await userEvent.type(screen.getByPlaceholderText('Achternaam'), 'Bakr');
    await userEvent.type(screen.getByPlaceholderText('E-mail'), 'idris@example.com');
    await userEvent.type(screen.getByPlaceholderText('Mobiel'), '0612345678');
    await userEvent.click(screen.getByRole('button', { name: 'Toevoegen' }));
    await waitFor(() =>
      expect(mocks.push).toHaveBeenCalledWith('/dashboard/organisator/medewerkers'),
    );
    expect(posted('/api/organisatoren')).toEqual({
      organization_id: 'org-1',
      first_name: 'Idris',
      last_name: 'Bakr',
      email: 'idris@example.com',
      mobile: '0612345678',
      status: 'active',
    });
  });

  it('adds a mobile organizer with the data of "Mijn organisatie"', async () => {
    answer(201, {});
    await fill('Mobiele organisator');
    await userEvent.type(screen.getByLabelText('Voornaam'), 'Salma');
    await userEvent.type(screen.getByLabelText('Achternaam'), 'Nur');
    await userEvent.type(screen.getByLabelText('E-mailadres'), 'salma@example.com');
    await userEvent.click(screen.getByRole('button', { name: 'Toevoegen' }));
    await waitFor(() =>
      expect(mocks.push).toHaveBeenCalledWith('/dashboard/organisator/medewerkers'),
    );
    expect(posted('/api/organizer/mobile-organizers')).toMatchObject({
      organization_id: 'org-1',
      first_name: 'Salma',
      email: 'salma@example.com',
    });
  });
});
