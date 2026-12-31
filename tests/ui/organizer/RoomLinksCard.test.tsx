import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { translatorFor } from '@/lib/i18n/server/translator';
import { queryKeys } from '@/lib/query-keys';
import RoomLinksCard, {
  type RoomLinksBooking,
} from '@/components/organizer/room-links/RoomLinksCard';

import { intlWrapper } from '../../stubs/intl-wrapper';

// Card #867: the organizer sees which rooms stay together and links bookings.

const actions = vi.hoisted(() => ({
  linkBookingsAction: vi.fn(),
  unlinkBookingAction: vi.fn(),
  setRoomUnlinkedAction: vi.fn(),
  searchLinkableBookingsAction: vi.fn(),
}));

vi.mock('@/lib/actions/booking', () => actions);

const DOUBLE = '2-persoons';
const TITLE = 'Kamers bij elkaar';
const EXPLANATION = 'Deze kamers komen dicht bij elkaar. Gekoppelde boekingen delen geen kamer.';
const ROOM_1 = 'Kamer 1 (2-persoons)';
const ROOM_2 = 'Kamer 2 (2-persoons)';
const SEARCH_LABEL = 'Zoek een boeking op naam of boekingsnummer';

function pilgrim(id: string, name: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    first_name: name,
    last_name: 'Test',
    type: 'dependent',
    person_type_label: 'Volwassenen',
    preferred_roomtype: DOUBLE as string | null,
    preferred_room_number: null as number | null,
    room_unlinked: false,
    ...overrides,
  };
}

const PILGRIMS = [
  pilgrim('p1', 'Amina', { type: 'main', preferred_room_number: 1 }),
  pilgrim('p2', 'Youssef', { preferred_room_number: 1 }),
  pilgrim('p3', 'Khadija', { preferred_room_number: 2, room_unlinked: true }),
  pilgrim('p4', 'Omar'),
  pilgrim('p5', 'Nora', { person_type_label: "Baby's", preferred_roomtype: null }),
];

const LINKED = {
  group_id: 'group-1',
  bookings: [
    { booking_id: 'booking-2', booking_number: 'BK-0002', main_booker_name: 'Fatima Jansen' },
  ],
};

const BOOKING: RoomLinksBooking = {
  id: 'booking-1',
  booking_status: 'confirmed',
  trip: { status: 'active', end_date: '2999-01-01' },
  room_inventory: [
    { room_type: DOUBLE, room_number: 1, places: 2, display_number: 1 },
    { room_type: DOUBLE, room_number: 2, places: 2, display_number: 2 },
  ],
  pilgrims: PILGRIMS,
  room_links: null,
};

const ONE_ROOM = {
  room_inventory: [{ room_type: DOUBLE, room_number: 1, places: 2, display_number: 1 }],
  pilgrims: [pilgrim('p1', 'Amina', { type: 'main', preferred_room_number: 1 })],
};

const FOUND = {
  booking_id: 'booking-3',
  booking_number: 'BK-0003',
  main_booker_name: 'Omar Haddad',
  group_id: null as string | null,
};

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

beforeEach(() => {
  actions.linkBookingsAction.mockReset().mockResolvedValue({ ok: true });
  actions.unlinkBookingAction.mockReset().mockResolvedValue({ ok: true });
  actions.setRoomUnlinkedAction.mockReset().mockResolvedValue({ ok: true });
  actions.searchLinkableBookingsAction
    .mockReset()
    .mockResolvedValue({ ok: true, bookings: [FOUND] });
});

function renderCard(booking: RoomLinksBooking = BOOKING) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const refetch = vi.spyOn(queryClient, 'invalidateQueries');
  const view = render(
    <QueryClientProvider client={queryClient}>
      <RoomLinksCard booking={booking} />
    </QueryClientProvider>,
    { wrapper },
  );
  return { ...view, refetch };
}

function button(name: string) {
  return screen.getByRole('button', { name });
}

function roomItem(title: string): HTMLElement {
  return screen.getByText(title).closest('li') as HTMLElement;
}

async function searchFor(term: string) {
  await userEvent.type(screen.getByLabelText(SEARCH_LABEL), term);
}

describe('the block itself', () => {
  it('has a title and always explains what a link means', () => {
    renderCard();

    expect(screen.getByRole('heading', { level: 2, name: TITLE })).toBeInTheDocument();
    expect(screen.getByText(EXPLANATION)).toBeInTheDocument();
  });

  it('is not there for a backend without room links', () => {
    const { container } = renderCard({ ...BOOKING, room_links: undefined });

    expect(container).toBeEmptyDOMElement();
  });

  it('keeps the linked bookings and the search without booked rooms', () => {
    renderCard({ ...BOOKING, room_inventory: undefined, room_links: LINKED });

    expect(screen.queryByText(ROOM_1)).not.toBeInTheDocument();
    expect(screen.getByText(/BK-0002/)).toBeInTheDocument();
    expect(screen.getByLabelText(SEARCH_LABEL)).toBeInTheDocument();
  });
});

