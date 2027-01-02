import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { RoomAssignmentRefusedError } from '@/lib/repositories/room-repository';

import { intlWrapper } from '../../stubs/intl-wrapper';

import RoomManagementPage from '@/app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/page';

/**
 * Card #803, design B3: both hotels of a stay side by side, with the confirmation of a move to the
 * other hotel and the question before an automatic run.
 */

const mocks = vi.hoisted(() => ({
  assignPilgrim: vi.fn(),
  assignOrganizer: vi.fn(),
  removeOrganizer: vi.fn(),
  organizers: [] as unknown[],
  removePilgrim: vi.fn(),
  assignGuide: vi.fn(),
  removeGuide: vi.fn(),
  updateRoom: vi.fn(),
  deleteRoom: vi.fn(),
  syncCounts: vi.fn(),
  overview: vi.fn(),
  runTrip: vi.fn(),
  mirror: vi.fn(),
  links: vi.fn(),
  cancelStartQuestion: vi.fn(),
  changeCountMode: vi.fn(),
  tripHasRooms: vi.fn(),
  states: {} as Record<string, unknown>,
  /** The hotel in the address of the page. */
  pageHotelId: 'voco',
  dragEnd: null as null | ((event: unknown) => void),
}));

vi.mock('@/lib/supabase/client', () => ({ supabase: {} }));
vi.mock('@/components/layout/OrganizerHeader', () => ({ default: () => null }));
vi.mock('@/hooks/queries/useMobileOrganizers', () => ({
  useMobileOrganizers: () => ({ data: mocks.organizers, isPending: false, isError: false }),
}));
vi.mock('@/lib/database', () => ({
  roomOrganizerAssignmentService: {
    assignOrganizer: mocks.assignOrganizer,
    removeOrganizer: mocks.removeOrganizer,
  },
  roomAssignmentService: {
    assignPilgrim: mocks.assignPilgrim,
    removePilgrimWithReason: mocks.removePilgrim,
  },
  roomGuideAssignmentService: { assignGuide: mocks.assignGuide, removeGuide: mocks.removeGuide },
  roomAvailabilityService: {
    update: mocks.updateRoom,
    delete: mocks.deleteRoom,
    getByAccommodationId: async () => [{ room_type: '3-persoons' }],
  },
  roomTypeCountsService: {
    getByAccommodationId: async () => [{ room_type: '3-persoons', remarks: 'Bij de lift' }],
    syncCountsFromRooms: mocks.syncCounts,
  },
}));
vi.mock('@/lib/actions/trip-room-assignment', () => ({
  getTripRunOverviewAction: mocks.overview,
  runTripRoomAssignment: mocks.runTrip,
}));
vi.mock('@/lib/actions/trip-room-count-mode', () => ({
  changeRoomCountModeAction: mocks.changeCountMode,
  tripHasRoomsAction: mocks.tripHasRooms,
}));
vi.mock('@/lib/actions/room-booking-links', () => ({ getRoomBookingLinksAction: mocks.links }));
vi.mock('@/lib/actions/mirror-pilgrim-move', () => ({ mirrorPilgrimMoveAction: mocks.mirror }));
vi.mock('@dnd-kit/core', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  DndContext: (props: { children: React.ReactNode; onDragEnd: (event: unknown) => void }) => {
    mocks.dragEnd = props.onDragEnd;
    return props.children;
  },
}));
vi.mock(
  '@/app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/use-occupancy-person-types',
  () => ({
    useOccupancyPersonTypes: () => ({
      personTypes: [],
      personTypeLabelByPilgrimId: new Map<string, string>(),
    }),
  }),
);
vi.mock(
  '@/app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/use-room-management',
  () => ({
    MINIMUM_ROOM_PLACES: 1,
    useRoomManagement: (hotelId = mocks.pageHotelId) => ({
      state: mocks.states[hotelId],
      handlers: new Proxy(
        { handleCancelRoomAssignment: mocks.cancelStartQuestion } as Record<string, unknown>,
        { get: (target, key: string) => (target[key] ??= vi.fn()) },
      ),
    }),
  }),
);

const person = (id: string, first: string, last: string, type = '3-persoons') => ({
  id,
  first_name: first,
  last_name: last,
  room_type_booked: type,
});

const ADAM = person('adam', 'Adam', 'el Amrani');
const FATIMA = person('fatima', 'Fatima', 'el Amrani');
const BILAL = person('bilal', 'Bilal', 'Aydin');
const RACHID = person('rachid', 'Rachid', 'Benali', '4-persoons');

const AMINA = { id: 'g-amina', first_name: 'Amina', last_name: 'Bakker', gender: null };
const YUSUF = { id: 'g-yusuf', first_name: 'Yusuf', last_name: 'Demir', gender: null };

const VOCO = { id: 'voco', hotel_name: 'VOCO', city: 'Mekka', upgrade_of_id: null };
const ADDRESS = { id: 'addr', hotel_name: 'The Address', city: 'Mekka', upgrade_of_id: 'voco' };
const MEDINA = { id: 'med', hotel_name: 'Anwar', city: 'Medina', upgrade_of_id: null };

function stayRow(pilgrimId: string, booked: string, actual = booked, confirmed = false) {
  return {
    pilgrimId,
    stayAccommodationId: 'voco',
    bookedAccommodationId: booked,
    actualAccommodationId: actual,
    hasBed: true,
    otherHotelConfirmed: confirmed,
  };
}

const UPGRADE_STAY = {
  stayId: 'voco',
  stays: [
    stayRow('adam', 'voco'),
    stayRow('fatima', 'voco', 'addr', true),
    stayRow('bilal', 'voco'),
    stayRow('rachid', 'addr'),
  ],
};

function room(
  id: string,
  number: string,
  occupants: ReturnType<typeof person>[] = [],
  guides: (typeof AMINA)[] = [],
) {
  return {
    id,
    room_number: number,
    room_type: '3-persoons',
    places: 3,
    assignments: occupants.map((pilgrim) => ({
      id: `a-${pilgrim.id}`,
      pilgrim_id: pilgrim.id,
      pilgrim,
    })),
    guide_assignments: guides.map((guide) => ({
      id: `rga-${guide.id}`,
      guide_id: guide.id,
      guide,
    })),
  };
}

