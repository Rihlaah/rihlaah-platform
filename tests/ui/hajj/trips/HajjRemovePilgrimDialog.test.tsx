import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import HajjRemovePilgrimDialog from '@/components/hajj/trips/HajjRemovePilgrimDialog';
import { useHajjTraveller } from '@/hooks/useHajjTraveller';

import { intlWrapper } from '../../../stubs/intl-wrapper';

const wrapper = await intlWrapper('nl');

// Card #773: removing a traveller of a converted registration from a hajj trip. The dialog knows
// beforehand whether this is the last one, and then asks why.

const mocks = vi.hoisted(() => ({
  send: vi.fn(),
  fetch: vi.fn(),
  close: vi.fn(),
  removed: vi.fn(),
}));

vi.mock('@/lib/repositories/hajj-dashboard-client', () => ({
  sendHajjRequest: mocks.send,
  fetchHajjDashboard: mocks.fetch,
}));

const PATH = '/api/organizer/hajj/trips/t-1/travellers/p-1';

function Harness({ tripId }: { tripId: string | null }) {
  const traveller = useHajjTraveller(tripId, 'p-1');
  return (
    <>
      <p>soort: {traveller.kind}</p>
      <HajjRemovePilgrimDialog
        tripId="t-1"
        pilgrim={{ id: 'p-1', name: 'Ahmed Ali' }}
        traveller={traveller}
        onClose={mocks.close}
        onRemoved={mocks.removed}
      />
    </>
  );
}

function show(tripId: string | null = 't-1') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <Harness tripId={tripId} />
    </QueryClientProvider>,
    { wrapper },
  );
}

const confirm = () => screen.getByRole('button', { name: 'Verwijderen' });
const radio = (name: RegExp) => screen.queryByRole('radio', { name });
const refused = (status: number, code: string, message: string) => ({
  ok: false,
  status,
  code,
  message,
  fields: [],
});

async function open(lastTraveller: boolean) {
  mocks.fetch.mockResolvedValue({ hajjTraveller: true, lastTraveller });
  show();
  await screen.findByText(/Ahmed Ali (komt uit|is de laatste)/);
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.send.mockResolvedValue({ ok: true, data: { status: 'converted' } });
});

describe('a traveller of a registration with others on the trip', () => {
  it('is removed after one confirmation, without a reason', async () => {
    await open(false);

    expect(mocks.fetch).toHaveBeenCalledWith(PATH);
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    await userEvent.click(confirm());

    expect(mocks.send).toHaveBeenCalledWith(PATH, 'POST', { reason: null });
    await waitFor(() => expect(mocks.close).toHaveBeenCalled());
    expect(mocks.removed).toHaveBeenCalled();
  });

  it('asks for the reason after all when the server says so', async () => {
    mocks.send.mockResolvedValueOnce(refused(422, 'REASON_REQUIRED', 'Kies een reden.'));
    await open(false);

    await userEvent.click(confirm());

    expect(await screen.findByRole('alert')).toHaveTextContent('Kies een reden.');
    expect(confirm()).toBeDisabled();
    await userEvent.click(radio(/Verkeerde reis/) as HTMLElement);
    await userEvent.click(confirm());
    expect(mocks.send).toHaveBeenLastCalledWith(PATH, 'POST', { reason: 'wrong_trip' });
  });
});

describe('the last traveller of a registration', () => {
  it('cannot be removed before a reason is chosen', async () => {
    await open(true);

    expect(radio(/Verkeerde reis/)).toBeInTheDocument();
    expect(confirm()).toBeDisabled();
    await userEvent.click(radio(/Klant valt af/) as HTMLElement);
    await userEvent.click(confirm());

    expect(mocks.send).toHaveBeenCalledWith(PATH, 'POST', { reason: 'dropped_out' });
  });
});

describe('when it does not work', () => {
  it('shows why and keeps the dialog open', async () => {
    mocks.send.mockResolvedValue(refused(409, 'HAJJ_MODULE_DISABLED', 'De module staat uit.'));
    await open(false);

    await userEvent.click(confirm());

    expect(await screen.findByRole('alert')).toHaveTextContent('De module staat uit.');
    expect(mocks.close).not.toHaveBeenCalled();
    expect(mocks.removed).not.toHaveBeenCalled();
  });

  it('says so when the request itself fails', async () => {
    mocks.send.mockRejectedValue(new Error('down'));
    await open(false);

    await userEvent.click(confirm());

    expect(await screen.findByRole('alert')).toHaveTextContent('Het verwijderen is niet gelukt.');
  });

  it('cannot confirm without knowing what kind of traveller it is', async () => {
    mocks.fetch.mockRejectedValue(new Error('down'));
    show();

    expect(await screen.findByRole('alert')).toHaveTextContent('konden niet worden opgehaald');
    expect(confirm()).toBeDisabled();
  });
});

describe('the normal removal', () => {
  it('is left alone for a pilgrim added by hand', async () => {
    mocks.fetch.mockResolvedValue({ hajjTraveller: false, lastTraveller: false });
    show();

    expect(await screen.findByText('soort: normal')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('is left alone on a trip that is no hajj trip, without asking anything', () => {
    show(null);

    expect(screen.getByText('soort: normal')).toBeInTheDocument();
    expect(mocks.fetch).not.toHaveBeenCalled();
  });
});
