import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import TripRoomRunButton from '@/components/organizer/trip-room-run/TripRoomRunButton';

import { intlWrapper } from '../../stubs/intl-wrapper';

import type { TripRunHotel } from '@/lib/services/room-assignment/trip-run-types';

/** Card #866: the automatic run of all hotels of a trip, from the question to the result. */

const mocks = vi.hoisted(() => ({ overview: vi.fn(), run: vi.fn(), changed: vi.fn() }));

vi.mock('@/lib/actions/trip-room-assignment', () => ({
  getTripRunOverviewAction: mocks.overview,
  runTripRoomAssignment: mocks.run,
}));

const hotel = (hotelName: string, overrides: Partial<TripRunHotel> = {}): TripRunHotel => ({
  accommodationId: hotelName.toLowerCase(),
  hotelName,
  hasAvailability: true,
  hasAssignments: false,
  ...overrides,
});
const result = (hotelName: string, overrides: object = {}) => ({
  accommodationId: hotelName.toLowerCase(),
  hotelName,
  status: 'assigned',
  assigned: 0,
  unplaced: [],
  ...overrides,
});
const unplaced = (pilgrim_id: string, reason_code: string) => ({
  pilgrim_id,
  reason_code,
  room_type: '2-persoons',
  gender: 'male',
});

const KEPT = {
  pilgrimId: 'fatima',
  name: 'Fatima el Amrani',
  bookedHotelName: 'VOCO',
  hotelName: 'The Address',
  roomNumber: '901',
};
const KEPT_LINE = 'Fatima el Amrani · geboekt VOCO · kamer 901 in The Address';
const ASSIGNED_TRIP = {
  hotels: [hotel('Anwar', { hasAssignments: true }), hotel('VOCO')],
  kept: [KEPT],
};
const DONE = { success: true, hotels: [], errors: [] };

const Intl = await intlWrapper('nl');

function renderButton(hasAvailability: boolean | null = true) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <Intl>
        <TripRoomRunButton
          tripId="trip-1"
          hasAvailability={hasAvailability}
          onRoomsChanged={mocks.changed}
        />
      </Intl>
    </QueryClientProvider>,
  );
}

const startButton = () => screen.getByRole('button', { name: 'Automatisch indelen' });

async function openQuestion(name: string) {
  renderButton();
  await userEvent.click(startButton());
  return within(await screen.findByRole('dialog', { name }));
}

async function runTo(name: string) {
  const question = await openQuestion('Kamerindeling starten?');
  await userEvent.click(question.getByRole('button', { name: 'Indelen' }));
  return within(await screen.findByRole('dialog', { name }));
}

beforeEach(() => {
  mocks.overview
    .mockReset()
    .mockResolvedValue({ hotels: [hotel('Anwar'), hotel('VOCO')], kept: [] });
  mocks.run.mockReset().mockResolvedValue(DONE);
  mocks.changed.mockReset();
  sessionStorage.clear();
});

describe('the button', () => {
  it('is disabled with a hint when no hotel has room availability', () => {
    renderButton(false);

    expect(startButton()).toBeDisabled();
    expect(startButton()).toHaveAccessibleDescription(
      'Vul eerst bij een hotel de kamerbeschikbaarheid in.',
    );
  });

  it('gives no hint while the room availability is read', () => {
    renderButton(null);

    expect(startButton()).toBeDisabled();
    expect(screen.queryByText(/Vul eerst/)).not.toBeInTheDocument();
  });
});

describe('the question', () => {
  it('only confirms the start when nobody has a room, and names the skipped hotels', async () => {
    mocks.overview.mockResolvedValue({
      hotels: [hotel('Anwar'), hotel('VOCO', { hasAvailability: false })],
      kept: [],
    });

    const question = await openQuestion('Kamerindeling starten?');

    const names = (list: string | RegExp) =>
      within(question.getByRole('list', { name: list }))
        .getAllByRole('listitem')
        .map((item) => item.textContent);
    expect(names('Deze hotels worden ingedeeld:')).toEqual(['Anwar']);
    expect(names(/overgeslagen/)).toEqual(['VOCO']);
    expect(question.queryByRole('radio')).not.toBeInTheDocument();
    await userEvent.click(question.getByRole('button', { name: 'Indelen' }));
    expect(mocks.run).toHaveBeenCalledExactlyOnceWith('trip-1', 'rebuild');
  });

  it('asks once how to assign when a hotel has assigned pilgrims', async () => {
    mocks.overview.mockResolvedValue(ASSIGNED_TRIP);

    const question = await openQuestion('Hoe wil je indelen?');

    const group = within(question.getByRole('group', { name: 'Hoe wil je indelen?' }));
    expect(group.getAllByRole('radio')).toHaveLength(2);
    expect(group.getByRole('radio', { name: 'Alleen pelgrims zonder kamer' })).toBeChecked();
    expect(question.queryByText(KEPT_LINE)).not.toBeInTheDocument();
    await userEvent.click(question.getByRole('button', { name: 'Indelen' }));
    expect(mocks.run).toHaveBeenCalledExactlyOnceWith('trip-1', 'unplaced_only');
  });

  it('says what "Alles opnieuw" clears in all hotels and who stays, with the keyboard', async () => {
    mocks.overview.mockResolvedValue(ASSIGNED_TRIP);
    const question = await openQuestion('Hoe wil je indelen?');

    question.getByRole('radio', { name: 'Alleen pelgrims zonder kamer' }).focus();
    await userEvent.keyboard('{ArrowDown}');

    const rebuild = question.getByRole('radio', { name: 'Alles opnieuw' });
    expect(rebuild).toBeChecked();
    expect(rebuild).toHaveAccessibleDescription(
      'De kamerindeling van alle hotels wordt gewist en opnieuw opgebouwd. Ook wat je met de hand hebt verplaatst, verdwijnt. Kamers van begeleiders blijven staan.',
    );
    expect(question.getByText(KEPT_LINE)).toBeInTheDocument();
    await userEvent.click(question.getByRole('button', { name: 'Indelen' }));
    expect(mocks.run).toHaveBeenCalledExactlyOnceWith('trip-1', 'rebuild');
  });

  it('closes with Escape without running, and gives the focus back to the button', async () => {
    await openQuestion('Kamerindeling starten?');

    await userEvent.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(startButton()).toHaveFocus();
    expect(mocks.run).not.toHaveBeenCalled();
  });

  it('stays open and cannot be started twice while the run is going on', async () => {
    mocks.run.mockReturnValue(new Promise(() => {}));
    const question = await openQuestion('Kamerindeling starten?');

    await userEvent.click(question.getByRole('button', { name: 'Indelen' }));
    await userEvent.keyboard('{Escape}');

    expect(question.getByRole('button', { name: 'Bezig...' })).toBeDisabled();
    expect(question.getByRole('button', { name: 'Annuleren' })).toBeDisabled();
  });
});

