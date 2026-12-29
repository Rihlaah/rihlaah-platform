import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import AccountActivationResendButton from '@/components/organizer/AccountActivationResendButton';

import { intlWrapper } from '../../stubs/intl-wrapper';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

const resendActivationByOrganizerMock = vi.hoisted(() => vi.fn());
const getSessionMock = vi.hoisted(() => vi.fn());

vi.mock('@/lib/activation/activation-api', () => ({
  resendActivationByOrganizer: resendActivationByOrganizerMock,
}));
vi.mock('@/lib/supabase/client', () => ({
  supabase: { auth: { getSession: getSessionMock } },
}));
vi.mock('sonner', () => ({ toast: { custom: vi.fn() } }));

const fetchMock = vi.fn();
const LABEL = 'Activatielink opnieuw versturen';

function statusAnswer(activated: boolean) {
  fetchMock.mockResolvedValue(new Response(JSON.stringify({ activated })));
}

function renderButton(props: { disabledReason?: string } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <AccountActivationResendButton userId="user-1" organizationId="org-1" {...props} />
    </QueryClientProvider>,
    { wrapper },
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('fetch', fetchMock);
  getSessionMock.mockResolvedValue({ data: { session: { access_token: 'organizer-token' } } });
});

describe('AccountActivationResendButton', () => {
  it('is shown for an account that is not activated yet', async () => {
    statusAnswer(false);
    renderButton();

    expect(await screen.findByRole('button', { name: LABEL })).toBeEnabled();
    expect(fetchMock).toHaveBeenCalledWith('/api/organizer/users/user-1/activation-status');
  });

  it('is hidden for an activated account', async () => {
    statusAnswer(true);
    renderButton();

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: LABEL })).not.toBeInTheDocument();
  });

  it('is hidden when the status cannot be read (e.g. another organization)', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 404 }));
    renderButton();

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: LABEL })).not.toBeInTheDocument();
  });

  it('sends organizer mode with the session token and confirms', async () => {
    statusAnswer(false);
    resendActivationByOrganizerMock.mockResolvedValue({ ok: true, data: { expiresAt: null } });
    renderButton();

    await userEvent.click(await screen.findByRole('button', { name: LABEL }));

    expect(await screen.findByRole('status')).toHaveTextContent('Nieuwe activatielink verstuurd');
    expect(resendActivationByOrganizerMock).toHaveBeenCalledWith({
      userId: 'user-1',
      organizationId: 'org-1',
      accessToken: 'organizer-token',
    });
  });

  it.each([
    ['rate_limited', '15 minuten'],
    ['send_failed', 'niet worden verstuurd'],
    ['user_not_found', 'niet bij je organisatie'],
    ['already_activated', 'al geactiveerd'],
    ['account_pages_missing', "geen accountpagina's ingesteld voor deze app"],
  ])('shows Dutch copy for %s', async (errorCode, copy) => {
    statusAnswer(false);
    resendActivationByOrganizerMock.mockResolvedValue({ ok: false, errorCode });
    renderButton();

    await userEvent.click(await screen.findByRole('button', { name: LABEL }));

    expect(await screen.findByRole('alert')).toHaveTextContent(copy);
  });

  it('is disabled with the reason as tooltip', async () => {
    statusAnswer(false);
    renderButton({ disabledReason: 'Beschikbaar vanaf 1 december 2026' });

    const button = await screen.findByRole('button', { name: LABEL });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('title', 'Beschikbaar vanaf 1 december 2026');
  });
});
