'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import {
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';

import { collectTripGuides } from '@/lib/helpers/room-guides';
import { findStayHotels, type StayHotel } from '@/lib/services/room-assignment/stay-board';
import { standardHotels, upgradeHotelsOf } from '@/lib/utils/upgrade-hotels';
import OrganizerHeader from '@/components/layout/OrganizerHeader';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import TripRoomRunDialogs from '@/components/organizer/trip-room-run/TripRoomRunDialogs';
import { useTripRoomRun } from '@/hooks/useTripRoomRun';

import RoomSearchField from '../room-search';
import { BookingLinksProvider } from './booking-links';
import { MirrorMovesCheckbox, MirrorMovesOutcome } from './mirror-moves';
import MoveConfirmDialog from './move-confirm-dialog';
import OtherHotelPicker from './other-hotel-picker';
import RoomCountModeSection from './room-count-mode-section';
import StaffRoomDialog, { type StaffPick } from './staff-room-dialog';
import StayColumn from './stay-column';
import { useMirrorMoves } from './use-mirror-moves';
import { useRoomEdits } from './use-room-edits';
import {
  announceRoomChange,
  type ColumnData,
  type Columns,
  placementOf,
  useStayMoves,
} from './use-stay-moves';

import type { DraggedPerson, DropTarget } from './drag-person';
import type { GroupGuide, Pilgrim, TripAccommodation, TripWithDetails, User } from '@/lib/types';

/** A drag must move this far before it starts, so a click stays a click. */
const POINTER_ACTIVATION_DISTANCE_PX = 5;

interface CityTabsProps {
  tripId: string;
  accommodations: TripAccommodation[];
  currentStayId: string;
}

function CityTabs({ tripId, accommodations, currentStayId }: CityTabsProps) {
  const translate = useTranslations('trips.rooms.stay');
  const stays = standardHotels(accommodations);
  if (stays.length < 2) {
    return null;
  }
  return (
    <nav aria-label={translate('cities')} className="mb-6 inline-flex rounded-lg bg-gray-200 p-1">
      {stays.map((stay) => {
        const hotelCount = 1 + upgradeHotelsOf(accommodations, stay.id).length;
        const current = stay.id === currentStayId;
        return (
          <Link
            key={stay.id}
            href={`/dashboard/organisator/reizen/${tripId}/kamerindeling/${stay.id}`}
            aria-current={current ? 'page' : undefined}
            className={`rounded-md px-4 py-1.5 ${current ? 'bg-white font-semibold shadow' : ''}`}
          >
            {hotelCount > 1
              ? translate('cityWithHotels', { city: stay.city, count: hotelCount })
              : stay.city}
          </Link>
        );
      })}
    </nav>
  );
}

function useColumns() {
  const [columns, setColumns] = useState<Columns>({});
  const report = useCallback((hotelId: string, data: ColumnData) => {
    setColumns((previous) => ({ ...previous, [hotelId]: data }));
  }, []);
  return { columns, report };
}

/** The guides of the trip without a room in this stay; empty until every hotel is loaded. */
function guidesWithoutRoom(
  trip: TripWithDetails,
  hotels: StayHotel[],
  columns: Columns,
): GroupGuide[] {
  if (!hotels.every((hotel) => columns[hotel.id])) {
    return [];
  }
  const placedIds = new Set(
    hotels
      .flatMap((hotel) => columns[hotel.id].rooms)
      .flatMap((room) => (room.guide_assignments ?? []).map((entry) => entry.guide_id)),
  );
  return collectTripGuides(trip).filter((guide) => !placedIds.has(guide.id));
}

interface StayBoardProps {
  tripId: string;
  user: User | null;
  trip: TripWithDetails;
  hotels: StayHotel[];
}