describe('the rooms of the booking', () => {
  it('lists each room with its persons and a button', () => {
    renderCard();

    expect(roomItem(ROOM_1)).toHaveTextContent('Amina Test');
    expect(roomItem(ROOM_1)).toHaveTextContent('Youssef Test');
    expect(button(`Loskoppelen: ${ROOM_1}`)).toHaveTextContent('Loskoppelen');
    expect(roomItem(ROOM_2)).toHaveTextContent('Khadija Test');
    expect(roomItem(ROOM_2)).toHaveTextContent('Losgekoppeld');
  });

  it('unlinks all persons with a bed of the room and reads the booking again', async () => {
    const { refetch } = renderCard();

    await userEvent.click(button(`Loskoppelen: ${ROOM_1}`));

    expect(actions.setRoomUnlinkedAction).toHaveBeenCalledWith('booking-1', ['p1', 'p2'], true);
    expect(await screen.findByText('Opgeslagen.')).toBeInTheDocument();
    expect(refetch).toHaveBeenCalledWith({ queryKey: queryKeys.bookings.detail('booking-1') });
  });

  it('links an unlinked room again', async () => {
    renderCard();

    await userEvent.click(button(`Weer koppelen: ${ROOM_2}`));

    expect(actions.setRoomUnlinkedAction).toHaveBeenCalledWith('booking-1', ['p3'], false);
  });

  it('lists a person with a bed and no room on their own', async () => {
    renderCard();

    expect(screen.getByRole('heading', { name: 'Nog geen kamer gekozen' })).toBeInTheDocument();
    await userEvent.click(button('Loskoppelen: Omar Test'));

    expect(actions.setRoomUnlinkedAction).toHaveBeenCalledWith('booking-1', ['p4'], true);
    expect(screen.queryByText('Nora Test')).not.toBeInTheDocument();
  });

  it('offers nothing for a room nobody chose', () => {
    renderCard({ ...BOOKING, pilgrims: [pilgrim('p1', 'Amina', { preferred_room_number: 1 })] });

    expect(roomItem(ROOM_2)).toHaveTextContent('Nog niemand heeft deze kamer gekozen.');
    expect(
      screen.queryByRole('button', { name: `Loskoppelen: ${ROOM_2}` }),
    ).not.toBeInTheDocument();
  });

  it('is hidden for one room without linked bookings', () => {
    renderCard({ ...BOOKING, ...ONE_ROOM });

    expect(screen.queryByText(ROOM_1)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Loskoppelen/ })).not.toBeInTheDocument();
    expect(screen.getByLabelText(SEARCH_LABEL)).toBeInTheDocument();
  });

  it('lists the persons of a linked booking without booked rooms', () => {
    renderCard({ ...BOOKING, room_inventory: [], room_links: LINKED });

    expect(button('Loskoppelen: Omar Test')).toBeInTheDocument();
    expect(button('Weer koppelen: Khadija Test')).toBeInTheDocument();
  });

  it('is shown for one room with a linked booking', () => {
    renderCard({ ...BOOKING, ...ONE_ROOM, room_links: LINKED });

    expect(button(`Loskoppelen: ${ROOM_1}`)).toBeInTheDocument();
  });
});

