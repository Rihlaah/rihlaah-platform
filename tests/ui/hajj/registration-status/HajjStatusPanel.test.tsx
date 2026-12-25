import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import HajjStatusPanel from '@/components/hajj/registration-status/HajjStatusPanel';

import { registrationDetail } from '../../../stubs/hajj-detail';
import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { HajjRegistrationDetail } from '@/lib/services/hajj-dashboard/hajj-dashboard-types';

const wrapper = await intlWrapper('nl');

// Card #770: the status of a registration and the actions "Geen pakket", "Annuleren" and
// "Heropenen", each confirmed in a dialog with a reason.

const mocks = vi.hoisted(() => ({ send: vi.fn() }));

vi.mock('@/lib/repositories/hajj-dashboard-client', () => ({ sendHajjRequest: mocks.send }));

function renderPanel(overrides: Partial<HajjRegistrationDetail> = {}) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <HajjStatusPanel registration={registrationDetail(overrides)} />
    </QueryClientProvider>,
    { wrapper },
  );
}

const button = (name: string) => screen.queryByRole('button', { name });
const click = (name: string) => userEvent.click(screen.getByRole('button', { name }));
const reason = () => screen.getByRole('textbox', { name: /Reden/ });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.send.mockResolvedValue({ ok: true, data: {} });
});

describe('HajjStatusPanel', () => {
  // Card #830: one request at a time, the one that applies.
  const ASK_PACKAGE = 'Vraag of klant een pakket heeft gekocht';
  const ASK_DETAILS = 'Vraag om gegevens';
  it.each([
    ['new', [ASK_PACKAGE]],
    ['no_package', [ASK_PACKAGE]],
    ['package_bought', [ASK_DETAILS]],
    ['cancelled', []],
    ['converted', []],
  ] as const)('offers the request that applies to status %s', (status, offered) => {
    renderPanel({ status });

    const shown = [ASK_PACKAGE, ASK_DETAILS].filter((name) => button(name));
    expect(shown).toEqual(offered);
  });

  it('says "opnieuw" once it was asked, per step', () => {
    renderPanel({
      status: 'package_bought',
      packageCheckRequestedAt: '2026-12-02T09:00:00Z',
      detailsRequestedAt: null,
    });
    expect(button('Vraag om gegevens')).toBeInTheDocument();
  });

  it('says "opnieuw" for details that were asked before', () => {
    renderPanel({ status: 'package_bought', detailsRequestedAt: '2026-12-04T09:00:00Z' });

    expect(button('Vraag opnieuw om gegevens')).toBeInTheDocument();
  });

  it.each([
    ['new', ['Geen pakket', 'Annuleren'], ['Heropenen']],
    ['no_package', ['Annuleren', 'Heropenen'], ['Geen pakket']],
    ['cancelled', ['Heropenen'], ['Geen pakket', 'Annuleren']],
  ] as const)('offers the actions of status %s', (status, offered, hidden) => {
    renderPanel({ status });

    for (const name of offered) {
      expect(button(name)).toBeInTheDocument();
    }
    for (const name of hidden) {
      expect(button(name)).not.toBeInTheDocument();
    }
  });

  it('shows the reason and links to the trip once converted', () => {
    renderPanel({ status: 'converted', statusReason: null, tripId: 'trip-9' });

    expect(screen.getByText('Ingedeeld')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Naar de Hadj-reis' })).toHaveAttribute(
      'href',
      '/dashboard/organisator/reizen/trip-9',
    );
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('shows why a registration has no package', () => {
    renderPanel({ status: 'no_package', statusReason: 'Geen visum' });

    expect(screen.getByText('Geen visum')).toBeInTheDocument();
  });

  it.each([
    ['Geen pakket', 'no_package'],
    ['Annuleren', 'cancel'],
  ])('needs a reason for "%s"', async (name, action) => {
    renderPanel();

    await click(name);
    expect(screen.getByRole('button', { name: 'Bevestigen' })).toBeDisabled();
    await userEvent.type(reason(), '  Op verzoek  ');
    await click('Bevestigen');

    expect(mocks.send).toHaveBeenCalledWith(
      '/api/organizer/hajj/registrations/reg-1/status',
      'POST',
      { action, reason: 'Op verzoek' },
    );
    expect(screen.queryByRole('button', { name: 'Bevestigen' })).not.toBeInTheDocument();
  });

  it('reopens without a reason', async () => {
    renderPanel({ status: 'cancelled' });

    await click('Heropenen');
    await click('Bevestigen');

    expect(mocks.send).toHaveBeenCalledWith(expect.any(String), 'POST', {
      action: 'reopen',
      reason: '',
    });
  });

  it('keeps the dialog open with the refusal', async () => {
    mocks.send.mockResolvedValue({
      ok: false,
      status: 409,
      code: 'DUPLICATE_PASSPORT',
      message: 'Dit paspoortnummer is al aangemeld.',
      fields: [],
    });
    renderPanel({ status: 'cancelled' });

    await click('Heropenen');
    await click('Bevestigen');

    expect(await screen.findByRole('alert')).toHaveTextContent('al aangemeld');
    expect(screen.getByRole('button', { name: 'Bevestigen' })).toBeEnabled();
  });

  it('closes on "Terug" without sending anything', async () => {
    renderPanel();

    await click('Annuleren');
    await click('Terug');

    expect(mocks.send).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Bevestigen' })).not.toBeInTheDocument();
  });
});

// Card #771/#773: the database writes one of five codes as the reason; any other value is the
// organiser's own words and is shown as typed, also when it looks like a code.
describe('HajjStatusPanel reason', () => {
  it.each([
    ['wrong_trip', 'Verkeerde reis'],
    ['dropped_out', 'Klant valt af'],
    ['customer', 'Doorgegeven door de klant'],
    ['trip_deleted', 'Reis verwijderd'],
    ['pilgrim_deleted', 'Pelgrim verwijderd'],
    ['season_moved_away', 'season_moved_away'],
    ['geen_visum', 'geen_visum'],
    ['Geen visum gekregen', 'Geen visum gekregen'],
    ['constructor', 'constructor'],
  ])('shows the reason %s as "%s"', (stored, shown) => {
    renderPanel({ status: 'cancelled', statusReason: stored });

    expect(screen.getByText(shown)).toBeInTheDocument();
    if (stored !== shown) {
      expect(screen.queryByText(stored)).not.toBeInTheDocument();
    }
  });
});
