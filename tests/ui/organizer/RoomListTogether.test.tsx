import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { ExportError } from '@/lib/exports/export-errors';
import RoomListModal from '@/components/organizer/exports/RoomListModal';

import { intlWrapper } from '../../stubs/intl-wrapper';

import type { ExportAccommodation } from '@/lib/exports/export-rows';
import type { RoomListCard, RoomListCardOccupant } from '@/lib/exports/room-list-export';

// Card #867: before the export the organizer sees which rooms share a letter and
// can unlink one. The choice is the one the booking page stores.

const { checkMock, unlinkMock, tripMock } = vi.hoisted(() => ({
  checkMock: vi.fn(),
  unlinkMock: vi.fn(),
  tripMock: vi.fn(),
}));

vi.mock('@/lib/exports/room-list-export', () => ({
  checkRoomList: checkMock,
  downloadRoomList: vi.fn(),
}));
vi.mock('@/lib/actions/booking', () => ({ setRoomUnlinkedAction: unlinkMock }));
vi.mock('@/hooks/queries/useTrips', () => ({ useTrip: tripMock }));

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

const medina: ExportAccommodation = {
  id: 'acc-medina',
  hotel_name: 'Anwar',
  city: 'Medina',
  check_in_date: '2026-12-05',
  check_out_date: '2026-12-10',
  hasRoomAssignment: true,
};
const mekka: ExportAccommodation = { ...medina, id: 'acc-mekka', hotel_name: 'Hilton' };

function person(
  name: string,
  booking: string,
  overrides: Partial<RoomListCardOccupant> = {},
): RoomListCardOccupant {
  return {
    pilgrim_id: name,
    name,
    letter: null,
    yellow: false,
    bedless_label: null,
    booking_id: booking,
    booking_number: booking,
    booking_pilgrim_id: `bp-${name}`,
    link_group: null,
    unlinked: false,
    ...overrides,
  };
}

function card(
  roomId: string,
  letter: string | null,
  occupants: RoomListCardOccupant[],
  unlinked = false,
): RoomListCard {
  return { room_id: roomId, letter, yellow: false, unlinked, occupants };
}

function check(cards?: RoomListCard[]) {
  return {
    title: 'Kamerindeling',
    file_name: 'Kamerindeling.pdf',
    hotel_format: null,
    has_occupied_rooms: true,
    room_count: 2,
    pilgrim_count: 4,
    dinner_count: 0,
    bedless_count: 0,
    warning_count: 0,
    sections: [{ label: '2PK', places: 2, room_count: 2, pilgrim_count: 4, cards }],
    pilgrim_warnings: [],
    trip_warnings: [],
    room_type_warnings: [],
  };
}

const LINKED = [
  card('r1', 'A', [person('AMINA', 'b1'), person('YOUSSEF', 'b1')]),
  card('r2', 'A', [person('OMAR', 'b2')]),
];
const AFTER_UNLINK = [
  card('r1', null, [person('AMINA', 'b1'), person('YOUSSEF', 'b1')]),
  card('r2', null, [person('OMAR', 'b2', { unlinked: true })], true),
];

/** Each check of an accommodation answers its next report; the last one repeats. */
function answerInTurn(reports: Record<string, ReturnType<typeof check>[]>) {
  checkMock.mockImplementation(async ({ accommodationId }: { accommodationId: string }) => {
    const queue = reports[accommodationId];
    return queue.length > 1 ? queue.shift() : queue[0];
  });
}

beforeEach(() => {
  checkMock.mockReset();
  unlinkMock.mockReset().mockResolvedValue({ ok: true });
  tripMock.mockReset().mockReturnValue({ data: { status: 'active', end_date: '2999-01-01' } });
});

async function review(accommodations: ExportAccommodation[] = [medina]) {
  render(
    <RoomListModal tripId="trip-1" accommodations={accommodations} isOpen onClose={vi.fn()} />,
    { wrapper },
  );
  await userEvent.click(screen.getByRole('button', { name: 'Controleren' }));
  return within(await screen.findByTestId('room-list-entry-acc-medina'));
}

