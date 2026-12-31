'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';

import { formatCalendarDate } from '@/lib/i18n/format';
import { isDeliberatelyElsewhere } from '@/lib/services/room-assignment/hotel-stays';
import { useAppLocale } from '@/hooks/useAppLocale';

import RoomAvailabilitySection from '../room-availability-section';
import PageModals from '../room-modals';
import { filterRoomsBySearch } from '../room-search';
import { useRoomManagement } from '../use-room-management';
import RunDialogs, { type StayNames } from './run-dialogs';
import StayRoomCard from './stay-room-card';
import StayUnplaced from './stay-unplaced';
import { useRunGate } from './use-run-gate';
import { announceRoomChange, type ColumnData, type RoomPlacement } from './use-stay-moves';

import type { RoomManagementHandlers } from '../use-room-management';
import type { RoomEdits } from './use-room-edits';
import type { UpgradeStay } from '@/lib/services/room-assignment/hotel-stays';
import type { StayHotel } from '@/lib/services/room-assignment/stay-board';
import type { GroupGuide, TripAccommodation } from '@/lib/types';

export interface StayColumnProps {
  tripId: string;
  hotel: StayHotel;
  hotels: StayHotel[];
  upgradeStay: UpgradeStay | null;
  /** The guides without a room in the stay: listed under its standard hotel. */
  unplacedGuides: GroupGuide[];
  edits: RoomEdits;
  placementOf: (pilgrimId: string) => RoomPlacement | null;
  searchQuery: string;
  onReport: (hotelId: string, data: ColumnData) => void;
  onOtherHotel: (hotelId: string) => void;
}

/** A pilgrim in this hotel who booked another one, on purpose or not. */
function bookedElsewhere(upgradeStay: UpgradeStay | null, hotelId: string) {
  return (pilgrimId: string) => {
    const stay = upgradeStay?.stays.find((entry) => entry.pilgrimId === pilgrimId);
    return Boolean(
      stay && (isDeliberatelyElsewhere(stay) || stay.bookedAccommodationId !== hotelId),
    );
  };
}

/** Writes of this column also change the other hotel, so every column reloads afterwards. */
function withReload(handlers: RoomManagementHandlers): RoomManagementHandlers {
  const thenReload =
    <Args extends unknown[]>(write: (...args: Args) => Promise<void>) =>
    async (...args: Args) => {
      await write(...args);
      announceRoomChange();
    };
  return {
    ...handlers,
    handleStartRoomAssignment: thenReload(handlers.handleStartRoomAssignment),
    handleCopyRoomData: thenReload(handlers.handleCopyRoomData),
    handleConfirmRoomRemoval: thenReload(handlers.handleConfirmRoomRemoval),
  };
}

function useColumn({ tripId, hotel, onReport }: StayColumnProps) {
  const { state, handlers: plainHandlers } = useRoomManagement(hotel.id);
  const handlers = withReload(plainHandlers);
  const translateErrors = useTranslations('trips.rooms.errors');
  const { roomAvailability, upgradeStay } = state;
  const loaded = !state.loading && state.accommodation !== null;
  useEffect(() => {
    if (loaded) {
      onReport(hotel.id, { rooms: roomAvailability, upgradeStay });
    }
  }, [hotel.id, roomAvailability, upgradeStay, loaded, onReport]);
  const [gateFailed, setGateFailed] = useState(false);
  const gate = useRunGate({
    tripId,
    hotelId: hotel.id,
    hasAssignments: roomAvailability.some((room) => (room.assignments?.length ?? 0) > 0),
    run: handlers.handleStartRoomAssignment,
    onError: () => setGateFailed(true),
  });
  const startRun = () => {
    setGateFailed(false);
    plainHandlers.handleCancelRoomAssignment();
    void gate.start();
  };
  const error = gateFailed ? translateErrors('autoError') : state.error;
  return { state, handlers, gate, startRun, error };
}

type Column = ReturnType<typeof useColumn>;

function StayDates({ accommodation }: { accommodation: TripAccommodation }) {
  const translate = useTranslations('trips.rooms.page');
  const locale = useAppLocale();
  const textOf = (date: string | null | undefined) =>
    date ? formatCalendarDate(date, locale, 'numeric') : translate('notFilledIn');
  const dates = [
    { label: translate('checkIn'), text: textOf(accommodation.check_in_date) },
    { label: translate('checkOut'), text: textOf(accommodation.check_out_date) },
  ];
  return (
    <dl className="mt-1 flex flex-wrap gap-x-4 text-sm text-gray-600">
      {dates.map(({ label, text }) => (
        <div key={label} className="flex gap-1">
          <dt>{label}</dt>
          <dd className="text-gray-800">{text}</dd>
        </div>
      ))}
    </dl>
  );
}

interface ColumnHeaderProps {
  hotel: StayHotel;
  accommodation: TripAccommodation | null;
  /** Only a stay with two hotels says which one is the upgrade. */
  showKind: boolean;
}

function ColumnHeader({ hotel, accommodation, showKind }: ColumnHeaderProps) {
  const translate = useTranslations('trips.rooms.stay');
  return (
    <div className="flex items-start justify-between gap-2">
      <div>
        <h2 className="text-xl font-semibold text-gray-800">
          <bdi>{hotel.name}</bdi> · <bdi>{hotel.city}</bdi>
        </h2>
        {accommodation && <StayDates accommodation={accommodation} />}
      </div>
      {showKind && (
        <span
          className={`rounded-full px-3 py-1 text-xs font-semibold ${
            hotel.isUpgrade ? 'bg-yellow-100 text-yellow-800' : 'bg-gray-100 text-gray-700'
          }`}
        >
          {translate(hotel.isUpgrade ? 'upgrade' : 'standard')}
        </span>
      )}
    </div>
  );
}