function hotelState(hotelId: string, rooms: unknown[], unplaced: unknown[]) {
  return {
    loading: false,
    error: null,
    searchQuery: '',
    tripId: 'trip-1',
    user: { first_name: 'Sara', last_name: 'Kaya' },
    accommodationId: hotelId,
    trip: {
      status: 'active',
      accommodations: [MEDINA, VOCO, ADDRESS],
      pilgrims: [ADAM, FATIMA, BILAL, RACHID],
      begeleider: AMINA,
      groups: [{ guides: [YUSUF] }],
    },
    accommodation: { hotel_name: hotelId, check_in_date: '2027-05-01', check_out_date: null },
    roomTypeCounts: [{ id: `t-${hotelId}`, room_type: '3-persoons', count: 2, places: 3 }],
    roomTypeCountsLoaded: true,
    roomAvailability: rooms,
    unassignedPilgrims: unplaced,
    unassignedPilgrimsWithReasons: [],
    upgradeStay: UPGRADE_STAY,
    roomTypes: [],
    availableAccommodations: [],
    selectedSourceAccommodation: '',
    editingAvailability: false,
    showRoomRemovalModal: false,
    showConfirmationModal: false,
    showCopyModal: false,
    showCopyConfirmationModal: false,
    pendingRoomChanges: null,
  };
}

const MEDINA_RUN = {
  accommodationId: 'med',
  hotelName: 'Anwar',
  hasAvailability: true,
  hasAssignments: true,
};
const VOCO_RUN = {
  ...MEDINA_RUN,
  accommodationId: 'voco',
  hotelName: 'VOCO',
  hasAssignments: false,
};

let intl: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  intl = await intlWrapper('nl');
});

beforeEach(() => {
  mocks.assignPilgrim.mockReset().mockResolvedValue(null);
  [
    mocks.removePilgrim,
    mocks.assignGuide,
    mocks.removeGuide,
    mocks.updateRoom,
    mocks.deleteRoom,
    mocks.syncCounts,
    mocks.assignOrganizer,
    mocks.removeOrganizer,
  ].forEach((write) => write.mockReset().mockResolvedValue(undefined));
  mocks.overview.mockReset().mockResolvedValue({ hotels: [MEDINA_RUN, VOCO_RUN], kept: [] });
  mocks.runTrip.mockReset().mockResolvedValue({ success: true, hotels: [], errors: [] });
  mocks.mirror.mockReset().mockResolvedValue({ hotels: [] });
  mocks.cancelStartQuestion.mockReset();
  mocks.organizers = [
    { id: 'u-nora', firstName: 'Nora', lastName: 'Said', status: 'active' },
    { id: 'u-omar', firstName: 'Omar', lastName: 'Aziz', status: 'inactive' },
  ];
  mocks.changeCountMode.mockReset().mockResolvedValue({ ok: true });
  mocks.tripHasRooms.mockReset().mockResolvedValue(true);
  mocks.links.mockReset().mockResolvedValue({});
  queryClient.clear();
  mocks.pageHotelId = 'voco';
  mocks.states.voco = hotelState('voco', [room('v412', '412', [ADAM], [YUSUF])], [BILAL]);
  mocks.states.med = hotelState('med', [room('m101', '101', [ADAM])], [BILAL]);
  mocks.states.addr = hotelState('addr', [room('a901', '901', [FATIMA])], [RACHID]);
});

const queryClient = new QueryClient();

function page() {
  const Intl = intl;
  return (
    <QueryClientProvider client={queryClient}>
      <Intl>
        <RoomManagementPage />
      </Intl>
    </QueryClientProvider>
  );
}

const renderPage = () => render(page());

const column = (name: string) => within(screen.getByRole('region', { name }));

async function drop(person: unknown, hotelId: string, roomId: string | null) {
  await act(async () => {
    mocks.dragEnd?.({
      active: { data: { current: { person } } },
      over: { data: { current: { hotelId, roomId } } },
    });
  });
}

const drag = (pilgrimId: string, hotelId: string, roomId: string | null) =>
  drop({ kind: 'pilgrim', pilgrimId }, hotelId, roomId);

const dragGuide = (guideId: string, from: unknown, hotelId: string, roomId: string | null) =>
  drop({ kind: 'guide', guideId, from }, hotelId, roomId);

