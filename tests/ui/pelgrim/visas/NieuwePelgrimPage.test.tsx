import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import NieuwePelgrimPage from '@/app/dashboard/organisator/pelgrims/nieuw/page';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

const fetchMock = vi.fn();
vi.mock('@/lib/supabase/client', () => ({ supabase: {} }));
vi.mock('@/hooks/queries/useCurrentUser', () => ({
  useCurrentUser: () => ({ data: { id: 'user-1', organization_id: 'org-1' }, isPending: false }),
}));
vi.mock('@/hooks/useOrganizationSpokenLanguages', () => ({
  useOrganizationSpokenLanguages: () => ['nl', 'ar', 'sw'],
}));
vi.mock('@/hooks/useDashboardGuard', () => ({ useDashboardGuard: () => undefined }));
vi.mock('@/hooks/useSessionGuard', () => ({
  useSessionGuard: () => ({
    ensureSession: async () => true,
    handleSessionExpired: () => undefined,
  }),
}));
vi.mock('@/components/layout/OrganizerHeader', () => ({ default: () => <div /> }));
vi.mock('@/components/organizer/OwnAppSignInNotice', () => ({ default: () => null }));

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <NieuwePelgrimPage />
    </QueryClientProvider>,
    { wrapper },
  );
}

beforeEach(() => {
  fetchMock.mockReset().mockResolvedValue({
    ok: true,
    status: 200,
    json: () => Promise.resolve({ success: true, pilgrim_id: 'new-pilgrim' }),
  });
  vi.stubGlobal('fetch', fetchMock);
});

describe('NieuwePelgrimPage legacy visa fields', () => {
  it('no longer renders the visa status and visa expiry inputs', () => {
    renderPage();

    expect(screen.queryByLabelText(/Visum status/)).toBeNull();
    expect(screen.queryByLabelText(/Vervaldatum visum/)).toBeNull();
    expect(screen.queryByText(/Visum status/)).toBeNull();
    expect(screen.queryByText(/Vervaldatum visum/)).toBeNull();
    expect(screen.getByText(/Vervaldatum paspoort/)).toBeInTheDocument();
  });

  it('creates the pilgrim without any visa fields in the payload', async () => {
    const { container } = renderPage();

    fireEvent.submit(container.querySelector('form') as HTMLFormElement);

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(init.body as string) as {
      organization_id: string;
      pilgrim: Record<string, unknown>;
    };
    expect(url).toBe('/api/pilgrims');
    expect(body.pilgrim).not.toHaveProperty('visa_status');
    expect(body.pilgrim).not.toHaveProperty('visa_expiry_date');
    expect(body.organization_id).toBe('org-1');
  });

  it('never sends a password or an account id (card #587)', async () => {
    const { container } = renderPage();

    fireEvent.submit(container.querySelector('form') as HTMLFormElement);

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(init.body).not.toMatch(/password|auth_user_id/i);
    expect(fetchMock.mock.calls.map(([url]) => url)).not.toContain('/api/auth/create-user');
  });
});

describe('NieuwePelgrimPage, disabled app (card #819)', () => {
  it('shows why the server took no new pilgrim', async () => {
    const error =
      'De app van dit bedrijf is uitgeschakeld: er kunnen geen personen worden toegevoegd.';
    fetchMock.mockResolvedValue(Response.json({ code: 'APP_DISABLED', error }, { status: 409 }));
    const { container } = renderPage();

    fireEvent.submit(container.querySelector('form') as HTMLFormElement);

    expect(await screen.findByText(error)).toBeInTheDocument();
  });
});