interface ColumnActionsProps {
  column: Column;
  /** Absent for a city with one hotel: there is no other hotel to take somebody from. */
  onOtherHotel?: () => void;
}

function ColumnActions({ column, onOtherHotel }: ColumnActionsProps) {
  const translate = useTranslations('trips.rooms.stay');
  const commonStatus = useTranslations('common.status');
  const { state, startRun } = column;
  const busy = state.isAssigningRooms;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        onClick={startRun}
        disabled={busy || state.roomTypeCounts.length === 0}
        className="rounded-lg bg-yellow-400 px-4 py-2 font-medium text-gray-800 hover:bg-yellow-500 disabled:opacity-50"
      >
        {busy ? commonStatus('busy') : translate('assign')}
      </button>
      {onOtherHotel && (
        <button
          type="button"
          onClick={onOtherHotel}
          className="rounded-lg border border-yellow-500 px-4 py-2 text-yellow-600 hover:bg-yellow-50"
        >
          {translate('otherHotel')}
        </button>
      )}
    </div>
  );
}

interface ColumnPartProps {
  column: Column;
  props: StayColumnProps;
}

function ColumnToolbar({ column, props }: ColumnPartProps) {
  const translate = useTranslations('trips.rooms.allocation');
  const hasOtherHotel = props.hotels.length > 1;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h3 className="text-lg font-semibold text-gray-900">{translate('title')}</h3>
      {column.state.trip?.status !== 'archived' && (
        <ColumnActions
          column={column}
          onOtherHotel={hasOtherHotel ? () => props.onOtherHotel(props.hotel.id) : undefined}
        />
      )}
    </div>
  );
}

function ColumnRooms({ column, props }: ColumnPartProps) {
  const translate = useTranslations('trips.rooms.allocation');
  const { state } = column;
  const rooms = filterRoomsBySearch(state.roomAvailability, props.searchQuery);
  const emptyText = translate(state.roomAvailability.length === 0 ? 'empty' : 'noMatches');
  return (
    <div
      className={`grid content-start gap-3 ${props.hotels.length === 1 ? 'lg:grid-cols-2' : ''}`}
    >
      {rooms.length === 0 && <p className="text-gray-500">{emptyText}</p>}
      {rooms.map((room) => (
        <StayRoomCard
          key={room.id}
          hotelId={props.hotel.id}
          room={room}
          disabled={state.trip?.status === 'archived'}
          isBookedElsewhere={bookedElsewhere(props.upgradeStay, props.hotel.id)}
          edits={props.edits}
        />
      ))}
    </div>
  );
}

function ColumnBody({ column, props }: ColumnPartProps) {
  const { state, handlers } = column;
  return (
    <>
      <RoomAvailabilitySection
        editingAvailability={state.editingAvailability}
        roomTypes={state.roomTypes}
        isSavingAvailability={state.isSavingAvailability}
        roomTypeCounts={state.roomTypeCounts}
        hasAccommodationsWithRoomData={state.hasAccommodationsWithRoomData}
        tripStatus={state.trip?.status}
        handlers={handlers}
      />
      <ColumnToolbar column={column} props={props} />
      <ColumnRooms column={column} props={props} />
      <StayUnplaced
        hotel={props.hotel}
        pilgrims={state.unassignedPilgrims}
        guides={props.unplacedGuides}
        reasons={state.unassignedPilgrimsWithReasons}
        roomTypes={state.roomTypeCounts.map((count) => count.room_type)}
        disabled={state.trip?.status === 'archived'}
        wide={props.hotels.length === 1}
      />
    </>
  );
}

function ColumnTop({ column, props }: ColumnPartProps) {
  return (
    <div className="space-y-3">
      <ColumnHeader
        hotel={props.hotel}
        accommodation={column.state.accommodation}
        showKind={props.hotels.length > 1}
      />
      {column.error && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">
          {column.error}
        </p>
      )}
    </div>
  );
}

/**
 * The five parts of a column sit on rows that the columns share (subgrid), so both hotels are
 * equally long and each part starts at the same height.
 */
const COLUMN_ROWS = 'lg:row-span-5 lg:grid-rows-subgrid';

export default function StayColumn(props: StayColumnProps) {
  const column = useColumn(props);
  const translate = useTranslations('trips.rooms.stay');
  const { state, handlers, gate, startRun } = column;
  const names: StayNames = {
    hotel: props.hotel,
    hotels: props.hotels,
    placementOf: props.placementOf,
  };
  return (
    <section
      aria-label={props.hotel.name}
      className={`grid min-w-0 content-start gap-5 rounded-lg bg-white p-6 shadow ${COLUMN_ROWS}`}
    >
      <ColumnTop column={column} props={props} />
      {state.accommodation && state.roomTypeCountsLoaded ? (
        <ColumnBody column={column} props={props} />
      ) : (
        !column.error && <p className="text-gray-500">{translate('loading')}</p>
      )}
      <PageModals
        state={state}
        handlers={handlers}
        onStartAssignment={startRun}
        hotelName={props.hotels.length > 1 ? props.hotel.name : undefined}
      />
      <RunDialogs gate={gate} names={names} />
    </section>
  );
}
