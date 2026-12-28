import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import HajjBulkConvert from '@/components/hajj/conversion/HajjBulkConvert';

import { listRow } from '../../../stubs/hajj-list-row';
import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { HajjRegistrationListRow } from '@/lib/services/hajj-dashboard/hajj-dashboard-types';

const wrapper = await intlWrapper('nl');

// Card #772: "Omzetten" for the registrations picked in the list: a confirmation, then what
// happened per registration.

const mocks = vi.hoisted(() => ({
  send: vi.fn(),
  fetch: vi.fn(),
  finished: vi.fn(),
  closed: vi.fn(),
}));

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
    result: {
      trip: TRIP,
      persons: [],
      documents: [],
      mail: 'sent',
      mailAddress: 'a@example.com',
      ...overrides,
    },
  };
}

const answer = (results: unknown[], remaining: string[] = []) => ({
  ok: true,
  data: { results, remaining },
});

const bought = (id: string) => listRow({ id, name: `Klant ${id}`, status: 'package_bought' });

function show(ids: string[], others: HajjRegistrationListRow[] = []) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <HajjBulkConvert
        rows={[...ids.map((id) => bought(id)), ...others]}
        onFinished={mocks.finished}
        onClose={mocks.closed}
      />
    </QueryClientProvider>,
    { wrapper },
  );
}

const click = (name: string) => userEvent.click(screen.getByRole('button', { name }));

async function convert(ids: string[]) {
  show(ids);
  await click(ids.length === 1 ? 'Zet 1 aanmelding om' : `Zet ${ids.length} aanmeldingen om`);
}

beforeEach(() => {
  vi.resetAllMocks();
});

describe('HajjBulkConvert', () => {
  it('shows who is converted and who is not before anything happens', () => {
    show(['a', 'b'], [listRow({ id: 'c', name: 'Klant c' })]);

    expect(screen.getByRole('list', { name: '2 aanmeldingen worden omgezet' })).toHaveTextContent(
      'Klant b',
    );
    expect(screen.getByRole('list', { name: '1 overgeslagen' })).toHaveTextContent(
      'Klant cPakket nog niet gemeld',
    );
    expect(mocks.send).not.toHaveBeenCalled();
  });

  it('sends no more than fifty at a time', async () => {
    mocks.send.mockResolvedValue(answer([]));
    await convert(Array.from({ length: 60 }, (_, index) => `id-${index}`));

    expect(mocks.send.mock.calls.map(([, , body]) => body.ids.length)).toEqual([50, 10]);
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

    expect(await screen.findByRole('dialog', { name: '1 aanmelding omgezet' })).toBeInTheDocument();
    expect(screen.getByText('2 niet omgezet')).toBeInTheDocument();
    expect(mocks.send.mock.calls).toEqual([
      [PATH, 'POST', { ids: ['a', 'b', 'c'] }],
      [PATH, 'POST', { ids: ['b', 'c'] }],
    ]);
    expect(screen.getByRole('link', { name: 'HAJ-1' })).toHaveAttribute(
      'href',
      '/dashboard/organisator/hadj/registraties/id-HAJ-1',
    );
    expect(screen.getByText(/Ahmed Ali: het account/)).toBeInTheDocument();
    expect(screen.queryByText(/Sara Ali/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Omar Ali/)).not.toBeInTheDocument();
    expect(screen.getByText('Paspoortkopie van Ahmed Ali')).toBeInTheDocument();
    expect(
      screen.getByText('De e-mail over de reis naar a@example.com is niet verstuurd.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Aanmelding').closest('li')).toHaveTextContent('Adres (Aanmelding)');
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
    expect(screen.getByRole('dialog', { name: '1 aanmelding omgezet' })).toBeInTheDocument();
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

    expect(await screen.findByText(/Ahmed Ali: geen account gemaakt/)).toBeInTheDocument();
  });
});