const checkedIds = () => checkMock.mock.calls.map(([request]) => request.accommodationId);

describe('Kamers bij elkaar in the export check', () => {
  it('shows the rooms of each letter with the names per room', async () => {
    answerInTurn({ 'acc-medina': [check(LINKED)] });
    const hotel = await review();

    expect(await hotel.findByRole('heading', { name: 'Kamers bij elkaar' })).toBeInTheDocument();
    expect(hotel.getByRole('heading', { name: 'Letter A' })).toBeInTheDocument();
    const rooms = hotel.getAllByRole('listitem');
    expect(rooms).toHaveLength(2);
    expect(rooms[0]).toHaveTextContent('2PK: AMINA, YOUSSEF');
    expect(rooms[1]).toHaveTextContent('2PK: OMAR');
    expect(hotel.getByRole('button', { name: 'Loskoppelen: AMINA, YOUSSEF' })).toBeEnabled();
  });

  it('unlinks a room, checks that hotel again and shows the new letters', async () => {
    answerInTurn({
      'acc-medina': [check(LINKED), check(AFTER_UNLINK)],
      'acc-mekka': [check(LINKED)],
    });
    const hotel = await review([medina, mekka]);
    const other = within(screen.getByTestId('room-list-entry-acc-mekka'));

    await userEvent.click(await hotel.findByRole('button', { name: 'Loskoppelen: OMAR' }));

    expect(unlinkMock).toHaveBeenCalledWith('b2', ['bp-OMAR'], true);
    expect(await hotel.findByRole('heading', { name: 'Losgekoppelde kamers' })).toBeVisible();
    expect(hotel.queryByRole('heading', { name: 'Letter A' })).not.toBeInTheDocument();
    expect(hotel.getByRole('button', { name: 'Weer koppelen: OMAR' })).toBeEnabled();
    expect(hotel.getByRole('status')).toHaveTextContent('Opgeslagen. De letters zijn bijgewerkt.');
    expect(checkedIds()).toEqual(['acc-medina', 'acc-mekka', 'acc-medina']);
    expect(other.getByRole('heading', { name: 'Letter A' })).toBeInTheDocument();
  });

  it('sends one call per booking of a shared card', async () => {
    const shared = card('r1', 'A', [person('AMINA', 'b1'), person('OMAR', 'b2')]);
    answerInTurn({ 'acc-medina': [check([shared])] });
    const hotel = await review();

    await userEvent.click(await hotel.findByRole('button', { name: 'Loskoppelen: AMINA, OMAR' }));

    expect(unlinkMock.mock.calls).toEqual([
      ['b1', ['bp-AMINA'], true],
      ['b2', ['bp-OMAR'], true],
    ]);
  });

  it('sends only the lettered booking of a room with letters behind names', async () => {
    const mixed = card('r1', null, [person('AMINA', 'b1', { letter: 'A' }), person('OMAR', 'b2')]);
    answerInTurn({ 'acc-medina': [check([mixed])] });
    const hotel = await review();

    await userEvent.click(await hotel.findByRole('button', { name: 'Loskoppelen: AMINA' }));

    expect(unlinkMock.mock.calls).toEqual([['b1', ['bp-AMINA'], true]]);
  });

  it('links an unlinked room again', async () => {
    answerInTurn({ 'acc-medina': [check(AFTER_UNLINK), check(LINKED)] });
    const hotel = await review();

    await userEvent.click(await hotel.findByRole('button', { name: 'Weer koppelen: OMAR' }));

    expect(unlinkMock).toHaveBeenCalledWith('b2', ['bp-OMAR'], false);
    expect(await hotel.findByRole('heading', { name: 'Letter A' })).toBeInTheDocument();
  });

  it('keeps the chosen formats of the hotel after a new check', async () => {
    const excel = { ...check(LINKED), hotel_format: 'hotel_xml' as const };
    const after = { ...check(AFTER_UNLINK), hotel_format: 'hotel_xml' as const };
    answerInTurn({ 'acc-medina': [excel as never, after as never] });
    const hotel = await review();
    await userEvent.click(await hotel.findByRole('checkbox', { name: 'Kamerindeling (PDF)' }));

    await userEvent.click(hotel.getByRole('button', { name: 'Loskoppelen: OMAR' }));

    await hotel.findByRole('heading', { name: 'Losgekoppelde kamers' });
    expect(hotel.getByRole('checkbox', { name: 'Kamerindeling (PDF)' })).not.toBeChecked();
  });

  it('blocks the export while a change is being stored', async () => {
    let finish: (value: unknown) => void = () => undefined;
    unlinkMock.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    answerInTurn({ 'acc-medina': [check(LINKED), check(AFTER_UNLINK)] });
    const hotel = await review();

    await userEvent.click(await hotel.findByRole('button', { name: 'Loskoppelen: OMAR' }));

    expect(screen.getByRole('button', { name: 'Exporteren' })).toBeDisabled();
    expect(hotel.getByRole('button', { name: 'Loskoppelen: OMAR' })).toBeDisabled();
    finish({ ok: true });
    await hotel.findByRole('heading', { name: 'Losgekoppelde kamers' });
    expect(screen.getByRole('button', { name: 'Exporteren' })).toBeEnabled();
  });

  it('announces a refusal and checks the hotel again', async () => {
    const refusal = 'Deze reis is gearchiveerd. Koppelingen kunnen niet meer worden gewijzigd.';
    unlinkMock.mockResolvedValue({ ok: false, code: 'TRIP_ARCHIVED', error: refusal });
    answerInTurn({ 'acc-medina': [check(LINKED)] });
    const hotel = await review();

    await userEvent.click(await hotel.findByRole('button', { name: 'Loskoppelen: OMAR' }));

    expect(await hotel.findByRole('alert')).toHaveTextContent(refusal);
    expect(checkedIds()).toEqual(['acc-medina', 'acc-medina']);
  });

  it('says that saving failed when the call breaks', async () => {
    unlinkMock.mockRejectedValue(new Error('internal detail'));
    answerInTurn({ 'acc-medina': [check(LINKED)] });
    const hotel = await review();

    await userEvent.click(await hotel.findByRole('button', { name: 'Loskoppelen: OMAR' }));

    expect(await hotel.findByRole('alert')).toHaveTextContent(
      'Opslaan is mislukt. Probeer het opnieuw.',
    );
    expect(screen.queryByText('internal detail')).not.toBeInTheDocument();
  });

  it('keeps the report and says so when the new check fails', async () => {
    let calls = 0;
    checkMock.mockImplementation(async () => {
      calls += 1;
      if (calls > 1) {
        throw new ExportError('network');
      }
      return check(LINKED);
    });
    const hotel = await review();

    await userEvent.click(await hotel.findByRole('button', { name: 'Loskoppelen: OMAR' }));

    expect(await hotel.findByRole('alert')).toHaveTextContent(
      'De wijziging is opgeslagen, maar de controle is niet vernieuwd.',
    );
    expect(hotel.getByRole('heading', { name: 'Letter A' })).toBeInTheDocument();
  });

  it.each([
    ['an archived trip', { data: { status: 'archived', end_date: '2999-01-01' } }],
    ['a trip that has ended', { data: { status: 'active', end_date: '2000-01-01' } }],
    ['a trip that is not loaded', { data: undefined }],
  ])('is read-only for %s', async (_name, trip) => {
    tripMock.mockReturnValue(trip);
    answerInTurn({ 'acc-medina': [check(LINKED)] });
    const hotel = await review();

    await hotel.findByRole('heading', { name: 'Letter A' });
    expect(hotel.queryByRole('button')).not.toBeInTheDocument();
    expect(tripMock).toHaveBeenCalledWith('trip-1');
  });

  it.each([
    ['no cards', undefined],
    ['no letter and nothing unlinked', [card('r1', null, [person('AMINA', 'b1')])]],
  ])('shows nothing extra with %s', async (_name, cards) => {
    answerInTurn({ 'acc-medina': [check(cards)] });
    const hotel = await review();

    await hotel.findByText('Aantal pelgrims');
    expect(hotel.queryByRole('heading', { name: 'Kamers bij elkaar' })).not.toBeInTheDocument();
  });
});
