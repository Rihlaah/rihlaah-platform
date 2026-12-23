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

import { findSideBySideHotels, type StayHotel } from '@/lib/services/room-assignment/stay-board';
import { standardHotels, upgradeHotelsOf } from '@/lib/utils/upgrade-hotels';
import OrganizerHeader from '@/components/layout/OrganizerHeader';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';

import RoomSearchField from '../room-search';
import MoveConfirmDialog from './move-confirm-dialog';
import OtherHotelPicker from './other-hotel-picker';
import StayColumn from './stay-column';
import {
  type ColumnData,
  type Columns,
  type Move,
  placementOf,
  useStayMoves,
} from './use-stay-moves';

import type { Pilgrim, TripAccommodation, TripWithDetails } from '@/lib/types';

/** A drag must move this far before it starts, so a click stays a click. */
const POINTER_ACTIVATION_DISTANCE_PX = 5;

interface CityTabsProps {
  tripId: string;
  accommodations: TripAccommodation[];
  currentStayId: string;
}

function CityTabs({ tripId, accommodations, currentStayId }: CityTabsProps) {
  const translate = useTranslations('trips.rooms.stay');
  return (
    <nav aria-label={translate('cities')} className="mb-6 inline-flex rounded-lg bg-gray-200 p-1">
      {standardHotels(accommodations).map((stay) => {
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

interface StayBoardProps {
  tripId: string;
  trip: TripWithDetails;
  hotels: StayHotel[];
}

function useBoard({ tripId, hotels }: StayBoardProps) {
  const translateErrors = useTranslations('trips.rooms.errors');
  const { columns, report } = useColumns();
  const upgradeStay =
    hotels.map((hotel) => columns[hotel.id]?.upgradeStay).find((stay) => stay) ?? null;
  const moves = useStayMoves({
    tripId,
    columns,
    upgradeStay,
    fallbackError: translateErrors('addPilgrim'),
  });
  const [pickerHotelId, setPickerHotelId] = useState<string | null>(null);
  return { columns, report, upgradeStay, moves, pickerHotelId, setPickerHotelId };
}

type Board = ReturnType<typeof useBoard>;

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
    const pilgrimId = active.data.current?.pilgrimId as string | undefined;
    const target = over?.data.current as Omit<Move, 'pilgrimId'> | undefined;
    if (pilgrimId && target) {
      board.moves.requestMove({ pilgrimId, ...target });
    }
  };
  return (
    <DndContext
      sensors={sensors}
      accessibility={{ screenReaderInstructions: { draggable: translate('dragInstructions') } }}
      onDragEnd={handleDragEnd}
    >
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {props.hotels.map((hotel) => (
          <StayColumn
            key={hotel.id}
            tripId={props.tripId}
            hotel={hotel}
            hotels={props.hotels}
            upgradeStay={board.upgradeStay}
            placementOf={(pilgrimId) => placementOf(board.columns, pilgrimId)}
            searchQuery={searchQuery}
            onReport={board.report}
            onOtherHotel={board.setPickerHotelId}
          />
        ))}
      </div>
    </DndContext>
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
    </>
  );
}

/** Card #803, design B3: both hotels of a stay side by side. */
export default function StayBoard(props: StayBoardProps) {
  const translate = useTranslations('trips.rooms.stay');
  const board = useBoard(props);
  const [searchQuery, setSearchQuery] = useState('');
  const [{ id: stayId, city }] = props.hotels;
  return (
    <div className="min-h-screen bg-gray-50" data-ph-mask>
      <OrganizerHeader currentPage="reizen" />
      <PageContainer>
        <PageTitle title={translate('title', { city })} subtitle={translate('subtitle')} />
        <div className="flex flex-wrap items-start justify-between gap-4">
          <CityTabs
            tripId={props.tripId}
            accommodations={props.trip.accommodations}
            currentStayId={stayId}
          />
          <div className="relative mb-6">
            <RoomSearchField value={searchQuery} onChange={setSearchQuery} />
          </div>
        </div>
        {board.moves.error && (
          <p role="alert" className="mb-4 rounded-lg bg-red-50 p-4 text-red-800">
            {board.moves.error}
          </p>
        )}
        <StayColumns board={board} props={props} searchQuery={searchQuery} />
        <BoardDialogs board={board} props={props} />
      </PageContainer>
    </div>
  );
}

/** The hotels to show side by side for this hotel, or null for a city with one hotel. */
export function stayBoardHotels(
  trip: TripWithDetails | null,
  accommodationId: string,
): StayHotel[] | null {
  return trip ? findSideBySideHotels(trip.accommodations ?? [], accommodationId) : null;
}
