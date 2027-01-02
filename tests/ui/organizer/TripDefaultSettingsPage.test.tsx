import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../../stubs/intl-wrapper';

import type { TripSettings } from '@/lib/types';

import TripDefaultSettingsPage from '@/app/dashboard/organisator/reizen/instellingen/page';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

const mutateAsync = vi.fn();
const refetch = vi.fn();
let query: { data?: TripSettings; error: Error | null; refetch: () => void };

vi.mock('@/components/layout/OrganizerHeader', () => ({ default: () => null }));
vi.mock('@/hooks/useDashboardGuard', () => ({ useDashboardGuard: () => undefined }));
vi.mock('@/hooks/queries/useCurrentUser', () => ({
  useCurrentUser: () => ({ data: { organization_id: 'org-1' }, error: null }),
}));
vi.mock('@/hooks/queries/useSettings', () => ({
  useTripSettings: () => query,
  useUpdateTripSettings: () => ({ mutateAsync, isPending: false }),
}));

const NEW_COLUMNS: Partial<TripSettings> = {
  arrival_transfer_after_landing_minutes: 60,
  intercity_departure_time: '10:00:00',
  room_count_mode: 'from_bookings',
};

function buildSettings(overrides: Partial<TripSettings> = {}): TripSettings {
  return {
    id: 'settings-1',
    organization_id: 'org-1',
    max_group_size: 15,
    notify_on_schedule_change: true,
    show_schedule_days_before_departure: 7,
    send_survey_days_after_trip: 1,
    auto_deactivate_pilgrims_days_after_trip: 14,
    payment_reminder_days_before_departure: 21,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
    ...NEW_COLUMNS,
    ...overrides,
  };
}

function useSettings(overrides: Partial<TripSettings> = {}) {
  query = { data: buildSettings(overrides), error: null, refetch };
}

const renderPage = () => render(<TripDefaultSettingsPage />, { wrapper });
const button = (name: string) => screen.getByRole('button', { name });
const save = () => userEvent.click(button('Opslaan'));
const savedWith = (values: object) =>
  expect(mutateAsync).toHaveBeenCalledWith(['settings-1', expect.objectContaining(values)]);
const field = (name: string) => screen.getByLabelText(name, { selector: 'input' });
const preview = () => within(screen.getByRole('complementary', { name: 'Zo ziet dat eruit' }));

beforeEach(() => {
  mutateAsync.mockReset().mockResolvedValue(undefined);
  refetch.mockReset();
  useSettings();
});

describe('trip default settings page (card #853)', () => {
  it('shows the three cards and saves without changes what was stored', async () => {
    renderPage();

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Standaardinstellingen voor reizen',
    );
    ['Tijden in het reisschema', 'Aantal kamers', 'Groepen, app en berichten'].forEach((name) =>
      expect(screen.getByRole('heading', { name })).toBeInTheDocument(),
    );
    await save();

    savedWith({
      max_group_size: 15,
      arrival_transfer_after_landing_minutes: 60,
      airport_transfer_before_flight_minutes: 420,
      intercity_departure_time: '10:00',
      room_count_mode: 'from_bookings',
      first_night_cutoff_time: '12:00',
    });
    expect(screen.getByText('De instellingen zijn opgeslagen.')).toBeInTheDocument();
  });

  it('shows a load error with a retry', async () => {
    query = { error: new Error('boom'), refetch };
    renderPage();

    await userEvent.click(button('Opnieuw proberen'));

    expect(refetch).toHaveBeenCalled();
  });

  it('shows a save error', async () => {
    mutateAsync.mockRejectedValue(new Error('boom'));
    renderPage();

    await save();

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Er is een fout opgetreden bij het opslaan van de instellingen',
    );
  });

  it('locks the new fields while the backend does not have the columns', async () => {
    useSettings({
      arrival_transfer_after_landing_minutes: undefined,
      intercity_departure_time: undefined,
      room_count_mode: undefined,
    });
    renderPage();

    expect(field('Bus vertrekt na de landing')).toBeDisabled();
    expect(screen.getByRole('radio', { name: 'Ik geef vooraf aantallen op' })).toBeChecked();
    expect(field('Nacht ervoor telt mee bij landing vóór')).toBeEnabled();
    await save();

    expect(mutateAsync.mock.calls[0][0][1]).not.toHaveProperty('room_count_mode');
    expect(mutateAsync.mock.calls[0][0][1]).not.toHaveProperty('bus_to_check_in_minutes');
  });
});

