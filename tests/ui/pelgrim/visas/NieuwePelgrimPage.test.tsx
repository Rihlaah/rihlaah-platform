import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import NieuwePelgrimPage from '@/app/dashboard/organisator/pelgrims/nieuw/page';

const mocks = vi.hoisted(() => ({ createWithUser: vi.fn() }));

vi.mock('@/lib/database', () => ({
  pilgrimService: { createWithUser: mocks.createWithUser },
}));
vi.mock('@/hooks/queries/useCurrentUser', () => ({
  useCurrentUser: () => ({ data: { id: 'user-1', organization_id: 'org-1' }, isPending: false }),
}));
vi.mock('@/hooks/useDashboardGuard', () => ({ useDashboardGuard: () => undefined }));
vi.mock('@/hooks/useSessionGuard', () => ({
  useSessionGuard: () => ({
    ensureSession: async () => true,
    handleSessionExpired: () => undefined,
  }),
}));
vi.mock('@/components/layout/OrganizerHeader', () => ({ default: () => <div /> }));

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <NieuwePelgrimPage />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  mocks.createWithUser.mockReset().mockResolvedValue({ pilgrim: { id: 'new-pilgrim' } });
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ userId: 'auth-1', wasAlreadyCreated: false }),
    }),
  );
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

    await waitFor(() => expect(mocks.createWithUser).toHaveBeenCalled());
    const payload = mocks.createWithUser.mock.calls[0][0] as Record<string, unknown>;
    expect(payload).not.toHaveProperty('visa_status');
    expect(payload).not.toHaveProperty('visa_expiry_date');
    expect(payload.organization_id).toBe('org-1');
  });
});
