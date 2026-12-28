import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';

import TripAppAccessRow from '@/components/app-access/TripAppAccessRow';

import { intlWrapper } from '../../stubs/intl-wrapper';

// Card #825: this setting can mail everyone or take access away, so nothing is stored before the
// organizer has read what it does and confirmed.

const updateSettings = vi.hoisted(() => vi.fn());
vi.mock('@/lib/repositories/trip-repository', () => ({ tripService: { updateSettings } }));

const fetchMock = vi.fn();
const onSaved = vi.fn();
let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

const answerPreview = (mailAccounts: number, losingPilgrims = 0, regainingPilgrims = 0) =>
  fetchMock.mockResolvedValue(Response.json({ mailAccounts, losingPilgrims, regainingPilgrims }));

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal('fetch', fetchMock);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  answerPreview(42);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function renderRow() {
  const trip = {
    id: 'trip-1',
    app_access_mode: 'days_before' as const,
    show_schedule_days_before_departure: 7,
  };
  render(<TripAppAccessRow trip={trip} onSaved={onSaved} />, { wrapper });
}

const daysField = () => screen.getByRole('textbox', { name: 'Dagen voor vertrek' });
const saveButtons = () => screen.getAllByRole('button', { name: 'Opslaan' });

async function typeDays(days: string) {
  await userEvent.clear(daysField());
  await userEvent.type(daysField(), days);
}

it('has nothing to save before a change', () => {
  renderRow();
  expect(saveButtons()[0]).toBeDisabled();
});

it('sends and stores nothing while typing', async () => {
  renderRow();
  await typeDays('365');
  expect(fetchMock).not.toHaveBeenCalled();
  expect(updateSettings).not.toHaveBeenCalled();
});

it('tells how many accounts get a mail and stores after the confirmation', async () => {
  renderRow();
  await typeDays('30');
  await userEvent.click(saveButtons()[0]);

  expect(await screen.findByText(/42 accounts krijgen nu een mail\. Doorgaan\?/)).toBeVisible();
  expect(fetchMock).toHaveBeenCalledWith(
    '/api/trips/trip-1/app-access-preview?mode=days_before&days=30',
  );
  expect(updateSettings).not.toHaveBeenCalled();

  await userEvent.click(saveButtons().at(-1) as HTMLElement);
  await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
  expect(updateSettings).toHaveBeenCalledWith('trip-1', {
    app_access_mode: 'days_before',
    show_schedule_days_before_departure: 30,
  });
});

it('tells how many pilgrims lose access, and cancelling stores nothing', async () => {
  answerPreview(0, 40);
  renderRow();
  await userEvent.click(screen.getByRole('radio', { name: 'Geen app-toegang' }));
  await userEvent.click(saveButtons()[0]);

  expect(
    await screen.findByText(/40 pelgrims verliezen direct de toegang tot deze reis\./),
  ).toBeVisible();
  await userEvent.click(screen.getByRole('button', { name: 'Annuleren' }));
  expect(updateSettings).not.toHaveBeenCalled();
});

it('stores nothing when the effect is unknown', async () => {
  fetchMock.mockResolvedValue(new Response(null, { status: 500 }));
  renderRow();
  await typeDays('30');
  await userEvent.click(saveButtons()[0]);

  expect(await screen.findByRole('alert')).toHaveTextContent('Er is niets opgeslagen.');
  expect(updateSettings).not.toHaveBeenCalled();
});
