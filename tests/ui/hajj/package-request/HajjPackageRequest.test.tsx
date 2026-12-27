import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import HajjRequestDialog from '@/components/hajj/package-request/HajjRequestDialog';
import HajjSendLinkButton from '@/components/hajj/package-request/HajjSendLinkButton';

import { listRow } from '../../../stubs/hajj-list-row';
import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { HajjRegistrationListRow } from '@/lib/services/hajj-dashboard/hajj-dashboard-types';
import type { HajjRequestStep } from '@/lib/services/hajj-dashboard/registration-status';
import type { ReactElement } from 'react';

const wrapper = await intlWrapper('nl');

// Cards #769, #830 and #764: the request for the picked registrations, with who gets a mail and who
// does not, and the request for one registration.

const mocks = vi.hoisted(() => ({ send: vi.fn(), fetch: vi.fn() }));

vi.mock('@/lib/repositories/hajj-dashboard-client', () => ({
  sendHajjRequest: mocks.send,
  fetchHajjDashboard: mocks.fetch,
}));

function show(element: ReactElement) {
  render(<QueryClientProvider client={new QueryClient()}>{element}</QueryClientProvider>, {
    wrapper,
  });
}

const click = (name: string) => userEvent.click(screen.getByRole('button', { name }));
const PACKAGE_BUTTON = 'Vraag of klant een pakket heeft gekocht';
const PATH = '/api/organizer/hajj/registrations/package-links';
const NEW = listRow({ id: 'a', name: 'Noura Benali', registrationNumber: 'HAJ-1' });
const ASKED = listRow({
  id: 'b',
  name: 'Samira Ouali',
  packageCheckRequestedAt: '2026-12-26T12:00:00Z',
});
const BOUGHT = listRow({ id: 'c', name: 'Khadija Bouzid', status: 'package_bought' });
const finished = vi.fn();
const closed = vi.fn();

const ask = (rows: HajjRegistrationListRow[], step: HajjRequestStep = 'package_check') =>
  show(<HajjRequestDialog step={step} rows={rows} onSent={finished} onClose={closed} />);
const list = (name: string) => screen.getByRole('list', { name });

const line = (name: string, outcome: string, overrides: object = {}) => ({
  id: name,
  registrationNumber: `HAJ-${name}`,
  name,
  outcome,
  ...overrides,
});
const answer = (results: unknown[], remaining: string[] = []) => ({
  ok: true,
  data: { results, remaining },
});

beforeEach(() => {
  vi.resetAllMocks();
});

describe('HajjRequestDialog', () => {
  it('shows who gets a mail, who was asked before and who is left out', () => {
    ask([NEW, ASKED, BOUGHT]);

    expect(screen.getByRole('dialog', { name: PACKAGE_BUTTON })).toBeInTheDocument();
    expect(list('1 klant krijgt een mail')).toHaveTextContent('Noura BenaliHAJ-1');
    expect(list('1 al gevraagd op 26-12-2026 – wordt overgeslagen')).toHaveTextContent(
      'Samira Ouali',
    );
    expect(list('1 overgeslagen')).toHaveTextContent('Khadija BouzidPakket al gemeld');
    expect(mocks.send).not.toHaveBeenCalled();
  });

  it('mails who was asked before only when that is chosen', async () => {
    mocks.send.mockResolvedValue(answer([line('Noura', 'sent'), line('Samira', 'sent')]));
    ask([NEW, ASKED]);

    await userEvent.click(screen.getByRole('checkbox', { name: 'Ook opnieuw vragen' }));
    await click('Verstuur 2 mails');

    expect(mocks.send).toHaveBeenCalledWith(PATH, 'POST', {
      step: 'package_check',
      registrationIds: ['a', 'b'],
      includeAsked: true,
    });
    expect(await screen.findByRole('dialog', { name: '2 mails verstuurd' })).toBeInTheDocument();
  });

  it('skips complete details', () => {
    ask([{ ...BOUGHT, detailsState: 'complete' }], 'details');

    expect(list('1 overgeslagen')).toHaveTextContent('Gegevens al compleet');
    expect(screen.getByRole('button', { name: /^Verstuur/ })).toBeDisabled();
  });

  it('sends what is left over again and says what did not go out', async () => {
    mocks.send
      .mockResolvedValueOnce(answer([line('Noura', 'sent')], ['b', 'd']))
      .mockResolvedValueOnce(
        answer([
          line('Omar', 'failed'),
          line('Sara', 'skipped', { reason: 'cancelled' }),
          { ...line('', 'skipped', { reason: 'not_found' }), id: 'x' },
        ]),
      );
    ask([NEW, listRow({ id: 'b' }), listRow({ id: 'd' })]);

    await click('Verstuur 3 mails');

    expect(await screen.findByRole('dialog', { name: '1 mail verstuurd' })).toBeInTheDocument();
    expect(mocks.send.mock.calls.map(([, , body]) => body.registrationIds)).toEqual([
      ['a', 'b', 'd'],
      ['b', 'd'],
    ]);
    expect(list('Verstuurd aan')).toHaveTextContent('Noura');
    expect(list('1 mislukt – probeer het later opnieuw')).toHaveTextContent('Omar');
    expect(list('2 overgeslagen')).toHaveTextContent('Aanmelding geannuleerd');
    expect(list('2 overgeslagen')).toHaveTextContent('Onbekende aanmelding');
    expect(finished).toHaveBeenCalledTimes(1);
  });

  it('keeps what was sent when a request is refused', async () => {
    mocks.send
      .mockResolvedValueOnce(answer([line('Noura', 'sent')], ['b']))
      .mockResolvedValueOnce({ ok: false, status: 409, message: 'De module staat uit.' });
    ask([NEW, listRow({ id: 'b' })]);

    await click('Verstuur 2 mails');

    expect(await screen.findByRole('alert')).toHaveTextContent('De module staat uit.');
    expect(list('Verstuurd aan')).toHaveTextContent('Noura');
  });

  it('closes with Escape, but not while it sends', async () => {
    mocks.send.mockReturnValue(new Promise(() => undefined));
    ask([NEW]);

    await userEvent.keyboard('{Escape}');
    expect(closed).toHaveBeenCalledTimes(1);
    await click('Verstuur 1 mail');
    await userEvent.keyboard('{Escape}');

    expect(closed).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('status')).toHaveTextContent('Sluit deze pagina niet');
  });
});

describe('HajjSendLinkButton', () => {
  it('sends the link and confirms', async () => {
    mocks.send.mockResolvedValue({ ok: true, data: { ok: true } });
    show(<HajjSendLinkButton registrationId="reg/1" step="details" variant="again" />);

    await click('Vraag opnieuw om gegevens');

    expect(mocks.send).toHaveBeenCalledWith(
      '/api/organizer/hajj/registrations/reg%2F1/package-link',
      'POST',
      { step: 'details' },
    );
    expect(await screen.findByRole('status')).toHaveTextContent('De link is verstuurd.');
  });

  it('shows why it was not sent', async () => {
    mocks.send.mockResolvedValue({
      ok: false,
      status: 502,
      message: 'De e-mail kon niet worden verzonden.',
    });
    show(<HajjSendLinkButton registrationId="reg-1" step="package_check" />);

    await click(PACKAGE_BUTTON);

    expect(await screen.findByRole('alert')).toHaveTextContent('niet worden verzonden');
    expect(screen.getByRole('button', { name: PACKAGE_BUTTON })).toBeEnabled();
  });
});