describe('both hotels of a stay', () => {
  it('shows each hotel with its own badge, actions and unplaced pilgrims', () => {
    renderPage();

    expect(screen.getByText('Kamerindeling Mekka')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Mekka (2 hotels)' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    const voco = column('VOCO');
    expect(voco.getByRole('heading', { name: 'VOCO · Mekka' })).toBeInTheDocument();
    expect(voco.getByText('Standaard')).toBeInTheDocument();
    expect(voco.getByText('Niet geplaatst (2)')).toBeInTheDocument();
    expect(voco.getByText('Bilal Aydin')).toBeInTheDocument();
    expect(voco.queryByText('Rachid Benali')).not.toBeInTheDocument();
    const address = column('The Address');
    expect(address.getByText('Upgrade')).toBeInTheDocument();
    expect(address.getByRole('button', { name: 'Automatisch indelen' })).toBeEnabled();
    expect(address.getByRole('button', { name: 'Pelgrim uit ander hotel' })).toBeEnabled();
  });

  it('stays on screen while the rooms reload after a move', () => {
    mocks.states.voco = { ...(mocks.states.voco as object), loading: true };
    renderPage();

    expect(screen.getAllByRole('region')).toHaveLength(2);
  });

  it('offers no editing for a hotel whose room types are not loaded yet', () => {
    mocks.states.voco = {
      ...(mocks.states.voco as object),
      loading: true,
      roomTypeCounts: [],
      roomTypeCountsLoaded: false,
    };
    renderPage();

    expect(column('VOCO').queryByRole('button', { name: 'Bewerken' })).not.toBeInTheDocument();
    expect(column('The Address').getByRole('button', { name: 'Bewerken' })).toBeEnabled();
  });

  it('labels who booked another hotel', () => {
    renderPage();

    expect(column('The Address').getByText('Ander hotel geboekt')).toBeInTheDocument();
    expect(column('VOCO').queryByText('Ander hotel geboekt')).not.toBeInTheDocument();
  });

  it('says why a booked room type cannot be found in this hotel', () => {
    renderPage();

    expect(
      column('The Address').getByText(
        'Geen 4-persoonskamer in The Address. Voeg dit kamertype toe bij Kamerbeschikbaarheid of plaats Rachid handmatig.',
      ),
    ).toBeInTheDocument();
  });
});

describe('staff pilgrims (#869)', () => {
  it('carry "Medewerker" in a room and under "Niet geplaatst"', () => {
    const inRoom = { ...ADAM, is_staff: true };
    const unplaced = { ...BILAL, is_staff: true };
    mocks.states.voco = hotelState('voco', [room('v412', '412', [inRoom, FATIMA])], [unplaced]);
    renderPage();

    const voco = column('VOCO');
    expect(voco.getAllByText('Medewerker')).toHaveLength(2);
    expect(voco.getByText('Bilal Aydin').parentElement).toHaveTextContent('Medewerker');
    expect(voco.getByText('Fatima el Amrani').parentElement).not.toHaveTextContent('Medewerker');
    expect(column('The Address').queryByText('Medewerker')).not.toBeInTheDocument();
  });
});

const NORA_SEAT = {
  id: 'roa-nora',
  user_id: 'u-nora',
  organizer: { id: 'u-nora', first_name: 'Nora', last_name: 'Said' },
};

function seatNora(hotelId: 'voco' | 'addr', roomId: string, number: string) {
  const rooms = [{ ...room(roomId, number), organizer_assignments: [NORA_SEAT] }];
  if (hotelId === 'voco') {
    rooms.push({ ...room('v500', '500'), organizer_assignments: [] });
  }
  mocks.states[hotelId] = hotelState(hotelId, rooms, []);
}

describe('an Organisator (app) in a room (#869)', () => {
  const openDialog = async (hotel = 'VOCO') => {
    renderPage();
    await userEvent.click(column(hotel).getByRole('button', { name: 'Medewerker toevoegen' }));
    return within(screen.getByRole('heading', { name: 'Medewerker toevoegen' }).parentElement!);
  };

  it('places the chosen active person in a room with a free bed', async () => {
    mocks.states.voco = hotelState(
      'voco',
      [room('v412', '412', [ADAM, FATIMA, BILAL]), room('v413', '413')],
      [],
    );
    const dialog = await openDialog();

    const person = dialog.getByLabelText('Organisator (app)');
    expect(within(person).queryByText(/Omar/)).not.toBeInTheDocument();
    const rooms = dialog.getByLabelText('Kamer in VOCO');
    expect(within(rooms).getByRole('option', { name: /Kamer 412/ })).toBeDisabled();
    await userEvent.selectOptions(person, 'u-nora');
    await userEvent.selectOptions(rooms, 'v413');
    await userEvent.click(dialog.getByRole('button', { name: 'Toevoegen' }));

    await waitFor(() =>
      expect(mocks.assignOrganizer).toHaveBeenCalledWith({
        room_availability_id: 'v413',
        user_id: 'u-nora',
        move: true,
      }),
    );
  });

  it('shows who has a room already and moves that person', async () => {
    seatNora('voco', 'v412', '412');
    const dialog = await openDialog();

    expect(dialog.getByRole('option', { name: 'Nora Said (kamer 412)' })).toBeInTheDocument();
    await userEvent.selectOptions(dialog.getByLabelText('Organisator (app)'), 'u-nora');
    await userEvent.selectOptions(dialog.getByLabelText('Kamer in VOCO'), 'v500');
    await userEvent.click(dialog.getByRole('button', { name: 'Verplaatsen' }));

    await waitFor(() => expect(mocks.assignOrganizer).toHaveBeenCalled());
    expect(mocks.removeOrganizer).not.toHaveBeenCalled();
  });

  it('frees the room in the other hotel of the stay', async () => {
    seatNora('addr', 'a901', '901');
    const dialog = await openDialog();

    await userEvent.selectOptions(dialog.getByLabelText('Organisator (app)'), 'u-nora');
    await userEvent.selectOptions(dialog.getByLabelText('Kamer in VOCO'), 'v412');
    await userEvent.click(dialog.getByRole('button', { name: 'Toevoegen' }));

    await waitFor(() => expect(mocks.removeOrganizer).toHaveBeenCalledWith('roa-nora'));
  });

  it('points to Medewerkers when the organization has none', async () => {
    mocks.organizers = [];
    const dialog = await openDialog();

    expect(dialog.getByText('Er is nog geen actieve Organisator (app).')).toBeInTheDocument();
    expect(dialog.getByRole('link', { name: 'Ga naar Medewerkers' })).toHaveAttribute(
      'href',
      '/dashboard/organisator/medewerkers',
    );
  });

  it('is on the room card with the badge, takes a bed and can be taken out', async () => {
    seatNora('voco', 'v412', '412');
    renderPage();

    const card = within(column('VOCO').getByRole('group', { name: '412' }));
    expect(card.getByText('Nora Said').parentElement).toHaveTextContent('Medewerker');
    expect(card.getByText('2 plekken vrij')).toBeInTheDocument();
    await userEvent.click(card.getByRole('button', { name: 'Nora Said uit kamer verwijderen' }));

    await waitFor(() => expect(mocks.removeOrganizer).toHaveBeenCalledWith('roa-nora'));
  });

  it('is dragged to another room like a guide', async () => {
    seatNora('voco', 'v412', '412');
    renderPage();

    const from = { hotelId: 'voco', roomId: 'v412', assignmentId: 'roa-nora' };
    await drop({ kind: 'organizer', userId: 'u-nora', from }, 'voco', 'v500');

    await waitFor(() =>
      expect(mocks.assignOrganizer).toHaveBeenCalledWith({
        room_availability_id: 'v500',
        user_id: 'u-nora',
        move: true,
      }),
    );
  });

  it('is not offered on an archived trip', () => {
    const state = mocks.states.voco as { trip: object };
    mocks.states.voco = { ...state, trip: { ...state.trip, status: 'archived' } };
    mocks.states.addr = mocks.states.voco;
    renderPage();

    expect(screen.queryByRole('button', { name: 'Medewerker toevoegen' })).not.toBeInTheDocument();
  });
});

describe('moving a pilgrim', () => {
  it('places without a question in the booked hotel', async () => {
    renderPage();

    await drag('bilal', 'voco', 'v412');

    expect(mocks.assignPilgrim).toHaveBeenCalledWith({
      room_availability_id: 'v412',
      pilgrim_id: 'bilal',
    });
    expect(screen.queryByText('Pelgrim uit ander hotel plaatsen')).not.toBeInTheDocument();
  });

  it('asks before the other hotel and places after "Toch plaatsen"', async () => {
    renderPage();

    await drag('adam', 'addr', 'a901');

    expect(
      screen.getByText('Adam heeft VOCO geboekt. Toch in The Address plaatsen?'),
    ).toBeVisible();
    expect(screen.getByText(/Adam verdwijnt uit kamer 412 in VOCO\./)).toBeVisible();
    expect(mocks.assignPilgrim).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Toch plaatsen' }));
    expect(mocks.assignPilgrim).toHaveBeenCalledWith({
      room_availability_id: 'a901',
      pilgrim_id: 'adam',
      other_hotel_confirmed: true,
    });
  });

  it('places nothing after "Annuleren"', async () => {
    renderPage();
    await drag('adam', 'addr', 'a901');

    await userEvent.click(screen.getByRole('button', { name: 'Annuleren' }));

    expect(mocks.assignPilgrim).not.toHaveBeenCalled();
    expect(screen.queryByText('Pelgrim uit ander hotel plaatsen')).not.toBeInTheDocument();
  });

  it('asks the same question when the server refuses the placement', async () => {
    mocks.assignPilgrim.mockRejectedValueOnce(
      new RoomAssignmentRefusedError('PILGRIM_BOOKED_OTHER_HOTEL', 'x', {
        hotelName: 'VOCO',
        bookedHotelName: 'The Address',
      }),
    );
    renderPage();

    await drag('bilal', 'voco', 'v412');

    expect(
      screen.getByText('Bilal heeft The Address geboekt. Toch in VOCO plaatsen?'),
    ).toBeVisible();
  });

  it('shows another refusal as it is', async () => {
    mocks.assignPilgrim.mockRejectedValueOnce(
      new RoomAssignmentRefusedError('ROOM_FULL', 'Deze kamer is vol.'),
    );
    renderPage();

    await drag('bilal', 'voco', 'v412');

    expect(screen.getByRole('alert')).toHaveTextContent('Deze kamer is vol.');
  });

  it('offers the same move through "Pelgrim uit ander hotel"', async () => {
    renderPage();

    await userEvent.click(
      column('The Address').getByRole('button', { name: 'Pelgrim uit ander hotel' }),
    );
    await userEvent.selectOptions(screen.getByLabelText('Pelgrim'), 'bilal');
    await userEvent.selectOptions(screen.getByLabelText('Kamer in The Address'), 'a901');
    await userEvent.click(screen.getByRole('button', { name: 'Verder' }));

    expect(
      screen.getByText('Bilal heeft VOCO geboekt. Toch in The Address plaatsen?'),
    ).toBeVisible();
  });
});

/** Card #866: the checkbox "Ook in de andere hotels". */
describe('a move that also applies to the other hotels', () => {
  const LABEL = 'Ook in de andere hotels';
  const MEDINA_RESULT = { accommodationId: 'med', hotelName: 'Anwar' };
  const DONE = 'Deze wijziging geldt nu ook in de andere hotels.';

  const checkbox = () => screen.getByRole('checkbox', { name: LABEL });
  const setTrip = (change: object) => {
    for (const hotelId of ['voco', 'addr', 'med']) {
      const state = mocks.states[hotelId] as { trip: object };
      mocks.states[hotelId] = { ...state, trip: { ...state.trip, ...change } };
    }
  };

  it('[4] is on when the page opens and copies the move after it succeeded', async () => {
    mocks.mirror.mockResolvedValue({ hotels: [{ ...MEDINA_RESULT, status: 'moved' }] });
    let finishMove!: () => void;
    mocks.assignPilgrim.mockReturnValueOnce(new Promise<void>((done) => (finishMove = done)));
    renderPage();
    expect(checkbox()).toBeChecked();

    await drag('bilal', 'voco', 'v412');
    expect(mocks.mirror).not.toHaveBeenCalled();
    await act(async () => finishMove());

    expect(mocks.mirror).toHaveBeenCalledExactlyOnceWith({
      tripId: 'trip-1',
      accommodationId: 'voco',
      pilgrimId: 'bilal',
    });
    expect(screen.getByRole('status')).toHaveTextContent(DONE);
  });

  it('[4] changes only this hotel when the checkbox is off', async () => {
    renderPage();
    await userEvent.click(screen.getByText(LABEL));
    expect(checkbox()).not.toBeChecked();

    await drag('bilal', 'voco', 'v412');
    await drag('adam', 'voco', null);

    expect(mocks.assignPilgrim).toHaveBeenCalledTimes(1);
    expect(mocks.removePilgrim).toHaveBeenCalledTimes(1);
    expect(mocks.mirror).not.toHaveBeenCalled();
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('is on again when the page is opened again', async () => {
    const { unmount } = renderPage();
    await userEvent.click(checkbox());
    unmount();
    renderPage();

    expect(checkbox()).toBeChecked();
  });

  it('[6] names the hotel that did not follow, and the reason', async () => {
    const reason = 'Deze kamer is vol.';
    mocks.mirror.mockResolvedValue({
      hotels: [
        { ...MEDINA_RESULT, status: 'not_possible', reason },
        { accommodationId: 'jed', hotelName: 'Corniche', status: 'moved' },
      ],
    });
    renderPage();

    await drag('bilal', 'voco', 'v412');

    const status = within(screen.getByRole('status'));
    expect(status.getByText('Bilal Aydin is niet in elk ander hotel verplaatst:')).toBeVisible();
    expect(status.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Anwar: Deze kamer is vol.',
    ]);
    expect(status.queryByText(DONE)).not.toBeInTheDocument();
  });

  it('says nothing when the other hotels are not assigned yet', async () => {
    mocks.mirror.mockResolvedValue({
      hotels: [{ ...MEDINA_RESULT, status: 'skipped_not_assigned' }],
    });
    renderPage();

    await drag('bilal', 'voco', 'v412');

    expect(mocks.mirror).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('leaves a hotel that is not assigned yet out of the message', async () => {
    const skipped = { ...MEDINA_RESULT, status: 'skipped_not_assigned' };
    const corniche = { accommodationId: 'jed', hotelName: 'Corniche' };
    mocks.mirror
      .mockResolvedValueOnce({
        hotels: [skipped, { ...corniche, status: 'not_possible', reason: 'Vol.' }],
      })
      .mockResolvedValueOnce({ hotels: [skipped, { ...corniche, status: 'moved' }] });
    renderPage();

    await drag('bilal', 'voco', 'v412');
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toContain(
      'Corniche: Vol.',
    );
    expect(screen.getByRole('status')).not.toHaveTextContent('Anwar');

    await drag('bilal', 'voco', 'v412');
    expect(screen.getByRole('status')).toHaveTextContent(DONE);
  });

  it('keeps the message of every pilgrim while moves are still being copied', async () => {
    let finishFirst!: (outcome: unknown) => void;
    mocks.mirror
      .mockReturnValueOnce(new Promise((done) => (finishFirst = done)))
      .mockResolvedValueOnce({ hotels: [{ ...MEDINA_RESULT, status: 'moved' }] });
    renderPage();

    await drag('bilal', 'voco', 'v412');
    await drag('adam', 'voco', null);
    expect(mocks.mirror).toHaveBeenCalledTimes(1);
    await act(async () =>
      finishFirst({ hotels: [{ ...MEDINA_RESULT, status: 'not_possible', reason: 'Vol.' }] }),
    );

    await waitFor(() => expect(mocks.mirror).toHaveBeenCalledTimes(2));
    expect(screen.getByRole('status')).toHaveTextContent('Bilal Aydin');
    expect(screen.getByRole('status')).toHaveTextContent('Anwar: Vol.');
  });

  it.each([
    ['is dropped on "Niet geplaatst"', () => drag('adam', 'voco', null)],
    [
      'is taken out with the cross',
      () =>
        userEvent.click(
          screen.getByRole('button', { name: 'Adam el Amrani uit kamer verwijderen' }),
        ),
    ],
  ])('[7] also applies when a pilgrim %s', async (_action, takeOut) => {
    renderPage();

    await takeOut();

    await waitFor(() =>
      expect(mocks.mirror).toHaveBeenCalledExactlyOnceWith({
        tripId: 'trip-1',
        accommodationId: 'voco',
        pilgrimId: 'adam',
      }),
    );
    expect(mocks.removePilgrim).toHaveBeenCalledTimes(1);
  });

  it('copies nothing after a refused move or removal', async () => {
    mocks.assignPilgrim.mockRejectedValueOnce(
      new RoomAssignmentRefusedError('ROOM_FULL', 'Deze kamer is vol.'),
    );
    mocks.removePilgrim.mockRejectedValueOnce(new Error('offline'));
    renderPage();

    await drag('bilal', 'voco', 'v412');
    await drag('adam', 'voco', null);

    expect(mocks.mirror).not.toHaveBeenCalled();
  });

  it('never copies a move to the other hotel of the stay', async () => {
    mocks.mirror.mockResolvedValue({ hotels: [{ ...MEDINA_RESULT, status: 'moved' }] });
    renderPage();
    await drag('bilal', 'voco', 'v412');
    expect(screen.getByRole('status')).toHaveTextContent(DONE);
    mocks.mirror.mockClear();

    await drag('adam', 'addr', 'a901');
    await userEvent.click(screen.getByRole('button', { name: 'Toch plaatsen' }));

    expect(mocks.assignPilgrim).toHaveBeenCalledTimes(2);
    expect(mocks.mirror).not.toHaveBeenCalled();
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('does not copy a move back to the booked hotel either', async () => {
    renderPage();

    await drag('fatima', 'voco', 'v412');

    expect(mocks.assignPilgrim).toHaveBeenCalledTimes(1);
    expect(mocks.mirror).not.toHaveBeenCalled();
  });

  it('leaves a moved guide out of it', async () => {
    renderPage();

    await dragGuide('g-amina', null, 'voco', 'v412');

    expect(mocks.assignGuide).toHaveBeenCalledTimes(1);
    expect(mocks.mirror).not.toHaveBeenCalled();
  });

  it('says so when the other hotels cannot be reached or refuse as a whole', async () => {
    mocks.mirror.mockRejectedValueOnce(new Error('offline'));
    renderPage();

    await drag('bilal', 'voco', 'v412');
    expect(screen.getByRole('status')).toHaveTextContent(
      'De wijziging is in dit hotel opgeslagen, maar niet in de andere hotels.',
    );

    mocks.mirror.mockResolvedValueOnce({ hotels: [], error: 'Geen toegang.' });
    await drag('bilal', 'voco', 'v412');
    expect(screen.getByRole('status')).toHaveTextContent('Geen toegang.');
  });

  it.each([
    ['one hotel', [VOCO]],
    ['one city with an upgrade hotel', [VOCO, ADDRESS]],
  ])('[13] is not offered for %s', async (_trip, accommodations) => {
    setTrip({ accommodations });
    renderPage();

    await drag('bilal', 'voco', 'v412');

    expect(screen.queryByRole('checkbox', { name: LABEL })).not.toBeInTheDocument();
    expect(mocks.assignPilgrim).toHaveBeenCalledTimes(1);
    expect(mocks.mirror).not.toHaveBeenCalled();
  });

  it.each([
    ['the status', { status: 'archived' }],
    ['the end date', { end_date: '2020-01-01' }],
  ])('[14] is not offered on a trip that is archived by %s', async (_rule, change) => {
    setTrip(change);
    mocks.assignPilgrim.mockRejectedValue(
      new RoomAssignmentRefusedError('TRIP_ARCHIVED', 'Deze reis is gearchiveerd.'),
    );
    renderPage();

    await drag('bilal', 'voco', 'v412');

    expect(screen.queryByRole('checkbox', { name: LABEL })).not.toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Deze reis is gearchiveerd.');
    expect(mocks.mirror).not.toHaveBeenCalled();
  });
});

/** Card #866: the dialogs themselves are tested in TripRoomRunButton.test.tsx. */
describe('the automatic run of all hotels', () => {
  const EMPTY_TRIP = {
    hotels: [{ ...MEDINA_RUN, hasAssignments: false }, VOCO_RUN],
    kept: [],
  };

  it('is started by the button of a hotel, for every hotel of the trip', async () => {
    const reloaded = vi.fn();
    window.addEventListener('roomDataChanged', reloaded);
    renderPage();

    await userEvent.click(column('VOCO').getByRole('button', { name: 'Automatisch indelen' }));

    const dialog = within(await screen.findByRole('dialog', { name: 'Hoe wil je indelen?' }));
    expect(dialog.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Anwar',
      'VOCO',
    ]);
    await userEvent.click(dialog.getByRole('button', { name: 'Indelen' }));
    expect(
      await screen.findByRole('dialog', { name: 'Resultaat van de kamerindeling' }),
    ).toBeVisible();
    expect(mocks.runTrip).toHaveBeenCalledWith('trip-1', 'unplaced_only');
    expect(reloaded).toHaveBeenCalledTimes(1);
    window.removeEventListener('roomDataChanged', reloaded);
  });

  it('cannot be started from a hotel without room availability', () => {
    mocks.states.voco = { ...(mocks.states.voco as object), roomTypeCounts: [] };
    renderPage();

    expect(column('VOCO').getByRole('button', { name: 'Automatisch indelen' })).toBeDisabled();
  });

  describe('after saving the room availability', () => {
    beforeEach(() => {
      mocks.states.addr = { ...(mocks.states.addr as object), showConfirmationModal: true };
    });

    it('starts at once when nobody has a room yet', async () => {
      mocks.overview.mockResolvedValue(EMPTY_TRIP);
      renderPage();

      expect(screen.getByText('Kamerindeling starten?')).toBeInTheDocument();
      expect(screen.getByText(/voor alle hotels van deze reis/)).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Start' }));

      await waitFor(() => expect(mocks.runTrip).toHaveBeenCalledWith('trip-1', 'rebuild'));
      expect(mocks.cancelStartQuestion).toHaveBeenCalled();
    });

    it('still asks how to assign when somebody has a room', async () => {
      renderPage();

      await userEvent.click(screen.getByRole('button', { name: 'Start' }));

      expect(await screen.findByRole('dialog', { name: 'Hoe wil je indelen?' })).toBeVisible();
      expect(mocks.runTrip).not.toHaveBeenCalled();
    });
  });
});

describe('the guides of the trip', () => {
  const YUSUF_SEAT = { hotelId: 'voco', roomId: 'v412', assignmentId: 'rga-g-yusuf' };

  it('lists a guide without a room under the standard hotel, with a badge', () => {
    renderPage();

    const voco = column('VOCO');
    expect(voco.getByText('Amina Bakker')).toBeInTheDocument();
    expect(voco.getByText('Yusuf Demir')).toBeInTheDocument();
    expect(voco.getAllByText('Begeleider')).toHaveLength(2);
    expect(column('The Address').queryByText('Amina Bakker')).not.toBeInTheDocument();
  });

  it('does not list a guide as unplaced who has a room in the upgrade hotel', () => {
    mocks.states.addr = hotelState('addr', [room('a901', '901', [], [AMINA])], []);
    renderPage();

    expect(column('VOCO').queryByText('Amina Bakker')).not.toBeInTheDocument();
    expect(column('The Address').getByText('Amina Bakker')).toBeInTheDocument();
  });

  it('places a guide in a room', async () => {
    renderPage();

    await dragGuide('g-amina', null, 'voco', 'v412');

    expect(mocks.assignGuide).toHaveBeenCalledWith({
      room_availability_id: 'v412',
      guide_id: 'g-amina',
      move: true,
    });
    expect(mocks.removeGuide).not.toHaveBeenCalled();
  });

  it('frees the room in the first hotel when a guide goes to the other hotel', async () => {
    renderPage();

    await dragGuide('g-yusuf', YUSUF_SEAT, 'addr', 'a901');

    expect(mocks.assignGuide).toHaveBeenCalledTimes(1);
    expect(mocks.removeGuide).toHaveBeenCalledWith('rga-g-yusuf');
  });

  it('keeps the first room when the other hotel refuses the guide', async () => {
    mocks.assignGuide.mockRejectedValueOnce(
      new RoomAssignmentRefusedError('ROOM_FULL', 'Deze kamer is vol.'),
    );
    renderPage();

    await dragGuide('g-yusuf', YUSUF_SEAT, 'addr', 'a901');

    expect(mocks.removeGuide).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('Deze kamer is vol.');
  });

  it('does nothing when a guide is dropped on their own room', async () => {
    renderPage();

    await dragGuide('g-yusuf', YUSUF_SEAT, 'voco', 'v412');

    expect(mocks.assignGuide).not.toHaveBeenCalled();
  });
});

describe('taking somebody out of a room', () => {
  const BY_HAND = 'Handmatig uit kamer verwijderd door Sara Kaya';

  it('takes a pilgrim out with the cross', async () => {
    renderPage();

    await userEvent.click(
      screen.getByRole('button', { name: 'Adam el Amrani uit kamer verwijderen' }),
    );

    expect(mocks.removePilgrim).toHaveBeenCalledWith('a-adam', BY_HAND);
  });

  it('takes a pilgrim out who is dropped on "Niet geplaatst"', async () => {
    renderPage();

    await drag('adam', 'voco', null);

    expect(mocks.removePilgrim).toHaveBeenCalledWith('a-adam', BY_HAND);
  });

  it('does nothing for a pilgrim without a room', async () => {
    renderPage();

    await drag('bilal', 'voco', null);

    expect(mocks.removePilgrim).not.toHaveBeenCalled();
  });

  it('takes a guide out with the cross', async () => {
    renderPage();

    await userEvent.click(
      screen.getByRole('button', { name: 'Yusuf Demir uit kamer verwijderen' }),
    );

    expect(mocks.removeGuide).toHaveBeenCalledWith('rga-g-yusuf');
  });

  it('reloads the hotels once, after the last of several removals', async () => {
    const reload = vi.fn();
    window.addEventListener('roomDataChanged', reload);
    mocks.states.voco = hotelState('voco', [room('v412', '412', [ADAM, BILAL])], []);
    let finishFirst!: () => void;
    mocks.removePilgrim.mockReturnValueOnce(new Promise<void>((done) => (finishFirst = done)));
    renderPage();

    await userEvent.click(
      screen.getByRole('button', { name: 'Adam el Amrani uit kamer verwijderen' }),
    );
    await userEvent.click(
      screen.getByRole('button', { name: 'Bilal Aydin uit kamer verwijderen' }),
    );
    expect(mocks.removePilgrim).toHaveBeenCalledTimes(1);
    expect(reload).not.toHaveBeenCalled();
    await act(async () => finishFirst());

    await waitFor(() => expect(mocks.removePilgrim).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    window.removeEventListener('roomDataChanged', reload);
  });

  it('says so when it fails', async () => {
    mocks.removePilgrim.mockRejectedValueOnce(new Error('offline'));
    renderPage();

    await drag('adam', 'voco', null);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Fout bij het verwijderen van pelgrim',
    );
  });
});

describe('changing a room', () => {
  it('renames a room in its card', async () => {
    renderPage();
    const voco = column('VOCO');

    await userEvent.click(voco.getByRole('button', { name: 'Kamernaam bewerken' }));
    const input = voco.getByRole('textbox', { name: 'Kamernaam' });
    expect(input).toHaveValue('412');
    await userEvent.clear(input);
    await userEvent.type(input, ' 414 ');
    await userEvent.click(voco.getByRole('button', { name: 'Opslaan' }));

    expect(mocks.updateRoom).toHaveBeenCalledWith('v412', { room_number: '414' });
  });

  it('saves nothing for an empty or unchanged name', async () => {
    renderPage();
    const voco = column('VOCO');
    await userEvent.click(voco.getByRole('button', { name: 'Kamernaam bewerken' }));
    await userEvent.clear(voco.getByRole('textbox', { name: 'Kamernaam' }));
    expect(voco.getByRole('button', { name: 'Opslaan' })).toBeDisabled();
    await userEvent.type(voco.getByRole('textbox', { name: 'Kamernaam' }), '412{Enter}');

    expect(mocks.updateRoom).not.toHaveBeenCalled();
    expect(voco.queryByRole('textbox', { name: 'Kamernaam' })).not.toBeInTheDocument();
  });

  it('names who loses the room before it is deleted, and keeps the room types in step', async () => {
    renderPage();

    await userEvent.click(column('VOCO').getByRole('button', { name: 'Verwijder kamer' }));

    expect(
      screen.getByText(
        'Weet je zeker dat je kamer 412 wilt verwijderen? Adam el Amrani en Yusuf Demir staan daarna bij Niet geplaatst.',
      ),
    ).toBeInTheDocument();
    expect(mocks.deleteRoom).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Verwijderen' }));

    await waitFor(() => expect(mocks.syncCounts).toHaveBeenCalled());
    expect(mocks.removePilgrim).toHaveBeenCalledWith('a-adam', 'Kamer verwijderd door Sara Kaya');
    expect(mocks.deleteRoom).toHaveBeenCalledWith('v412');
    expect(mocks.syncCounts).toHaveBeenCalledWith('voco', [
      { room_type: '3-persoons', count: 1, remarks: 'Bij de lift' },
    ]);
  });

  it('offers no changes on an archived trip', () => {
    const state = mocks.states.voco as { trip: object };
    mocks.states.voco = { ...state, trip: { ...state.trip, status: 'archived' } };
    renderPage();

    const voco = column('VOCO');
    expect(voco.queryByRole('button', { name: /verwijder|bewerken|indelen/i })).toBeNull();
  });
});

describe('the parts of a hotel', () => {
  it('shows the room availability above the allocation, and the free beds', () => {
    renderPage();

    const headings = column('VOCO')
      .getAllByRole('heading')
      .map((heading) => heading.textContent);
    expect(headings).toEqual([
      'VOCO · Mekka',
      'Kamerbeschikbaarheid',
      'Kamerindeling',
      'Niet geplaatst (2)',
    ]);
    expect(column('VOCO').getByText('1 plek vrij')).toBeInTheDocument();
  });
});

describe('the city tabs', () => {
  const LINKS = '/dashboard/organisator/reizen/trip-1/kamerindeling';

  it('opens each city and marks the open one', () => {
    renderPage();

    const medina = screen.getByRole('link', { name: 'Medina' });
    const makkah = screen.getByRole('link', { name: 'Mekka (2 hotels)' });
    expect(medina).toHaveAttribute('href', `${LINKS}/med`);
    expect(makkah).toHaveAttribute('href', `${LINKS}/voco`);
    expect(makkah).toHaveAttribute('aria-current', 'page');
    expect(medina).not.toHaveAttribute('aria-current');
  });

  it('shows the other hotels after switching, and back', () => {
    const view = renderPage();
    const switchTo = (accommodationId: string) => {
      mocks.pageHotelId = accommodationId;
      view.rerender(page());
    };

    switchTo('med');
    expect(column('Anwar').getByText('Kamerindeling')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'VOCO' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Medina' })).toHaveAttribute('aria-current', 'page');

    switchTo('voco');
    expect(screen.getAllByRole('region')).toHaveLength(2);
  });
});

describe('a city with one hotel', () => {
  it('has the same style, without the parts about another hotel', () => {
    mocks.pageHotelId = 'med';
    renderPage();

    expect(screen.getAllByRole('region')).toHaveLength(1);
    const anwar = column('Anwar');
    expect(anwar.getByText('Kamerbeschikbaarheid')).toBeInTheDocument();
    expect(anwar.getByRole('button', { name: 'Automatisch indelen' })).toBeEnabled();
    expect(anwar.queryByRole('button', { name: 'Pelgrim uit ander hotel' })).toBeNull();
    expect(anwar.queryByText('Standaard')).not.toBeInTheDocument();
    expect(anwar.getByText('Niet geplaatst (3)')).toBeInTheDocument();
    expect(screen.getByText('Sleep een pelgrim of begeleider naar een kamer.')).toBeInTheDocument();
  });
});

describe('linked bookings (card #867)', () => {
  const FAMILIES = { groupNumber: 1, bookingNumbers: ['B-1024', 'B-1031'] };
  const FRIENDS = { groupNumber: 2, bookingNumbers: ['B-1040', 'B-1041', 'B-1042'] };
  const TOGETHER =
    'Gekoppeld met boeking B-1024 en B-1031. Deze kamers komen dicht bij elkaar, de boekingen delen geen kamer.';

  const linkBadge = { name: /^Gekoppeld \d/ };
  const badgesIn = (element: HTMLElement) => within(element).queryAllByRole('img', linkBadge);
  const roomGroup = (hotel: string, name: string) => column(hotel).getByRole('group', { name });

  beforeEach(() => {
    mocks.links.mockResolvedValue({ adam: FAMILIES, fatima: FAMILIES, bilal: FRIENDS });
  });

  it('marks the linked pilgrims in the rooms of both hotels', async () => {
    renderPage();

    const adam = await column('VOCO').findByRole('img', { name: `Gekoppeld 1. ${TOGETHER}` });
    expect(adam).toHaveTextContent('Gekoppeld 1');
    expect(adam).toHaveAttribute('title', TOGETHER);
    expect(badgesIn(roomGroup('VOCO', '412'))).toHaveLength(1);
    expect(badgesIn(roomGroup('The Address', '901'))).toHaveLength(1);
    expect(mocks.links).toHaveBeenCalledTimes(1);
    expect(mocks.links).toHaveBeenCalledWith('trip-1');
  });

  it('marks a linked pilgrim under "Niet geplaatst" and nobody else', async () => {
    renderPage();

    const badge = await column('VOCO').findByRole('img', { name: /^Gekoppeld 2\. / });
    expect(badge).toHaveAttribute('title', expect.stringContaining('B-1040, B-1041 en B-1042'));
    // Rachid is not linked: the other hotel has only Fatima's badge.
    expect(badgesIn(screen.getByRole('region', { name: 'The Address' }))).toHaveLength(1);
  });

  it('still shows the links of an archived trip', async () => {
    for (const hotelId of ['voco', 'addr']) {
      const state = mocks.states[hotelId] as { trip: { status: string } };
      state.trip = { ...state.trip, status: 'archived' };
    }
    renderPage();

    expect(await column('VOCO').findAllByRole('img', linkBadge)).toHaveLength(2);
  });

  it.each([
    ['there are no links', () => mocks.links.mockResolvedValue({})],
    ['the links cannot be read', () => mocks.links.mockRejectedValue(new Error('down'))],
  ])('shows the rooms without badges when %s', async (_case, arrange) => {
    arrange();
    renderPage();

    await waitFor(() => expect(mocks.links).toHaveBeenCalled());
    expect(roomGroup('VOCO', '412')).toHaveTextContent('Adam el Amrani');
    expect(screen.queryAllByRole('img', linkBadge)).toEqual([]);
  });
});

describe('the dates of a stay (card #854)', () => {
  function stayDates(firstNight: string | null) {
    mocks.states.voco = {
      ...(mocks.states.voco as object),
      accommodation: {
        hotel_name: 'VOCO',
        check_in_date: '2027-05-01',
        first_night_date: firstNight,
        check_out_date: '2027-05-04',
      },
    };
    renderPage();
    return column('VOCO');
  }

  it('name the first hotel night when the room is needed before the check-in', () => {
    const voco = stayDates('2027-04-30');

    expect(voco.getByText('Eerste hotelnacht')).toBeInTheDocument();
    expect(voco.getByText('30-04-2027')).toBeInTheDocument();
  });

  it.each([null, '2027-05-01'])('show no extra date for a first night of %s', (firstNight) => {
    expect(stayDates(firstNight).queryByText('Eerste hotelnacht')).not.toBeInTheDocument();
  });
});

/** Card #853, design 3: who decides the number of rooms. */
describe('the number of rooms', () => {
  const FROM_BOOKINGS = 'Boekingen bepalen de kamers';
  const FIXED = 'Ik geef vooraf aantallen op';
  const NO_ROOMS = /^Er zijn nog geen kamers\. Kies Automatisch indelen/;

  const withoutRooms = (trip: object) => {
    for (const hotelId of ['voco', 'addr']) {
      const state = hotelState(hotelId, [], []);
      mocks.states[hotelId] = {
        ...state,
        roomTypeCounts: state.roomTypeCounts.map((count) => ({ ...count, count: 0 })),
        trip: { ...state.trip, ...trip },
      };
    }
    mocks.tripHasRooms.mockResolvedValue(false);
  };

  const settled = () => waitFor(() => expect(mocks.tripHasRooms).toHaveBeenCalled());

  it('explains the empty list and keeps the automatic run available', async () => {
    withoutRooms({ room_count_mode: 'from_bookings' });
    renderPage();

    const group = within(await screen.findByRole('group', { name: 'Aantal kamers' }));
    expect(group.getByRole('radio', { name: FROM_BOOKINGS })).toBeChecked();
    expect(
      group.getByText(
        'Je hoeft nu niets in te vullen. Rihlaah maakt de kamers aan zodra je automatisch indeelt.',
      ),
    ).toBeInTheDocument();
    expect(column('VOCO').getByText(NO_ROOMS)).toBeInTheDocument();
    expect(column('VOCO').getByRole('button', { name: 'Automatisch indelen' })).toBeEnabled();
  });

  it('changes the choice and reloads the page', async () => {
    withoutRooms({ room_count_mode: 'from_bookings' });
    const reload = vi.fn();
    window.addEventListener('roomDataChanged', reload);
    renderPage();

    await userEvent.click(await screen.findByRole('radio', { name: FIXED }));

    expect(mocks.changeCountMode).toHaveBeenCalledWith('trip-1', 'fixed');
    expect(reload).toHaveBeenCalledOnce();
    window.removeEventListener('roomDataChanged', reload);
  });

  it('shows why a change was refused, and locks the choice when rooms came meanwhile', async () => {
    withoutRooms({ room_count_mode: 'from_bookings' });
    mocks.changeCountMode.mockImplementation(async () => {
      mocks.tripHasRooms.mockResolvedValue(true);
      return { ok: false, error: 'Deze reis heeft al kamers.' };
    });
    renderPage();

    await userEvent.click(await screen.findByRole('radio', { name: FIXED }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Deze reis heeft al kamers.');
    await waitFor(() => expect(screen.queryByRole('radio')).not.toBeInTheDocument());
  });

  it('says so when the choice could not be saved', async () => {
    withoutRooms({ room_count_mode: 'from_bookings' });
    mocks.changeCountMode.mockRejectedValue(new Error('offline'));
    renderPage();

    await userEvent.click(await screen.findByRole('radio', { name: FIXED }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'De keuze kon niet worden opgeslagen. Probeer het opnieuw.',
    );
    expect(screen.getByRole('radio', { name: FROM_BOOKINGS })).toBeChecked();
  });

  it.each([
    ['a hotel of the trip has rooms', { room_count_mode: 'from_bookings' }, true],
    ['it is unknown whether there are rooms', { room_count_mode: 'from_bookings' }, null],
    ['the trip is archived', { room_count_mode: 'from_bookings', status: 'archived' }, false],
    ['the backend does not store the choice', {}, false],
  ])('cannot change when %s', async (_reason, trip, hasRooms) => {
    withoutRooms(trip);
    mocks.tripHasRooms.mockResolvedValue(hasRooms);
    renderPage();
    await settled();

    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
  });

  it('keeps the usual text for a trip with fixed numbers', async () => {
    withoutRooms({ room_count_mode: 'fixed' });
    renderPage();

    expect(await screen.findByRole('radio', { name: FIXED })).toBeChecked();
    expect(screen.queryByText(NO_ROOMS)).not.toBeInTheDocument();
  });
});
