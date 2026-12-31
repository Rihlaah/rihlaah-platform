import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { queryKeys } from '@/lib/query-keys';
import RoomChoicesCard, {
  type RoomChoicesBooking,
} from '@/components/organizer/room-choices/RoomChoicesCard';

import { intlWrapper } from '../../stubs/intl-wrapper';

// Card #865: the organizer sees and changes who shares which booked room.

const { save } = vi.hoisted(() => ({ save: vi.fn() }));

vi.mock('@/lib/actions/booking', () => ({ setBookingRoomChoices: save }));

const DOUBLE = '2-persoons';
const HINT =
  "Een gewijzigde keuze verplaatst niemand die al een kamer heeft. Dat gebeurt pas als je in de kamerindeling 'Alles opnieuw' kiest.";
const SAVE = 'Kamerverdeling opslaan';
const ROOM_1 = 'Kamer 1 (2-persoons)';
const ROOM_2 = 'Kamer 2 (2-persoons)';
const NO_CHOICE = 'Geen keuze';

function pilgrim(id: string, name: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    first_name: name,
    last_name: 'Test',
    type: 'dependent',
    person_type_label: 'Volwassenen',
    preferred_roomtype: DOUBLE as string | null,
    preferred_room_number: null as number | null,
    ...overrides,
  };
}

const PILGRIMS = [
  pilgrim('p1', 'Amina', { type: 'main', preferred_room_number: 1 }),
  pilgrim('p2', 'Youssef', { preferred_room_number: 1 }),
  pilgrim('p3', 'Khadija'),
  pilgrim('p4', 'Nora', { person_type_label: "Baby's", preferred_roomtype: null }),
];

const BOOKING: RoomChoicesBooking = {
  id: 'booking-1',
  booking_status: 'confirmed',
  trip: { status: 'active', end_date: '2999-01-01' },
  room_inventory: [
    { room_type: DOUBLE, room_number: 2, places: 2, display_number: 2 },
    { room_type: DOUBLE, room_number: 1, places: 2, display_number: 1 },
  ],
  pilgrims: PILGRIMS,
};

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

beforeEach(() => {
  save.mockReset().mockResolvedValue({ ok: true });
});

function renderCard(booking: RoomChoicesBooking = BOOKING) {
  const queryClient = new QueryClient();
  const refetch = vi.spyOn(queryClient, 'invalidateQueries');
  const view = render(
    <QueryClientProvider client={queryClient}>
      <RoomChoicesCard booking={booking} />
    </QueryClientProvider>,
    { wrapper },
  );
  return { ...view, refetch };
}

function group(title: string): HTMLElement {
  return screen.getByRole('heading', { level: 3, name: title }).closest('div') as HTMLElement;
}

function select(name: string): HTMLSelectElement {
  return screen.getByRole('combobox', { name: `${name} Test` });
}

function optionsOf(name: string) {
  return within(select(name))
    .getAllByRole('option')
    .map((option) => option.textContent);
}

async function saveChanges() {
  await userEvent.click(screen.getByRole('button', { name: SAVE }));
}

