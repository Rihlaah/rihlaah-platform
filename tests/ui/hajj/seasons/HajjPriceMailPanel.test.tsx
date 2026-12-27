import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { HajjSeasonApiError } from '@/lib/repositories/hajj-season-api-error';
import { EMPTY_SEASON_FORM_VALUES } from '@/lib/services/hajj-seasons/hajj-season-form-values';
import HajjPriceMailPanel from '@/components/hajj/seasons/HajjPriceMailPanel';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { HajjSeasonDetail } from '@/lib/services/hajj-seasons/hajj-season-types';

// Card #764: the season page says how many people wait for the prices and mails them once.

const mocks = vi.hoisted(() => ({ request: vi.fn() }));

vi.mock('@/lib/repositories/hajj-season-admin-client', () => ({
  requestHajjSeasons: mocks.request,
}));

const wrapper = await intlWrapper('nl');
const SEND = 'Prijzen zijn bekend: stuur mail';

function season(overrides: Partial<HajjSeasonDetail> = {}, updates = true): HajjSeasonDetail {
  const features = { ...EMPTY_SEASON_FORM_VALUES.features, updates };
  return {
    id: 's1',
    slug: 'hadj-mei-2027',
    name: 'Hadj mei 2027',
    status: 'published',
    values: { ...EMPTY_SEASON_FORM_VALUES, features },
    addresses: { rihlaahPath: '/hadj/x/hadj-mei-2027', rihlaahUrl: null, ownUrl: null },
    registrationCount: 0,
    waitingForPrices: 12,
    ...overrides,
  };
}

function renderPanel(value: HajjSeasonDetail) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <HajjPriceMailPanel season={value} />
    </QueryClientProvider>,
    { wrapper },
  );
}

const click = (name: string) => userEvent.click(screen.getByRole('button', { name }));

beforeEach(() => vi.resetAllMocks());

describe('HajjPriceMailPanel', () => {
  it('mails everyone after a confirmation, in as many requests as it takes', async () => {
    mocks.request
      .mockResolvedValueOnce({ sent: 10, failed: 0, waiting: 2 })
      .mockResolvedValueOnce({ sent: 2, failed: 0, waiting: 0 });
    renderPanel(season());

    expect(screen.getByText('12 personen wachten op bericht over de prijzen.')).toBeInTheDocument();
    await click(SEND);
    expect(screen.getByText(/12 personen krijgen een mail/)).toBeInTheDocument();
    expect(mocks.request).not.toHaveBeenCalled();
    await click('Ja, verstuur');

    expect(await screen.findByRole('status')).toHaveTextContent('12 mails zijn verstuurd.');
    expect(mocks.request.mock.calls).toEqual([
      ['/api/organizer/hajj/seasons/s1/price-mail', { method: 'POST' }],
      ['/api/organizer/hajj/seasons/s1/price-mail', { method: 'POST' }],
    ]);
  });

  it('does not keep trying an address that fails', async () => {
    mocks.request
      .mockResolvedValueOnce({ sent: 11, failed: 1, waiting: 1 })
      .mockRejectedValue(new Error('asked once too often'));
    renderPanel(season());

    await click(SEND);
    await click('Ja, verstuur');

    expect(await screen.findByRole('alert')).toHaveTextContent('1 mail is niet verstuurd.');
    expect(mocks.request).toHaveBeenCalledTimes(1);
  });

  it('sends nothing when the confirmation is cancelled', async () => {
    renderPanel(season());

    await click(SEND);
    await click('Annuleren');

    expect(mocks.request).not.toHaveBeenCalled();
  });

  it('says why sending is refused', async () => {
    const message = 'U heeft geen rechten om seizoenen te wijzigen.';
    mocks.request.mockRejectedValue(new HajjSeasonApiError(403, message));
    renderPanel(season());

    await click(SEND);
    await click('Ja, verstuur');

    expect(await screen.findByRole('alert')).toHaveTextContent(message);
  });

  it('asks to publish first', () => {
    renderPanel(season({ status: 'draft' }));

    expect(screen.getByText(/Publiceer het seizoen eerst/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: SEND })).toBeNull();
  });

  it('has no button when nobody waits, and is not there when visitors cannot ask', () => {
    const { container, unmount } = renderPanel(season({ waitingForPrices: 0 }));
    expect(screen.getByText('Er wacht niemand op bericht over de prijzen.')).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
    unmount();

    renderPanel(season({ waitingForPrices: 0 }, false));
    expect(container).toBeEmptyDOMElement();
  });
});