describe('the linked bookings', () => {
  const linkedBooking = { ...BOOKING, room_links: LINKED };

  it('lists number and main booker and unlinks that booking', async () => {
    const { refetch } = renderCard(linkedBooking);

    expect(screen.getByText(/BK-0002/)).toHaveTextContent('Fatima Jansen');
    await userEvent.click(button('Ontkoppelen: boeking BK-0002 (Fatima Jansen)'));

    expect(actions.unlinkBookingAction).toHaveBeenCalledWith('booking-2');
    await waitFor(() => expect(refetch).toHaveBeenCalled());
  });

  it('takes this booking out of the group', async () => {
    renderCard(linkedBooking);

    await userEvent.click(button('Deze boeking ontkoppelen'));

    expect(actions.unlinkBookingAction).toHaveBeenCalledWith('booking-1');
  });

  it('says so when nothing is linked and offers no unlinking', () => {
    renderCard();

    expect(screen.getByText('Nog geen gekoppelde boekingen.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /ntkoppelen/ })).not.toBeInTheDocument();
  });
});

describe('searching a booking to link', () => {
  it('asks once, after typing stops', async () => {
    renderCard();

    await searchFor('omar');

    expect(await screen.findByText(/BK-0003/)).toHaveTextContent('Omar Haddad');
    expect(actions.searchLinkableBookingsAction).toHaveBeenCalledTimes(1);
    expect(actions.searchLinkableBookingsAction).toHaveBeenCalledWith('booking-1', 'omar');
    expect(screen.getByText('1 boeking gevonden.')).toBeInTheDocument();
  });

  it('asks nothing for one character', async () => {
    renderCard();

    await searchFor('o');
    await new Promise((resolve) => setTimeout(resolve, 400));

    expect(actions.searchLinkableBookingsAction).not.toHaveBeenCalled();
  });

  it('links a result and reads the booking again', async () => {
    const { refetch } = renderCard();
    await searchFor('omar');

    await userEvent.click(
      await screen.findByRole('button', { name: 'Koppelen: boeking BK-0003 (Omar Haddad)' }),
    );

    expect(actions.linkBookingsAction).toHaveBeenCalledWith('booking-1', 'booking-3');
    await waitFor(() =>
      expect(refetch).toHaveBeenCalledWith({ queryKey: queryKeys.bookings.detail('booking-1') }),
    );
  });

  it('says that a result in another group merges the groups', async () => {
    actions.searchLinkableBookingsAction.mockResolvedValue({
      ok: true,
      bookings: [{ ...FOUND, group_id: 'group-9' }],
    });
    renderCard();

    await searchFor('omar');

    expect(
      await screen.findByText(
        'Al aan andere boekingen gekoppeld. Koppelen voegt de groepen samen.',
      ),
    ).toBeInTheDocument();
  });

  it('shows an empty state when nothing matches, as for a booking of another trip', async () => {
    actions.searchLinkableBookingsAction.mockResolvedValue({ ok: true, bookings: [] });
    renderCard();

    await searchFor('BK-9999');

    expect(await screen.findByText('Geen boekingen gevonden.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Koppelen/ })).not.toBeInTheDocument();
  });

  it('announces why searching was refused', async () => {
    actions.searchLinkableBookingsAction.mockResolvedValue({
      ok: false,
      code: 'FORBIDDEN',
      error: 'Je hebt geen toegang om deze koppeling te wijzigen.',
    });
    renderCard();

    await searchFor('omar');

    expect(await screen.findByRole('alert')).toHaveTextContent('Je hebt geen toegang');
  });

  it('says that searching failed when the call breaks', async () => {
    actions.searchLinkableBookingsAction.mockRejectedValue(new Error('internal detail'));
    renderCard();

    await searchFor('omar');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Zoeken is mislukt. Probeer het opnieuw.',
    );
    expect(screen.queryByText('internal detail')).not.toBeInTheDocument();
  });
});

describe('a refused change', () => {
  it.each([
    'FORBIDDEN',
    'TRIP_ARCHIVED',
    'BOOKING_NOT_FOUND',
    'LINK_SAME_BOOKING',
    'LINK_DIFFERENT_TRIP',
    'LINK_BOOKING_CANCELLED',
    'PERSON_NOT_IN_BOOKING',
  ])('announces the sentence of %s', async (code) => {
    const translate = await translatorFor('nl', 'bookings.detail.roomLinks.errors');
    actions.linkBookingsAction.mockResolvedValue({ ok: false, code, error: translate(code) });
    renderCard();
    await searchFor('omar');

    await userEvent.click(await screen.findByRole('button', { name: /^Koppelen: / }));

    expect(await screen.findByRole('alert')).toHaveTextContent(translate(code));
    expect(screen.queryByText('Opgeslagen.')).not.toBeInTheDocument();
  });

  it('says that saving failed when the call breaks', async () => {
    actions.setRoomUnlinkedAction.mockRejectedValue(new Error('internal detail'));
    renderCard();

    await userEvent.click(button(`Loskoppelen: ${ROOM_1}`));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Opslaan is mislukt. Probeer het opnieuw.',
    );
    expect(screen.queryByText('internal detail')).not.toBeInTheDocument();
  });
});

describe('read-only', () => {
  it.each([
    ['an archived trip', { trip: { status: 'archived', end_date: '2999-01-01' } }],
    ['a trip that has ended', { trip: { status: 'active', end_date: '2000-01-01' } }],
    ['a cancelled booking', { booking_status: 'cancelled' }],
  ])('keeps the links visible for %s, without buttons or search', (_name, change) => {
    renderCard({ ...BOOKING, room_links: LINKED, ...change });

    expect(screen.getByText(/BK-0002/)).toBeInTheDocument();
    expect(roomItem(ROOM_2)).toHaveTextContent('Losgekoppeld');
    expect(within(roomItem(ROOM_1)).queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByLabelText(SEARCH_LABEL)).not.toBeInTheDocument();
  });
});