describe('the result', () => {
  it('shows per hotel who is placed, who is not and why, what is skipped and what failed', async () => {
    mocks.run.mockResolvedValue({
      success: false,
      errors: [],
      hotels: [
        result('Anwar', { assigned: 12 }),
        result('VOCO', {
          assigned: 9,
          unplaced: [
            unplaced('a', 'CAPACITY_EXHAUSTED'),
            unplaced('b', 'CAPACITY_EXHAUSTED'),
            unplaced('c', 'NO_ROOM_FOR_GENDER'),
          ],
        }),
        result('Taif', { status: 'skipped_no_availability' }),
        result('Jeddah', { status: 'failed' }),
        result('Address', { status: 'failed', restoreFailed: true }),
      ],
    });

    const dialog = await runTo('Resultaat van de kamerindeling');

    const row = (name: string) => within(dialog.getByRole('listitem', { name }));
    expect(row('Anwar').getByText('Geplaatst: 12')).toBeInTheDocument();
    expect(row('Anwar').queryByText(/Niet geplaatst/)).not.toBeInTheDocument();
    expect(row('VOCO').getByText('Geplaatst: 9')).toBeInTheDocument();
    expect(row('VOCO').getByText('Niet geplaatst: 3')).toBeInTheDocument();
    expect(
      row('VOCO')
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual([
      'Geen 2-persoons meer beschikbaar. Voeg een kamer toe of kies een ander kamertype. (2)',
      'Geen kamer voor mannen beschikbaar. (1)',
    ]);
    expect(row('Taif').getByText('Overgeslagen: geen kamerbeschikbaarheid')).toBeInTheDocument();
    expect(row('Jeddah').getByText('Mislukt: de oude indeling is behouden')).toBeInTheDocument();
    expect(row('Address').getByText(/kon niet worden teruggezet/)).toBeInTheDocument();
  });

  it('reloads the rooms and forgets the pilgrims that were removed by hand', async () => {
    sessionStorage.setItem('manualRemovalLog_anwar', '[]');

    await runTo('Resultaat van de kamerindeling');

    expect(mocks.changed).toHaveBeenCalledTimes(1);
    expect(sessionStorage).toHaveLength(0);
    await userEvent.click(screen.getAllByRole('button', { name: 'Sluiten' })[0]);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('a run that is refused or fails', () => {
  const FAILED = 'Er is een fout opgetreden bij de automatische kamerindeling';

  it('says why the server refused it', async () => {
    mocks.run.mockResolvedValue({ success: false, hotels: [], errors: ['Reis gearchiveerd.'] });

    const dialog = await runTo(FAILED);

    expect(dialog.getByText('Reis gearchiveerd.')).toBeInTheDocument();
  });

  it('reloads the rooms when the connection is lost: a hotel may be done', async () => {
    mocks.run.mockRejectedValue(new Error('fetch failed'));

    const dialog = await runTo(FAILED);

    expect(dialog.queryByText('fetch failed')).not.toBeInTheDocument();
    expect(mocks.changed).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['is refused', () => Promise.resolve(null)],
    ['fails', () => Promise.reject(new Error('offline'))],
  ])('says so when reading the hotels %s', async (_name, answer) => {
    mocks.overview.mockImplementation(answer);
    renderButton();

    await userEvent.click(startButton());

    expect(await screen.findByRole('dialog', { name: FAILED })).toBeVisible();
    await waitFor(() => expect(mocks.run).not.toHaveBeenCalled());
  });
});