describe('the room overview of a booking', () => {
  it('shows each booked room with its places and persons', () => {
    renderCard();

    expect(screen.getByRole('heading', { level: 2, name: 'Kamerverdeling' })).toBeInTheDocument();
    expect(group(ROOM_1)).toHaveTextContent('Plaatsen bezet: 2 van 2');
    expect(within(group(ROOM_1)).getAllByRole('listitem')).toHaveLength(2);
    expect(group(ROOM_2)).toHaveTextContent('Plaatsen bezet: 0 van 2');
    expect(within(group('Nog geen kamer gekozen')).getByRole('combobox')).toBe(select('Khadija'));
    expect(screen.getByText('Nora Test').closest('li')).toHaveTextContent(
      'Nora Test: Zelfde kamer als Amina Test',
    );
  });

  it('always says that a changed choice moves nobody', () => {
    renderCard();

    expect(screen.getByText(HINT)).toBeInTheDocument();
  });

  it('offers the rooms with a free place and no choice', () => {
    renderCard();

    expect(optionsOf('Khadija')).toEqual([NO_CHOICE, ROOM_2]);
    expect(optionsOf('Amina')).toEqual([NO_CHOICE, ROOM_1, ROOM_2]);
  });

  it('explains why a person without a room type cannot choose', () => {
    renderCard({
      ...BOOKING,
      pilgrims: [pilgrim('p1', 'Amina', { preferred_roomtype: null })],
    });

    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.getByText(/Nog geen kamertype bekend/)).toBeInTheDocument();
  });

  it.each([
    ['an archived trip', { trip: { status: 'archived', end_date: '2999-01-01' } }],
    ['a trip that has ended', { trip: { status: 'active', end_date: '2000-01-01' } }],
    ['a cancelled booking', { booking_status: 'cancelled' }],
  ])('is read-only for %s', (_name, change) => {
    renderCard({ ...BOOKING, ...change });

    expect(group(ROOM_1)).toHaveTextContent('Amina Test');
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: SAVE })).not.toBeInTheDocument();
  });

  it.each([undefined, null, []])('is not there when room_inventory is %j', (inventory) => {
    const { container } = renderCard({ ...BOOKING, room_inventory: inventory });

    expect(container).toBeEmptyDOMElement();
  });
});

describe('changing a room', () => {
  it('can only be saved after a change', async () => {
    renderCard();

    expect(screen.getByRole('button', { name: SAVE })).toBeDisabled();
    await userEvent.selectOptions(select('Khadija'), ROOM_2);

    expect(screen.getByRole('button', { name: SAVE })).toBeEnabled();
  });

  it('sends only the changed persons and reads the booking again', async () => {
    const { refetch } = renderCard();

    await userEvent.selectOptions(select('Khadija'), ROOM_2);
    await saveChanges();

    expect(save).toHaveBeenCalledWith('booking-1', [{ booking_pilgrim_id: 'p3', room_number: 2 }]);
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('Kamerverdeling opgeslagen.'),
    );
    expect(refetch).toHaveBeenCalledWith({
      queryKey: queryKeys.bookings.detail('booking-1'),
    });
  });

  it('sends null for "Geen keuze"', async () => {
    renderCard();

    await userEvent.selectOptions(select('Youssef'), NO_CHOICE);
    await saveChanges();

    expect(save).toHaveBeenCalledWith('booking-1', [
      { booking_pilgrim_id: 'p2', room_number: null },
    ]);
  });

  it.each([
    'Deze reis is gearchiveerd. De kamerverdeling kan niet meer worden gewijzigd.',
    'Je hebt geen toegang om deze kamerverdeling te wijzigen.',
    'Deze kamer is al vol. Kies een andere kamer.',
    'Deze kamerkeuze klopt niet meer. Kies opnieuw een kamer.',
  ])('announces the refusal "%s" and shows the saved choices again', async (error) => {
    save.mockResolvedValue({ ok: false, code: 'ROOM_CHOICE_FULL', error });
    const { refetch } = renderCard();

    await userEvent.selectOptions(select('Khadija'), ROOM_2);
    await saveChanges();

    expect(await screen.findByRole('alert')).toHaveTextContent(error);
    expect(select('Khadija')).toHaveDisplayValue(NO_CHOICE);
    expect(refetch).toHaveBeenCalled();
  });

  it('keeps the change and says that saving failed when the call breaks', async () => {
    save.mockRejectedValue(new Error('internal detail'));
    renderCard();

    await userEvent.selectOptions(select('Khadija'), ROOM_2);
    await saveChanges();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Opslaan van de kamerverdeling is mislukt. Probeer het opnieuw.',
    );
    expect(select('Khadija')).toHaveDisplayValue(ROOM_2);
    expect(screen.queryByText('internal detail')).not.toBeInTheDocument();
  });
});
