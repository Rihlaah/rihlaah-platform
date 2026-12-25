import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import HajjBulkConvert from '@/components/hajj/conversion/HajjBulkConvert';

import { intlWrapper } from '../../../stubs/intl-wrapper';

const wrapper = await intlWrapper('nl');

// Card #772: "Omzetten" for the registrations picked in the list: a confirmation, then what
// happened per registration.

const mocks = vi.hoisted(() => ({ send: vi.fn(), fetch: vi.fn(), finished: vi.fn() }));

vi.mock('@/lib/repositories/hajj-dashboard-client', () => ({
  sendHajjRequest: mocks.send,
  fetchHajjDashboard: mocks.fetch,
}));

const PATH = '/api/organizer/hajj/registrations/convert';
const TRIP = { id: 'trip-1', name: 'Hadj mei 2027', startDate: null, endDate: null };

function converted(number: string, overrides: object = {}) {
  return {
    id: `id-${number}`,
    registrationNumber: number,
    outcome: 'converted',
    result: { trip: TRIP, persons: [], documents: [], mail: 'sent', ...overrides },
  };
}

const answer = (results: unknown[], remaining: string[] = []) => ({
  ok: true,
  data: { results, remaining },
});

function show(ids: string[]) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <HajjBulkConvert selectedIds={ids} onFinished={mocks.finished} />
    </QueryClientProvider>,
    { wrapper },
  );
}

const click = (name: string) => userEvent.click(screen.getByRole('button', { name }));

async function convert(ids: string[]) {
  show(ids);
  await click(`Omzetten (${ids.length})`);
  await click('Omzetten');
}

beforeEach(() => {
  vi.resetAllMocks();
});

describe('HajjBulkConvert', () => {
  it('has no button without picked registrations', () => {
    show([]);

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('asks to confirm with the number before anything happens', async () => {
    show(['a', 'b']);

    await click('Omzetten (2)');

    expect(screen.getByText(/U zet 2 aanmeldingen om/)).toBeInTheDocument();
    expect(mocks.send).not.toHaveBeenCalled();
  });

  it('sends what is left over again and reports per registration', async () => {
    mocks.send
      .mockResolvedValueOnce(
        answer(
          [
            converted('HAJ-1', {
              persons: [
                { personId: 'p1', name: 'Ahmed Ali', account: 'failed', alreadyOnTrip: false },
                { personId: 'p2', name: 'Sara Ali', account: 'invited', alreadyOnTrip: false },
                { personId: 'p3', name: 'Omar Ali', account: 'linked', alreadyOnTrip: false },
              ],
              documents: [
                { personId: 'p1', name: 'Ahmed Ali', kind: 'passport', outcome: 'failed' },
              ],
              mail: 'failed',
            }),
          ],
          ['b', 'c'],
        ),
      )
      .mockResolvedValueOnce(
        answer([
          {
            id: 'b',
            registrationNumber: 'HAJ-2',
            outcome: 'incomplete',
            missing: [{ code: 'ADDRESS_MISSING', field: null, personId: null, personName: null }],
          },
          { id: 'c', registrationNumber: null, outcome: 'refused', message: 'Niet gevonden.' },
        ]),
      );

    await convert(['a', 'b', 'c']);

    expect(await screen.findByText('Omgezet: 1. Niet omgezet: 2.')).toBeInTheDocument();
    expect(mocks.send.mock.calls).toEqual([
      [PATH, 'POST', { ids: ['a', 'b', 'c'] }],
      [PATH, 'POST', { ids: ['b', 'c'] }],
    ]);
    expect(screen.getByRole('link', { name: 'HAJ-1' })).toHaveAttribute(
      'href',
      '/dashboard/organisator/hadj/registraties/id-HAJ-1',
    );
    expect(screen.getByText(/Ahmed Ali: Het account/)).toBeInTheDocument();
    expect(screen.queryByText(/Sara Ali/)).not.toBeInTheDocument();
    expect(
      screen.getByText('Omar Ali: Gekoppeld aan het account van de hoofdaanvrager'),
    ).toBeInTheDocument();
    expect(screen.getByText('Paspoortkopie van Ahmed Ali')).toBeInTheDocument();
    expect(screen.getByText('De e-mail over de reis is niet verstuurd.')).toBeInTheDocument();
    expect(screen.getByText('Adres')).toBeInTheDocument();
    expect(screen.getByText('Niet omgezet: Niet gevonden.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Onbekende aanmelding' })).toBeInTheDocument();
    expect(mocks.finished).toHaveBeenCalledTimes(1);
  });

  it('keeps what was done and counts the rest when a request fails', async () => {
    mocks.send
      .mockResolvedValueOnce(answer([converted('HAJ-1')], ['b', 'c']))
      .mockRejectedValueOnce(new Error('down'));

    await convert(['a', 'b', 'c']);

    expect(await screen.findByRole('alert')).toHaveTextContent('Niet verwerkt: 2.');
    expect(screen.getByText('Omgezet: 1. Niet omgezet: 0.')).toBeInTheDocument();
  });

  it('shows why the server refused the whole request', async () => {
    mocks.send.mockResolvedValue({ ok: false, status: 409, message: 'De module staat uit.' });

    await convert(['a']);

    expect(await screen.findByRole('alert')).toHaveTextContent('De module staat uit.');
  });

  it('names a traveller who got no account because the app is disabled (card #819)', async () => {
    const persons = [
      { personId: 'p1', name: 'Ahmed Ali', account: 'app_disabled', alreadyOnTrip: false },
    ];
    mocks.send.mockResolvedValue(answer([converted('HAJ-1', { persons })]));

    await convert(['a']);

    expect(await screen.findByText(/Ahmed Ali: Geen account gemaakt/)).toBeInTheDocument();
  });
});