function useBoard({ tripId, user, trip, hotels }: StayBoardProps) {
  const translateErrors = useTranslations('trips.rooms.errors');
  const { columns, report } = useColumns();
  const upgradeStay =
    hotels.map((hotel) => columns[hotel.id]?.upgradeStay).find((stay) => stay) ?? null;
  const mirror = useMirrorMoves(tripId, trip);
  const moves = useStayMoves({
    tripId,
    columns,
    upgradeStay,
    mirror,
    fallbackError: translateErrors('addPilgrim'),
  });
  const edits = useRoomEdits({ tripId, user, mirror, roomCountMode: trip.room_count_mode });
  const run = useTripRoomRun({ tripId, onRoomsChanged: announceRoomChange });
  const unplacedGuides = guidesWithoutRoom(trip, hotels, columns);
  const [pickerHotelId, setPickerHotelId] = useState<string | null>(null);
  const [staffHotelId, setStaffHotelId] = useState<string | null>(null);
  return {
    columns,
    report,
    upgradeStay,
    mirror,
    moves,
    edits,
    run,
    unplacedGuides,
    pickerHotelId,
    setPickerHotelId,
    staffHotelId,
    setStaffHotelId,
  };
}

type Board = ReturnType<typeof useBoard>;

function dropPilgrim(board: Board, pilgrimId: string, { hotelId, roomId }: DropTarget): void {
  if (roomId) {
    board.moves.requestMove({ pilgrimId, hotelId, roomId });
    return;
  }
  const placement = placementOf(board.columns, pilgrimId);
  if (placement) {
    void board.edits.removePilgrim({ ...placement, pilgrimId });
  }
}

type DraggedGuide = Extract<DraggedPerson, { kind: 'guide' }>;

function dropGuide(board: Board, { guideId, from }: DraggedGuide, target: DropTarget): void {
  const { hotelId, roomId } = target;
  if (roomId && roomId !== from?.roomId) {
    void board.edits.moveGuide({ guideId, hotelId, roomId, from });
  } else if (!roomId && from) {
    void board.edits.removeGuide(from.hotelId, from.assignmentId);
  }
}

type DraggedOrganizer = Extract<DraggedPerson, { kind: 'organizer' }>;

function dropOrganizer(board: Board, { userId, from }: DraggedOrganizer, target: DropTarget) {
  const { hotelId, roomId } = target;
  if (!roomId) {
    void board.edits.removeOrganizer(from.hotelId, from.assignmentId);
  } else if (roomId !== from.roomId) {
    void board.edits.moveOrganizer({ userId, hotelId, roomId, from });
  }
}

function dropPerson(board: Board, person: DraggedPerson, target: DropTarget): void {
  if (person.kind === 'pilgrim') {
    dropPilgrim(board, person.pilgrimId, target);
  } else if (person.kind === 'guide') {
    dropGuide(board, person, target);
  } else {
    dropOrganizer(board, person, target);
  }
}

interface StayColumnsProps {
  board: Board;
  props: StayBoardProps;
  searchQuery: string;
}

function StayColumns({ board, props, searchQuery }: StayColumnsProps) {
  const translate = useTranslations('trips.rooms.stay');
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: POINTER_ACTIVATION_DISTANCE_PX },
    }),
    useSensor(KeyboardSensor),
  );
  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    const person = active.data.current?.person as DraggedPerson | undefined;
    const target = over?.data.current as DropTarget | undefined;
    if (person && target) {
      dropPerson(board, person, target);
    }
  };
  return (
    <DndContext
      sensors={sensors}
      accessibility={{ screenReaderInstructions: { draggable: translate('dragInstructions') } }}
      onDragEnd={handleDragEnd}
    >
      <div className={`grid gap-5 ${props.hotels.length > 1 ? 'lg:grid-cols-2' : ''}`}>
        {props.hotels.map((hotel) => (
          <StayColumn
            key={hotel.id}
            hotel={hotel}
            hotels={props.hotels}
            upgradeStay={board.upgradeStay}
            unplacedGuides={hotel.isUpgrade ? [] : board.unplacedGuides}
            edits={board.edits}
            run={board.run}
            searchQuery={searchQuery}
            onReport={board.report}
            onOtherHotel={board.setPickerHotelId}
            onAddStaff={board.setStaffHotelId}
          />
        ))}
      </div>
    </DndContext>
  );
}

