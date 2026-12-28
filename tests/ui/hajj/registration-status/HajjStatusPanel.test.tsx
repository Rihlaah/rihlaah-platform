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

vi.mock('@/lib/repositories/hajj-dashboard-client', () => ({
  sendHajjRequest: mocks.send,
  fetchHajjDashboard: vi.fn(),
}));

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
const more = () => click('Meer acties');
const choose = async (name: string) => {
  await more();
  await userEvent.click(screen.getByRole('menuitem', { name }));
};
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

  it.each([
    ['not_requested', null, 'Vraag om gegevens'],
    ['requested', '2026-12-04T09:00:00Z', 'Vraag opnieuw om gegevens'],
    ['submitted', '2026-12-04T09:00:00Z', 'Vraag om ontbrekende gegevens'],
  ] as const)(
    'asks for the details by their state %s',
    (detailsState, detailsRequestedAt, name) => {
      renderPanel({ status: 'package_bought', detailsState, detailsRequestedAt });

      expect(button(name)).toBeInTheDocument();
      expect(button('Omzetten naar reis')).not.toBeInTheDocument();
    },
  );

  it('shows the status of the list beside the number', () => {
    renderPanel({ status: 'package_bought', displayStatus: 'ready', detailsState: 'complete' });

    expect(screen.getByText('Klaar om om te zetten')).toBeInTheDocument();
    expect(screen.queryByText('Pakket gekocht')).not.toBeInTheDocument();
  });

  it('asks nothing once the details are complete, but offers the conversion', () => {
    renderPanel({
      status: 'package_bought',
      detailsState: 'complete',
      detailsRequestedAt: '2026-12-04T09:00:00Z',
      packageName: 'A1800',
      packageTripName: 'Hadj 2029 - A1800',
      missing: [],
    });

    expect(button('Omzetten naar reis')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Vraag/ })).not.toBeInTheDocument();
    expect(screen.getByText(/worden pelgrims op Hadj 2029 - A1800/)).toBeInTheDocument();
    expect(screen.getByText('Compleet')).toBeInTheDocument();
    expect(screen.getByText('Stap 3 van 4')).toBeInTheDocument();
  });

  it('names what is missing once the customer handed in the details', () => {
    renderPanel({
      status: 'package_bought',
      detailsState: 'submitted',
      missing: [
        { code: 'PERSON_FIELD_MISSING', field: 'photo' },
        { code: 'PERSON_FIELD_MISSING', field: 'photo' },
        { code: 'COMPANION_OUTSIDE_COUNT', field: null },
      ],
    });

    expect(screen.getByText('Ontbreekt nog:').parentElement).toHaveTextContent(
      'Ontbreekt nog: Pasfoto, Valt buiten het gemelde aantal',
    );
  });

  it('shows the customer, the season and the number of travellers under the number', () => {
    renderPanel({ travellerCount: 2 });

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('HAJ-2027-05-0001');
    expect(screen.getByText('Hadj mei 2027 · Aisha Jansen · 2 reizigers')).toBeInTheDocument();
  });

  it.each([
    ['new', ['Klant heeft geen pakket', 'Gegevens wijzigen', 'Aanmelding annuleren']],
    [
      'package_bought',
      [
        'Klant heeft geen pakket',
        'Gegevens wijzigen',
        'Omzetten naar reis',
        'Aanmelding annuleren',
      ],
    ],
    ['no_package', ['Aanmelding heropenen', 'Gegevens wijzigen', 'Aanmelding annuleren']],
    ['cancelled', ['Gegevens wijzigen']],
  ] as const)('has the other actions of status %s in the menu', async (status, offered) => {
    renderPanel({ status });

    await more();

    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual(offered);
  });

  it('works by keyboard and gives the focus back', async () => {
    renderPanel();
    await more();

    expect(screen.getAllByRole('menuitem')[0]).toHaveFocus();
    await userEvent.keyboard('{ArrowUp}');
    expect(screen.getByRole('menuitem', { name: 'Aanmelding annuleren' })).toHaveFocus();
    await userEvent.keyboard('{Escape}');

    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(button('Meer acties')).toHaveFocus();
  });

  it('links to the trip once converted and offers nothing else', () => {
    renderPanel({ status: 'converted', statusReason: null, tripId: 'trip-9' });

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
    ['Klant heeft geen pakket', 'no_package'],
    ['Aanmelding annuleren', 'cancel'],
  ])('needs a reason for "%s"', async (name, action) => {
    renderPanel();

    await choose(name);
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

    await click('Aanmelding heropenen');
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

    await click('Aanmelding heropenen');
    await click('Bevestigen');

    expect(await screen.findByRole('alert')).toHaveTextContent('al aangemeld');
    expect(screen.getByRole('button', { name: 'Bevestigen' })).toBeEnabled();
  });

  it('closes on "Terug" without sending anything', async () => {
    renderPanel();

    await choose('Aanmelding annuleren');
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
