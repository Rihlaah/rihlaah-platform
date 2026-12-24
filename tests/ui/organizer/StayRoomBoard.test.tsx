import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { RoomAssignmentRefusedError } from '@/lib/repositories/room-repository';

import { intlWrapper } from '../../stubs/intl-wrapper';

import RoomManagementPage from '@/app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/page';

/**
 * Card #803, design B3: both hotels of a stay side by side, with the confirmation of a move to the
 * other hotel and the two questions before an automatic run.
 */

const mocks = vi.hoisted(() => ({
  assignPilgrim: vi.fn(),
  getKept: vi.fn(),
  getUpgrades: vi.fn(),
  push: vi.fn(),
  runs: { voco: vi.fn(), addr: vi.fn() } as Record<string, ReturnType<typeof vi.fn>>,
  states: {} as Record<string, unknown>,
  dragEnd: null as null | ((event: unknown) => void),
}));

vi.mock('@/lib/supabase/client', () => ({ supabase: {} }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock('@/components/layout/OrganizerHeader', () => ({ default: () => null }));
vi.mock('@/lib/database', () => ({
  roomAssignmentService: { assignPilgrim: mocks.assignPilgrim },
}));
vi.mock('@/lib/actions/upgrade-stay', () => ({
  getKeptPilgrimsAction: mocks.getKept,
  getUnassignedUpgradesAction: mocks.getUpgrades,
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
    useRoomManagement: (hotelId = 'voco') => ({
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

function room(id: string, number: string, occupants: ReturnType<typeof person>[] = []) {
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
    guide_assignments: [],
  };
}

function hotelState(hotelId: string, rooms: unknown[], unplaced: unknown[]) {
  return {
    loading: false,
    error: null,
    searchQuery: '',
    tripId: 'trip-1',
    accommodationId: hotelId,
    trip: {
      status: 'active',
      accommodations: [MEDINA, VOCO, ADDRESS],
      pilgrims: [ADAM, FATIMA, BILAL, RACHID],
    },
    accommodation: { hotel_name: hotelId },
    roomTypeCounts: [{ id: `t-${hotelId}`, room_type: '3-persoons', count: 2, places: 3 }],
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
  mocks.getKept.mockReset().mockResolvedValue([]);
  mocks.getUpgrades.mockReset().mockResolvedValue([]);
  mocks.runs.voco.mockReset();
  mocks.runs.addr.mockReset();
  mocks.states.voco = hotelState('voco', [room('v412', '412', [ADAM])], [BILAL]);
  mocks.states.addr = hotelState('addr', [room('a901', '901', [FATIMA])], [RACHID]);
});

function renderPage() {
  const Intl = intl;
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Intl>
        <RoomManagementPage />
      </Intl>
    </QueryClientProvider>,
  );
}

const column = (name: string) => within(screen.getByRole('region', { name }));

async function drag(pilgrimId: string, hotelId: string, roomId: string) {
  await act(async () => {
    mocks.dragEnd?.({
      active: { data: { current: { pilgrimId } } },
      over: { data: { current: { hotelId, roomId } } },
    });
  });
}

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
    expect(screen.getByRole('link', { name: 'Mekka · 2 hotels' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    const voco = column('VOCO');
    expect(voco.getByRole('heading', { name: 'VOCO · Mekka' })).toBeInTheDocument();
    expect(voco.getByText('Standaard')).toBeInTheDocument();
    expect(voco.getByText('Niet geplaatst (1)')).toBeInTheDocument();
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

  it('first names the bookings with an upgrade that has no pilgrim', async () => {
    mocks.getUpgrades.mockResolvedValue([
      {
        bookingId: 'b151',
        bookingNumber: 'BK-2027-0151',
        familyName: 'Ouali',
        accommodationId: 'addr',
        unassignedCount: 1,
      },
    ]);
    renderPage();

    await assign('VOCO');

    expect(screen.getByRole('link', { name: 'BK-2027-0151 · familie Ouali' })).toHaveAttribute(
      'href',
      '/dashboard/organisator/boekingen/b151',
    );
    expect(screen.getByText(/1 upgrade niet toegewezen/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Eerst toewijzen' }));
    expect(mocks.push).toHaveBeenCalledWith('/dashboard/organisator/boekingen/b151');
    expect(mocks.runs.voco).not.toHaveBeenCalled();
  });

  it('names who stays before a new run', async () => {
    mocks.getKept.mockResolvedValue([KEPT]);
    renderPage();

    await assign('The Address');

    expect(
      screen.getByText('Fatima el Amrani · geboekt VOCO · kamer 901 in The Address'),
    ).toBeInTheDocument();
    expect(mocks.runs.addr).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Opnieuw indelen' }));
    await waitFor(() => expect(mocks.runs.addr).toHaveBeenCalled());
  });

  it('runs at once on an empty hotel without open questions', async () => {
    mocks.states.voco = hotelState('voco', [room('v412', '412')], [ADAM]);
    renderPage();

    await assign('VOCO');

    await waitFor(() => expect(mocks.runs.voco).toHaveBeenCalled());
  });
});

describe('a city with one hotel', () => {
  it('keeps the page of one hotel', () => {
    mocks.states.voco = {
      ...hotelState('med', [], []),
      accommodationId: 'med',
      accommodation: { hotel_name: 'Anwar' },
    };
    renderPage();

    expect(screen.getByText('Kamerbeschikbaarheid')).toBeInTheDocument();
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });
});