function StaffDialog({ board, props }: { board: Board; props: StayBoardProps }) {
  const hotel = props.hotels.find((entry) => entry.id === board.staffHotelId);
  if (!hotel) {
    return null;
  }
  const close = () => board.setStaffHotelId(null);
  const place = (pick: StaffPick) => {
    close();
    void board.edits.moveOrganizer({ ...pick, hotelId: hotel.id });
  };
  return (
    <StaffRoomDialog
      hotel={hotel}
      hotels={props.hotels}
      columns={board.columns}
      organizationId={props.trip.organization_id}
      onPick={place}
      onClose={close}
    />
  );
}

function BoardDialogs({ board, props }: { board: Board; props: StayBoardProps }) {
  const { moves, columns, upgradeStay, pickerHotelId } = board;
  const pilgrims: Pilgrim[] = props.trip.pilgrims ?? [];
  const pickerHotel = props.hotels.find((hotel) => hotel.id === pickerHotelId);
  return (
    <>
      {pickerHotel && (
        <OtherHotelPicker
          hotel={pickerHotel}
          rooms={columns[pickerHotel.id]?.rooms ?? []}
          pilgrims={pilgrims}
          upgradeStay={upgradeStay}
          onClose={() => board.setPickerHotelId(null)}
          onPick={(move) => {
            board.setPickerHotelId(null);
            moves.requestMove(move);
          }}
        />
      )}
      {moves.pending && (
        <MoveConfirmDialog
          pending={moves.pending}
          hotels={props.hotels}
          columns={columns}
          upgradeStay={upgradeStay}
          pilgrims={pilgrims}
          saving={moves.saving}
          onConfirm={() => void moves.confirmMove()}
          onCancel={moves.cancelMove}
        />
      )}
      <StaffDialog board={board} props={props} />
      <TripRoomRunDialogs run={board.run} />
    </>
  );
}

/** The hotels of a stay side by side (card #803, design B3); one hotel has the whole page (#793). */
export default function StayBoard(props: StayBoardProps) {
  const translate = useTranslations('trips.rooms.stay');
  const board = useBoard(props);
  const [searchQuery, setSearchQuery] = useState('');
  const [{ id: stayId, city }] = props.hotels;
  const subtitle = translate(props.hotels.length > 1 ? 'subtitle' : 'subtitleOneHotel');
  const error = board.moves.error ?? board.edits.error;
  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader currentPage="reizen" />
      <PageContainer>
        <PageTitle title={translate('title', { city })} subtitle={subtitle} />
        <div className="flex flex-wrap items-start justify-between gap-4">
          <CityTabs
            tripId={props.tripId}
            accommodations={props.trip.accommodations}
            currentStayId={stayId}
          />
          <div className="ms-auto flex flex-wrap items-start gap-x-6">
            <MirrorMovesCheckbox mirror={board.mirror} />
            <div className="relative mb-6">
              <RoomSearchField value={searchQuery} onChange={setSearchQuery} />
            </div>
          </div>
        </div>
        {error && (
          <p role="alert" className="mb-4 rounded-lg bg-red-50 p-4 text-red-800">
            {error}
          </p>
        )}
        <MirrorMovesOutcome mirror={board.mirror} pilgrims={props.trip.pilgrims ?? []} />
        <RoomCountModeSection tripId={props.tripId} trip={props.trip} />
        <BookingLinksProvider tripId={props.tripId}>
          <StayColumns board={board} props={props} searchQuery={searchQuery} />
        </BookingLinksProvider>
        <BoardDialogs board={board} props={props} />
      </PageContainer>
    </div>
  );
}

/** The hotels to show for this hotel; null while the trip loads or when it has no such hotel. */
export function stayBoardHotels(
  trip: TripWithDetails | null,
  accommodationId: string,
): StayHotel[] | null {
  return trip ? findStayHotels(trip.accommodations ?? [], accommodationId) : null;
}
