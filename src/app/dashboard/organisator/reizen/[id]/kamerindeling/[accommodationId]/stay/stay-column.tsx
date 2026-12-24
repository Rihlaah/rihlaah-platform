'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { isDeliberatelyElsewhere } from '@/lib/services/room-assignment/hotel-stays';
import EditButton from '@/components/ui/EditButton';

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
import type { UpgradeStay } from '@/lib/services/room-assignment/hotel-stays';
import type { StayHotel } from '@/lib/services/room-assignment/stay-board';

export interface StayColumnProps {
  tripId: string;
  hotel: StayHotel;
  hotels: StayHotel[];
  upgradeStay: UpgradeStay | null;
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
  const thenReload = (write: () => Promise<void>) => async () => {
    await write();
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
  useEffect(() => {
    onReport(hotel.id, { rooms: roomAvailability, upgradeStay });
  }, [hotel.id, roomAvailability, upgradeStay, onReport]);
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

function ColumnHeader({ hotel }: { hotel: StayHotel }) {
  const translate = useTranslations('trips.rooms.stay');
  return (
    <div className="flex items-center justify-between gap-2">
      <h2 className="text-xl font-semibold text-gray-800">
        <bdi>{hotel.name}</bdi> · <bdi>{hotel.city}</bdi>
      </h2>
      <span
        className={`rounded-full px-3 py-1 text-xs font-semibold ${
          hotel.isUpgrade ? 'bg-yellow-100 text-yellow-800' : 'bg-gray-100 text-gray-700'
        }`}
      >
        {translate(hotel.isUpgrade ? 'upgrade' : 'standard')}
      </span>
    </div>
  );
}

interface ColumnActionsProps {
  column: Column;
  onOtherHotel: () => void;
}

function ColumnActions({ column, onOtherHotel }: ColumnActionsProps) {
  const translate = useTranslations('trips.rooms.stay');
  const commonStatus = useTranslations('common.status');
  const { state, handlers, startRun } = column;
  const busy = state.isAssigningRooms;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        onClick={startRun}
        disabled={busy || state.roomTypeCounts.length === 0}
        className="rounded-lg bg-yellow-500 px-4 py-2 font-medium text-white hover:bg-yellow-600 disabled:opacity-50"
      >
        {busy ? commonStatus('busy') : translate('assign')}
      </button>
      <button
        type="button"
        onClick={onOtherHotel}
        className="rounded-lg border border-yellow-500 px-4 py-2 text-yellow-600 hover:bg-yellow-50"
      >
        {translate('otherHotel')}
      </button>
      {state.roomAvailability.length > 0 && <EditButton onClick={handlers.handleNavigateToEdit} />}
    </div>
  );
}

function ColumnRooms({ column, props }: { column: Column; props: StayColumnProps }) {
  const translate = useTranslations('trips.rooms.allocation');
  const { state } = column;
  const disabled = state.trip?.status === 'archived';
  const isBookedElsewhere = bookedElsewhere(props.upgradeStay, props.hotel.id);
  const rooms = filterRoomsBySearch(state.roomAvailability, props.searchQuery);
  const noMatches = state.roomAvailability.length > 0 && rooms.length === 0;
  return (
    <>
      {state.roomAvailability.length === 0 && <p className="text-gray-500">{translate('empty')}</p>}
      {noMatches && <p className="text-gray-500">{translate('noMatches')}</p>}
      {rooms.map((room) => (
        <StayRoomCard
          key={room.id}
          hotelId={props.hotel.id}
          room={room}
          disabled={disabled}
          isBookedElsewhere={isBookedElsewhere}
        />
      ))}
      <StayUnplaced
        hotel={props.hotel}
        pilgrims={state.unassignedPilgrims}
        reasons={state.unassignedPilgrimsWithReasons}
        roomTypes={state.roomTypeCounts.map((count) => count.room_type)}
        disabled={disabled}
      />
    </>
  );
}

function ColumnBody({ column, props }: { column: Column; props: StayColumnProps }) {
  const { state, handlers } = column;
  return (
    <>
      {state.trip?.status !== 'archived' && (
        <ColumnActions column={column} onOtherHotel={() => props.onOtherHotel(props.hotel.id)} />
      )}
      <ColumnRooms column={column} props={props} />
      <RoomAvailabilitySection
        editingAvailability={state.editingAvailability}
        roomTypes={state.roomTypes}
        isSavingAvailability={state.isSavingAvailability}
        roomTypeCounts={state.roomTypeCounts}
        hasAccommodationsWithRoomData={state.hasAccommodationsWithRoomData}
        tripStatus={state.trip?.status}
        handlers={handlers}
      />
    </>
  );
}

export default function StayColumn(props: StayColumnProps) {
  const column = useColumn(props);
  const router = useRouter();
  const translate = useTranslations('trips.rooms.stay');
  const { state, handlers, gate, startRun, error } = column;
  const names: StayNames = {
    hotel: props.hotel,
    hotels: props.hotels,
    placementOf: props.placementOf,
  };
  return (
    <section
      aria-label={props.hotel.name}
      className="min-w-0 space-y-4 rounded-lg bg-white p-6 shadow"
    >
      <ColumnHeader hotel={props.hotel} />
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">
          {error}
        </p>
      )}
      {state.accommodation ? (
        <ColumnBody column={column} props={props} />
      ) : (
        <p className="text-gray-500">{translate('loading')}</p>
      )}
      <PageModals
        state={state}
        handlers={handlers}
        onStartAssignment={startRun}
        hotelName={props.hotel.name}
      />
      <RunDialogs gate={gate} names={names} onAssignFirst={(href) => router.push(href)} />
    </section>
  );
}