describe('durations and example', () => {
  it('takes a typed duration and moves the example with it', async () => {
    renderPage();
    const transfer = field('Bus vertrekt na de landing');

    await userEvent.clear(transfer);
    await userEvent.type(transfer, '1:30');

    expect(preview().getByText('04:10')).toBeInTheDocument();
    await save();
    savedWith({ arrival_transfer_after_landing_minutes: 90 });
  });

  it('steps a quarter with the buttons and the arrow keys', async () => {
    renderPage();
    const transfer = field('Bus vertrekt na de landing');

    await userEvent.click(button('Bus vertrekt na de landing verhogen'));
    expect(transfer).toHaveValue('1:15');
    await userEvent.type(transfer, '{ArrowDown}{ArrowDown}');
    expect(transfer).toHaveValue('0:45');
  });

  it.each(['24:15', 'abc', '1:75'])('never saves "%s"', async (typed) => {
    renderPage();
    const transfer = field('Bus vertrekt na de landing');

    await userEvent.clear(transfer);
    await userEvent.type(transfer, typed);

    expect(transfer).toBeInvalid();
    expect(button('Opslaan')).toBeDisabled();
  });

  it('shows the train times after the switch', async () => {
    renderPage();

    await userEvent.click(button('Trein'));

    expect(preview().getByText('Trein naar Mekka')).toBeInTheDocument();
    expect(preview().getByText('07:00')).toBeInTheDocument();
  });

  it('goes back to the Rihlaah defaults without saving', async () => {
    useSettings({ arrival_transfer_after_landing_minutes: 120, max_group_size: 20 });
    renderPage();

    await userEvent.click(button('Terug naar Rihlaah-standaard'));

    expect(field('Bus vertrekt na de landing')).toHaveValue('1:00');
    expect(mutateAsync).not.toHaveBeenCalled();
    await save();
    savedWith({ arrival_transfer_after_landing_minutes: 60, max_group_size: 20 });
  });

  it('saves the room choice', async () => {
    renderPage();

    await userEvent.click(screen.getByRole('radio', { name: 'Ik geef vooraf aantallen op' }));
    await save();

    savedWith({ room_count_mode: 'fixed' });
  });
});

describe('payment reminder (card #608)', () => {
  const reminder = () =>
    screen.getByRole('status', { name: 'Betaalherinnering, dagen voor vertrek' });

  it('reads a null value as 21 and saves the stepped value', async () => {
    useSettings({ payment_reminder_days_before_departure: null });
    renderPage();

    expect(reminder()).toHaveTextContent('21');
    await userEvent.click(button('Betaalherinnering verhogen'));
    await save();

    savedWith({ payment_reminder_days_before_departure: 22 });
  });

  it('never steps above 60', async () => {
    useSettings({ payment_reminder_days_before_departure: 60 });
    renderPage();

    await userEvent.click(button('Betaalherinnering verhogen'));

    expect(reminder()).toHaveTextContent('60');
  });

  it('refuses to save an out-of-range value with a clear message', async () => {
    useSettings({ payment_reminder_days_before_departure: 61 });
    renderPage();

    await save();

    expect(mutateAsync).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Betaalherinnering: kies een geheel aantal dagen tussen 1 en 60.',
    );
  });
});

describe('app access (cards #701 and #825)', () => {
  const access = () => screen.getByRole('combobox', { name: 'App-toegang voor pelgrims' });
  const days = () => field('Dagen voor vertrek');

  it('names the end of app access and explains that it covers guides', () => {
    renderPage();

    expect(screen.getByText('App-toegang stopt, dagen na de reis')).toBeInTheDocument();
    expect(screen.getByText(/Pelgrims en begeleiders van deze reis/)).toBeInTheDocument();
  });

  it('offers no "Geen app-toegang" as a default', () => {
    renderPage();

    expect(within(access()).getAllByRole('option')).toHaveLength(2);
    expect(screen.queryByText('Geen app-toegang')).not.toBeInTheDocument();
  });

  it('saves a typed number of days', async () => {
    renderPage();

    await userEvent.clear(days());
    await userEvent.type(days(), '365');
    await save();

    savedWith({ app_access_mode: 'days_before', show_schedule_days_before_departure: 365 });
  });

  it.each(['366', '-1', '1.5', 'abc', ' '])('refuses "%s" days', async (typed) => {
    renderPage();

    await userEvent.clear(days());
    await userEvent.type(days(), typed);

    expect(days()).toBeInvalid();
    expect(button('Opslaan')).toBeDisabled();
  });

  it('keeps the stored days when access follows the deposit', async () => {
    renderPage();

    await userEvent.clear(days());
    await userEvent.selectOptions(access(), 'after_deposit');
    await save();

    savedWith({ app_access_mode: 'after_deposit', show_schedule_days_before_departure: 7 });
  });
});

describe('first hotel night limit (card #854)', () => {
  const limit = () => field('Nacht ervoor telt mee bij landing vóór');

  it('shows a stored limit without its seconds and drops the night before', async () => {
    useSettings({ first_night_cutoff_time: '02:00:00' });
    renderPage();

    expect(limit()).toHaveValue('02:00');
    expect(preview().getByText('Inchecken')).toBeInTheDocument();
    await save();
    savedWith({ first_night_cutoff_time: '02:00' });
  });

  it('saves 12:00 for an emptied field', async () => {
    renderPage();

    fireEvent.change(limit(), { target: { value: '' } });
    await save();

    savedWith({ first_night_cutoff_time: '12:00' });
  });
});
