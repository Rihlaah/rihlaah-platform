'use client';

import { useEffect } from 'react';
import { useTranslations } from 'next-intl';

import { formatCalendarDate } from '@/lib/i18n/format';
import { isDeliberatelyElsewhere } from '@/lib/services/room-assignment/hotel-stays';
import { hotelNightStart } from '@/lib/utils/hotel-night';
import { bookingsDecideRooms } from '@/lib/utils/room-count-mode';
import { useAppLocale } from '@/hooks/useAppLocale';

import RoomAvailabilitySection from '../room-availability-section';
import PageModals from '../room-modals';
import { filterRoomsBySearch } from '../room-search';
import { useRoomManagement } from '../use-room-management';
import StayRoomCard from './stay-room-card';
import StayUnplaced from './stay-unplaced';
import { announceRoomChange, type ColumnData } from './use-stay-moves';

import type { RoomManagementHandlers } from '../use-room-management';
import type { RoomEdits } from './use-room-edits';
import type { TripRoomRun } from '@/hooks/useTripRoomRun';
import type { UpgradeStay } from '@/lib/services/room-assignment/hotel-stays';
import type { StayHotel } from '@/lib/services/room-assignment/stay-board';
import type { GroupGuide, TripAccommodation } from '@/lib/types';

export interface StayColumnProps {
  hotel: StayHotel;
  hotels: StayHotel[];
  upgradeStay: UpgradeStay | null;
  /** The guides without a room in the stay: listed under its standard hotel. */
  unplacedGuides: GroupGuide[];
  edits: RoomEdits;
  /** Card #866: the automatic run of all hotels of the trip. */
  run: TripRoomRun;
  searchQuery: string;
  onReport: (hotelId: string, data: ColumnData) => void;
  onOtherHotel: (hotelId: string) => void;
  /** Card #869: opens "Medewerker toevoegen" for a hotel. */
  onAddStaff: (hotelId: string) => void;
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
    handleCopyRoomData: thenReload(handlers.handleCopyRoomData),
    handleConfirmRoomRemoval: thenReload(handlers.handleConfirmRoomRemoval),
  };
}

function useColumn({ hotel, run, onReport }: StayColumnProps) {
  const { state, handlers: plainHandlers } = useRoomManagement(hotel.id);
  const handlers = withReload(plainHandlers);
  const { roomAvailability, upgradeStay } = state;
  const loaded = !state.loading && state.accommodation !== null;
  useEffect(() => {
    if (loaded) {
      onReport(hotel.id, { rooms: roomAvailability, upgradeStay });
    }
  }, [hotel.id, roomAvailability, upgradeStay, loaded, onReport]);
  /** From the question after saving the availability: that dialog already asked to start. */
  const startConfirmedRun = () => {
    plainHandlers.handleCancelRoomAssignment();
    void run.start({ confirmed: true });
  };
  return { state, handlers, startConfirmedRun, error: state.error };
}

type Column = ReturnType<typeof useColumn>;

function StayDates({ accommodation }: { accommodation: TripAccommodation }) {
  const translate = useTranslations('trips.rooms.page');
  const locale = useAppLocale();
  const textOf = (date: string | null | undefined) =>
    date ? formatCalendarDate(date, locale, 'numeric') : translate('notFilledIn');
  // Card #854: after an early landing the rooms are needed from the night before the check-in.
  const firstNight = hotelNightStart(accommodation);
  const dates = [
    ...(firstNight === accommodation.check_in_date
      ? []
      : [{ label: translate('firstNight'), text: textOf(firstNight) }]),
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
  run: TripRoomRun;
  /** Absent for a city with one hotel: there is no other hotel to take somebody from. */
  onOtherHotel?: () => void;
  onAddStaff: () => void;
}

function ColumnActions({ column, run, onOtherHotel, onAddStaff }: ColumnActionsProps) {
  const translate = useTranslations('trips.rooms.stay');
  const translateStaff = useTranslations('trips.rooms.stay.staffDialog');
  const commonStatus = useTranslations('common.status');
  const busy = run.step.kind === 'loading';
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        onClick={() => !busy && void run.start({ confirmed: false })}
        disabled={column.state.roomTypeCounts.length === 0}
        aria-busy={busy}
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
      <button
        type="button"
        onClick={onAddStaff}
        className="rounded-lg border border-yellow-500 px-4 py-2 text-yellow-600 hover:bg-yellow-50"
      >
        {translateStaff('add')}
      </button>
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
          run={props.run}
          onAddStaff={() => props.onAddStaff(props.hotel.id)}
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
  const noRoomsText = bookingsDecideRooms(state.trip?.room_count_mode)
    ? translate('emptyFromBookings')
    : translate('empty');
  const emptyText = state.roomAvailability.length === 0 ? noRoomsText : translate('noMatches');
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
        roomCountMode={state.trip?.room_count_mode}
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
  const { state, handlers, startConfirmedRun } = column;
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
      <PageModals state={state} handlers={handlers} onStartAssignment={startConfirmedRun} />
    </section>
  );
}
