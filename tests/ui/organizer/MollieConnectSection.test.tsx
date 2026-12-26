import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import MollieConnectSection from '@/components/organizer/MollieConnectSection';

import { intlWrapper } from '../../stubs/intl-wrapper';

import type { Organization } from '@/lib/types';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

function buildOrganization(overrides: Partial<Organization> = {}): Organization {
  return {
    id: 'org-1',
    company_name: 'Umrah Travel BV',
    payment_processor: 'mollie',
    mollie_organization_id: null,
    mollie_profile_id: null,
    mollie_methods: {},
    ...overrides,
  } as Organization;
}

const CONNECTED = {
  mollie_organization_id: 'org_123',
  mollie_profile_id: 'pfl_1',
  mollie_organization_name: 'Umrah Travel BV',
} as const;

function renderSection(organization: Organization, connectError: string | null = null) {
  const props = {
    organization,
    connectError,
    accessTokenProvider: vi.fn(async () => 'token-1'),
    onChanged: vi.fn(),
  };
  render(<MollieConnectSection {...props} />, { wrapper });
  return props;
}

function stubFetch(body: unknown, ok = true) {
  const fetchMock = vi.fn(async () => ({ ok, json: async () => body }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('MollieConnectSection', () => {
  it('shows the Dutch failure sentence with an Opnieuw koppelen button that restarts the flow', async () => {
    const fetchMock = stubFetch({ url: 'https://my.mollie.com/oauth2/authorize?x=1' });
    renderSection(buildOrganization(), 'Je hebt de koppeling in Mollie geweigerd.');

    expect(screen.getByTestId('mollie-connect-error')).toHaveTextContent(
      'Je hebt de koppeling in Mollie geweigerd.',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Opnieuw koppelen' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(String((fetchMock.mock.calls[0] as unknown[])[0])).toContain('authorize-url');
  });

  it('offers only the connect-existing-account button when not connected', () => {
    renderSection(buildOrganization());

    expect(screen.getByTestId('mollie-status')).toHaveTextContent('Niet gekoppeld');
    expect(screen.getByRole('button', { name: 'Koppel bestaand Mollie-account' })).toBeVisible();
    expect(
      screen.queryByRole('button', { name: 'Maak Mollie-account aan' }),
    ).not.toBeInTheDocument();
  });

  it('asks to reconnect when Mollie broke the connection', () => {
    renderSection(buildOrganization({ mollie_disconnected_reason: 'invalid_grant' }));

    expect(screen.getByTestId('mollie-status')).toHaveTextContent(
      'Koppeling verbroken, opnieuw koppelen',
    );
    expect(screen.getByRole('button', { name: 'Koppel bestaand Mollie-account' })).toBeVisible();
  });

  it('deep-links to the website profile while Mollie needs data', () => {
    renderSection(buildOrganization({ ...CONNECTED, mollie_onboarding_status: 'needs-data' }));

    expect(screen.getByTestId('mollie-status')).toHaveTextContent(
      'Mollie heeft nog gegevens nodig',
    );
    expect(screen.getByRole('link', { name: 'Ga naar het Mollie-dashboard' })).toHaveAttribute(
      'href',
      'https://my.mollie.com/dashboard/org_123/settings/profiles/pfl_1',
    );
  });

  it('shows the linked Mollie account name and profile id while Mollie needs data', () => {
    renderSection(
      buildOrganization({
        ...CONNECTED,
        mollie_organization_name: 'Demo Travel',
        mollie_onboarding_status: 'needs-data',
      }),
    );

    expect(screen.getByTestId('mollie-account')).toHaveTextContent('Gekoppeld met: Demo Travel');
    expect(screen.getByTestId('mollie-account')).toHaveTextContent('Profiel-ID: pfl_1');
  });

  it('hides the account line when not connected', () => {
    renderSection(buildOrganization());

    expect(screen.queryByTestId('mollie-account')).not.toBeInTheDocument();
  });

  it('shows the review state', () => {
    renderSection(buildOrganization({ ...CONNECTED, mollie_onboarding_status: 'in-review' }));

    expect(screen.getByTestId('mollie-status')).toHaveTextContent('Mollie controleert je gegevens');
  });

  it('shows the connected account with per-method badges', () => {
    renderSection(
      buildOrganization({
        ...CONNECTED,
        mollie_onboarding_status: 'completed',
        mollie_can_receive_payments: true,
        mollie_methods: { ideal: 'activated', creditcard: 'pending-review' },
      }),
    );

    expect(screen.getByTestId('mollie-status')).toHaveTextContent(
      'Mollie is gekoppeld en actief ✔',
    );
    expect(screen.getByText('iDEAL | Wero: Actief')).toBeVisible();
    expect(screen.getByText('Bancontact: Niet actief')).toBeVisible();
    expect(screen.getByText('Creditcard: In behandeling')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Activeer betaalmethodes' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Ververs status' })).toBeVisible();
  });

  it('starts the OAuth flow with the bearer token', async () => {
    const fetchMock = stubFetch({ url: 'https://my.mollie.com/oauth2/authorize?state=s' });
    const user = userEvent.setup();
    renderSection(buildOrganization());

    await user.click(screen.getByRole('button', { name: 'Koppel bestaand Mollie-account' }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith('/api/organizer/mollie-connect/authorize-url', {
        method: 'GET',
        headers: { Authorization: 'Bearer token-1', 'X-Organization-Id': 'org-1' },
      }),
    );
  });

  it('asks for confirmation before disconnecting', async () => {
    const fetchMock = stubFetch({ connected: false });
    const user = userEvent.setup();
    const props = renderSection(
      buildOrganization({ ...CONNECTED, mollie_onboarding_status: 'in-review' }),
    );

    await user.click(screen.getByRole('button', { name: 'Ontkoppelen' }));
    expect(fetchMock).not.toHaveBeenCalled();
    await user.click(
      screen.getByRole('button', { name: 'Weet je het zeker? Ontkoppelen bevestigen' }),
    );

    await waitFor(() =>
      expect(screen.getByTestId('mollie-status')).toHaveTextContent('Niet gekoppeld'),
    );
    expect(fetchMock).toHaveBeenCalledWith('/api/organizer/mollie-connect/disconnect', {
      method: 'POST',
      headers: { Authorization: 'Bearer token-1', 'X-Organization-Id': 'org-1' },
    });
    expect(props.onChanged).toHaveBeenCalled();
  });

  it('shows the API error inside the Mollie section and clears it on retry', async () => {
    const fetchMock = stubFetch({ error: 'Mollie is niet actief voor deze organisatie' }, false);
    const user = userEvent.setup();
    renderSection(buildOrganization());

    await user.click(screen.getByRole('button', { name: 'Koppel bestaand Mollie-account' }));

    expect(await screen.findByTestId('mollie-action-error')).toHaveTextContent(
      'Mollie is niet actief voor deze organisatie',
    );
    fetchMock.mockImplementationOnce(() => new Promise(() => undefined));
    await user.click(screen.getByRole('button', { name: 'Koppel bestaand Mollie-account' }));
    await waitFor(() =>
      expect(screen.queryByTestId('mollie-action-error')).not.toBeInTheDocument(),
    );
  });
});
