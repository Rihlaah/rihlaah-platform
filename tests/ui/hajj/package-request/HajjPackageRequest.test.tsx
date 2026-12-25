import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import HajjBulkPackageRequest from '@/components/hajj/package-request/HajjBulkPackageRequest';
import HajjSendLinkButton from '@/components/hajj/package-request/HajjSendLinkButton';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { ReactElement } from 'react';

const wrapper = await intlWrapper('nl');

// Card #769: "Vraag om pakketgegevens" on the list, with a confirmation that names the count, and
// "Link (opnieuw) sturen" for one registration.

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
const openBulk = () => click('Vraag om pakketgegevens');

const result = (number: string, outcome: string) => ({
  id: number,
  registrationNumber: number,
  outcome,
});

const batch = (results: unknown[], next: string | null) => ({
  ok: true,
  data: { results, next },
});

beforeEach(() => {
  vi.resetAllMocks();
  mocks.fetch.mockResolvedValue({ count: 3 });
});

describe('HajjBulkPackageRequest', () => {
  it('asks to confirm with the number of new registrations before anything is sent', async () => {
    show(<HajjBulkPackageRequest seasonSlug="hadj 2027" />);

    await openBulk();

    expect(await screen.findByText(/3 aanmeldingen met de status Nieuw/)).toBeInTheDocument();
    expect(mocks.fetch).toHaveBeenCalledWith(
      '/api/organizer/hajj/registrations/package-links?season=hadj%202027',
    );
    expect(mocks.send).not.toHaveBeenCalled();
  });

  it('sends batch after batch and sums up, naming what did not go out', async () => {
    mocks.send
      .mockResolvedValueOnce(batch([result('HAJ-1', 'sent'), result('HAJ-2', 'failed')], 'id-2'))
      .mockResolvedValueOnce(batch([result('HAJ-3', 'skipped')], null));
    show(<HajjBulkPackageRequest seasonSlug="hadj-2027" />);
    await openBulk();

    await userEvent.click(await screen.findByRole('button', { name: 'Versturen' }));

    expect(
      await screen.findByText('Verstuurd: 1. Mislukt: 1. Overgeslagen: 1.'),
    ).toBeInTheDocument();
    expect(mocks.send.mock.calls.map((call) => call[2])).toEqual([
      { season: 'hadj-2027', after: null },
      { season: 'hadj-2027', after: 'id-2' },
    ]);
    const [failed, skipped] = screen.getAllByRole('listitem');
    expect(failed).toHaveTextContent(
      'HAJ-2: De e-mail kon niet worden verzonden. Probeer het later opnieuw.',
    );
    expect(skipped).toHaveTextContent(/^HAJ-3$/);
    expect(screen.queryByText('HAJ-1')).not.toBeInTheDocument();
  });

  it('says that the earlier link is gone only where there was one', async () => {
    mocks.send.mockResolvedValue(batch([{ ...result('HAJ-4', 'failed'), linkLost: true }], null));
    show(<HajjBulkPackageRequest seasonSlug="hadj-2027" />);
    await openBulk();

    await userEvent.click(await screen.findByRole('button', { name: 'Versturen' }));

    expect(await screen.findByRole('listitem')).toHaveTextContent(
      'HAJ-4: De e-mail kon niet worden verzonden. De eerder verstuurde link werkt niet meer: stuur de link opnieuw.',
    );
  });

  it('keeps what was sent when a batch is refused', async () => {
    mocks.send
      .mockResolvedValueOnce(batch([result('HAJ-1', 'sent')], 'id-1'))
      .mockResolvedValueOnce({ ok: false, status: 409, message: 'De module staat uit.' });
    show(<HajjBulkPackageRequest seasonSlug="hadj-2027" />);
    await openBulk();

    await userEvent.click(await screen.findByRole('button', { name: 'Versturen' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('De module staat uit.');
    expect(screen.getByText('Verstuurd: 1. Mislukt: 0. Overgeslagen: 0.')).toBeInTheDocument();
  });

  it('has nothing to send without new registrations', async () => {
    mocks.fetch.mockResolvedValue({ count: 0 });
    show(<HajjBulkPackageRequest seasonSlug="hadj-2027" />);

    await openBulk();

    expect(
      await screen.findByText('Er zijn geen aanmeldingen met de status Nieuw.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Versturen' })).not.toBeInTheDocument();
  });

  it('says that counting failed', async () => {
    mocks.fetch.mockRejectedValue(new Error('down'));
    show(<HajjBulkPackageRequest seasonSlug="hadj-2027" />);

    await openBulk();

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Versturen' })).not.toBeInTheDocument();
  });
});

describe('HajjSendLinkButton', () => {
  it('sends the link and confirms', async () => {
    mocks.send.mockResolvedValue({ ok: true, data: { ok: true } });
    show(<HajjSendLinkButton registrationId="reg/1" label="Link (opnieuw) sturen" />);

    await click('Link (opnieuw) sturen');

    expect(mocks.send).toHaveBeenCalledWith(
      '/api/organizer/hajj/registrations/reg%2F1/package-link',
      'POST',
    );
    expect(await screen.findByRole('status')).toHaveTextContent('De link is verstuurd.');
  });

  it('shows why it was not sent', async () => {
    mocks.send.mockResolvedValue({
      ok: false,
      status: 502,
      message: 'De e-mail kon niet worden verzonden.',
    });
    show(<HajjSendLinkButton registrationId="reg-1" label="Link sturen" />);

    await click('Link sturen');

    expect(await screen.findByRole('alert')).toHaveTextContent('niet worden verzonden');
    expect(screen.getByRole('button', { name: 'Link sturen' })).toBeEnabled();
  });
});
