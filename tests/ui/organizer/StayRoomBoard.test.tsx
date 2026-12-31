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
  removePilgrim: vi.fn(),
  assignGuide: vi.fn(),
  removeGuide: vi.fn(),
  updateRoom: vi.fn(),
  deleteRoom: vi.fn(),
  syncCounts: vi.fn(),
  getKept: vi.fn(),
  runs: { voco: vi.fn(), addr: vi.fn() } as Record<string, ReturnType<typeof vi.fn>>,
  states: {} as Record<string, unknown>,
  /** The hotel in the address of the page. */
  pageHotelId: 'voco',
  dragEnd: null as null | ((event: unknown) => void),
}));

vi.mock('@/lib/supabase/client', () => ({ supabase: {} }));
vi.mock('@/components/layout/OrganizerHeader', () => ({ default: () => null }));
vi.mock('@/lib/database', () => ({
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
vi.mock('@/lib/actions/upgrade-stay', () => ({
  getKeptPilgrimsAction: mocks.getKept,
}));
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
        { handleStartRoomAssignment: mocks.runs[hotelId] } as Record<string, unknown>,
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
    isAssigningRooms: false,
    pendingRoomChanges: null,
  };
}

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
  ].forEach((write) => write.mockReset().mockResolvedValue(undefined));
  mocks.getKept.mockReset().mockResolvedValue([]);
  mocks.runs.voco.mockReset();
  mocks.runs.addr.mockReset();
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
  it('names the hotel in the question after saving its room availability', () => {
    mocks.states.addr = {
      ...(mocks.states.addr as object),
      showConfirmationModal: true,
    };
    renderPage();

    expect(screen.getByText('Kamerindeling voor The Address starten?')).toBeInTheDocument();
  });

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

describe('the automatic run of one hotel', () => {
  const KEPT = {
    pilgrimId: 'fatima',
    firstName: 'Fatima',
    lastName: 'el Amrani',
    bookedAccommodationId: 'voco',
    actualAccommodationId: 'addr',
  };

  async function assign(hotel: string) {
    await userEvent.click(column(hotel).getByRole('button', { name: 'Automatisch indelen' }));
  }

  const KEPT_LINE = 'Fatima el Amrani · geboekt VOCO · kamer 901 in The Address';
  const option = (name: string) => screen.getByRole('radio', { name });

  it('asks how to assign and places only pilgrims without a room by default', async () => {
    renderPage();

    await assign('VOCO');

    const group = within(screen.getByRole('group', { name: 'Hoe wil je indelen?' }));
    expect(group.getAllByRole('radio')).toHaveLength(2);
    expect(option('Alleen pelgrims zonder kamer')).toBeChecked();
    expect(option('Alles opnieuw')).not.toBeChecked();
    expect(mocks.runs.voco).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Indelen' }));
    await waitFor(() => expect(mocks.runs.voco).toHaveBeenCalledWith('unplaced_only'));
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
  });

  it('says that "Alles opnieuw" also removes what was moved by hand', async () => {
    renderPage();

    await assign('VOCO');

    expect(option('Alles opnieuw')).toHaveAccessibleDescription(
      'De kamerindeling van dit hotel wordt gewist en opnieuw opgebouwd. Ook wat je met de hand hebt verplaatst, verdwijnt. Kamers van begeleiders blijven staan.',
    );
  });

  it('changes the choice with the keyboard and starts from "Alleen pelgrims" again', async () => {
    renderPage();
    await assign('VOCO');

    option('Alleen pelgrims zonder kamer').focus();
    await userEvent.keyboard('{ArrowDown}');
    expect(option('Alles opnieuw')).toBeChecked();
    await userEvent.click(screen.getByRole('button', { name: 'Annuleren' }));
    expect(mocks.runs.voco).not.toHaveBeenCalled();
    await assign('VOCO');

    expect(option('Alleen pelgrims zonder kamer')).toBeChecked();
  });

  it('names who stays when everything is assigned again', async () => {
    mocks.getKept.mockResolvedValue([KEPT]);
    renderPage();

    await assign('The Address');

    expect(screen.queryByText(KEPT_LINE)).not.toBeInTheDocument();
    await userEvent.click(option('Alles opnieuw'));
    expect(screen.getByText(KEPT_LINE)).toBeInTheDocument();
    expect(mocks.runs.addr).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Indelen' }));
    await waitFor(() => expect(mocks.runs.addr).toHaveBeenCalledWith('rebuild'));
  });

  it('asks only how to assign, never about upgrades without a pilgrim', async () => {
    mocks.getKept.mockResolvedValue([KEPT]);
    renderPage();

    await assign('VOCO');

    expect(screen.getByRole('button', { name: 'Indelen' })).toBeInTheDocument();
    expect(screen.queryByText('Nog niet alle upgrades zijn toegewezen')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Eerst toewijzen' })).not.toBeInTheDocument();
  });

  it('runs at once on an empty hotel without open questions', async () => {
    mocks.states.voco = hotelState('voco', [room('v412', '412')], [ADAM]);
    renderPage();

    await assign('VOCO');

    await waitFor(() => expect(mocks.runs.voco).toHaveBeenCalledWith(undefined));
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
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
