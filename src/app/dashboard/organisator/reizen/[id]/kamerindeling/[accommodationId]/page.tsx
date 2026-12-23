'use client';

import { useTranslations } from 'next-intl';

import { formatCalendarDate } from '@/lib/i18n/format';
import {
  bedlessPersonTypeLabels,
  buildBedlessOccupancySuffix,
  countBedsTaken,
} from '@/lib/utils/room-occupancy-label';
import DataField from '@/components/forms/DataField';
import InputField from '@/components/forms/InputField';
import OrganizerHeader from '@/components/layout/OrganizerHeader';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import SectionTitle from '@/components/layout/SectionTitle';
import RoomOccupantNames from '@/components/organizer/room-guides/RoomOccupantNames';
import EditButton from '@/components/ui/EditButton';
import { useAppLocale } from '@/hooks/useAppLocale';

import RoomAvailabilitySection from './room-availability-section';
import PageModals from './room-modals';
import StayBoard, { stayBoardHotels } from './stay/stay-board';
import { useOccupancyPersonTypes } from './use-occupancy-person-types';
import {
  type RoomManagementHandlers,
  type RoomManagementState,
  type UnassignedPilgrimWithReason,
  useRoomManagement,
} from './use-room-management';

import type { Pilgrim, RoomAvailability } from '@/lib/types';

function matchesRoomSearch(room: RoomAvailability, searchTerm: string): boolean {
  if (room.room_number.toLowerCase().includes(searchTerm)) {
    return true;
  }
  if (room.room_type.toLowerCase().includes(searchTerm)) {
    return true;
  }
  if (!room.assignments || room.assignments.length === 0) {
    return false;
  }
  return room.assignments.some((assignment) => {
    const pilgrim = assignment.pilgrim;
    if (!pilgrim) {
      return false;
    }
    const fullName = `${pilgrim.first_name || ''} ${pilgrim.last_name || ''}`.toLowerCase();
    return (
      fullName.includes(searchTerm) ||
      (pilgrim.first_name || '').toLowerCase().includes(searchTerm) ||
      (pilgrim.last_name || '').toLowerCase().includes(searchTerm)
    );
  });
}

function filterRoomsBySearch(rooms: RoomAvailability[], searchQuery: string): RoomAvailability[] {
  const trimmed = searchQuery.trim();
  if (!trimmed) {
    return rooms;
  }
  const searchTerm = trimmed.toLowerCase();
  return rooms.filter((room) => matchesRoomSearch(room, searchTerm));
}

function LoadingScreen() {
  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader currentPage="reizen" />
      <PageContainer>
        <div className="animate-pulse">
          <div className="mb-6 h-8 w-1/4 rounded bg-gray-200"></div>
          <div className="mb-6 h-10 w-1/3 rounded bg-gray-200"></div>
          <div className="rounded-lg bg-white shadow">
            <div className="h-12 rounded-t-lg bg-gray-200"></div>
            {[...Array(5)].map((_, idx) => (
              <div key={idx} className="h-16 border-b border-gray-200 bg-gray-100"></div>
            ))}
          </div>
        </div>
      </PageContainer>
    </div>
  );
}

function ErrorScreen({ message, onBack }: { message: string; onBack: () => void }) {
  const translate = useTranslations('trips.rooms.page');
  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader currentPage="reizen" />
      <PageContainer>
        <div className="rounded-lg border border-red-200 bg-red-50 p-4">
          <p className="text-red-800">{message}</p>
          <button
            onClick={onBack}
            className="mt-4 rounded-lg bg-red-600 px-4 py-2 text-white transition-colors hover:bg-red-700"
          >
            {translate('back')}
          </button>
        </div>
      </PageContainer>
    </div>
  );
}

interface AssignRoomsButtonProps {
  isAssigning: boolean;
  onStart: () => void;
}

function AssignRoomsButton({ isAssigning, onStart }: AssignRoomsButtonProps) {
  const translate = useTranslations('trips.rooms.allocation');
  const translateCommon = useTranslations('common');
  return (
    <button
      onClick={onStart}
      disabled={isAssigning}
      className="flex items-center rounded-lg bg-yellow-500 px-6 py-2 font-medium text-white transition-colors hover:bg-yellow-600 disabled:cursor-not-allowed disabled:opacity-70"
    >
      {isAssigning ? (
        <>
          <svg
            className="-ms-1 me-2 h-4 w-4 animate-spin text-white"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
          >
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            ></circle>
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
            ></path>
          </svg>
          {translateCommon('status.busy')}
        </>
      ) : (
        translate('assignRooms')
      )}
    </button>
  );
}

interface RoomListProps {
  filteredRoomAvailability: RoomAvailability[];
  searchQuery: string;
}

function RoomList({ filteredRoomAvailability, searchQuery }: RoomListProps) {
  const { personTypes, personTypeLabelByPilgrimId } = useOccupancyPersonTypes();
  const translate = useTranslations('trips.rooms.allocation');
  const translateOccupancy = useTranslations('trips.rooms.occupancy');
  const locale = useAppLocale();

  if (filteredRoomAvailability.length === 0) {
    return (
      <div className="col-span-12 py-8 text-center">
        <p className="text-gray-500">
          {searchQuery.trim() ? translate('noMatches') : translate('noRooms')}
        </p>
      </div>
    );
  }

  return (
    <>
      {filteredRoomAvailability.map((room) => {
        const assignments = room.assignments ?? [];
        const bedlessSuffix = buildBedlessOccupancySuffix(
          bedlessPersonTypeLabels(assignments, personTypeLabelByPilgrimId),
          personTypes,
          { translate: translateOccupancy, locale },
        );
        return (
          <div key={room.id} className="grid grid-cols-12 gap-4 border-b border-gray-100 py-2">
            <div className="col-span-2 text-center text-gray-800">{room.room_number}</div>
            <div className="col-span-3 text-center text-gray-800">
              <bdi>{room.room_type}</bdi>
            </div>
            <div className="col-span-5 text-center text-gray-800">
              <RoomOccupantNames
                assignments={assignments}
                guideAssignments={room.guide_assignments ?? []}
              />
            </div>
            <div className="col-span-2 text-center text-gray-800">
              <bdi dir="ltr">
                {countBedsTaken(room)}/{room.places}
              </bdi>
              {bedlessSuffix && <span className="ms-1 text-gray-500">{bedlessSuffix}</span>}
            </div>
          </div>
        );
      })}
    </>
  );
}

interface UnassignedPilgrimsSectionProps {
  unassignedPilgrims: Pilgrim[];
  unassignedPilgrimsWithReasons: UnassignedPilgrimWithReason[];
}

function UnassignedPilgrimsSection({
  unassignedPilgrims,
  unassignedPilgrimsWithReasons,
}: UnassignedPilgrimsSectionProps) {
  const translate = useTranslations('trips.rooms.unassigned');
  return (
    <div className="rounded-lg bg-white p-6 shadow">
      <SectionTitle
        title={translate('title', { count: unassignedPilgrims.length })}
        className="mb-6"
      />
      {unassignedPilgrims.length > 0 ? (
        <div className="space-y-2">
          {unassignedPilgrims.map((pilgrim, index) => {
            const pilgrimWithReason = unassignedPilgrimsWithReasons.find(
              (up) => up.pilgrim.id === pilgrim.id,
            );
            const reason =
              pilgrimWithReason?.reasonCode === 'not_assigned'
                ? translate('fallbackReason')
                : pilgrimWithReason?.reason || translate('fallbackReason');
            return (
              <div
                key={index}
                className="flex items-center space-x-3 rounded-lg border border-gray-200 p-3 rtl:space-x-reverse"
              >
                <div className="flex-1">
                  <span className="text-gray-800">
                    {pilgrim.first_name} {pilgrim.last_name}
                  </span>
                  <div className="mt-1 text-sm text-red-600">{reason}</div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="py-4 text-center text-gray-500">{translate('allAssigned')}</p>
      )}
    </div>
  );
}

interface PageBodyProps {
  state: RoomManagementState;
  handlers: RoomManagementHandlers;
  filteredRoomAvailability: RoomAvailability[];
}

interface RoomIndeligSectionProps {
  roomAvailability: RoomAvailability[];
  filteredRoomAvailability: RoomAvailability[];
  searchQuery: string;
  showRoomAssignmentButton: boolean;
  isAssigningRooms: boolean;
  tripStatus: string | undefined;
  handlers: RoomManagementHandlers;
}

function RoomIndelingSection({
  roomAvailability,
  filteredRoomAvailability,
  searchQuery,
  showRoomAssignmentButton,
  isAssigningRooms,
  tripStatus,
  handlers,
}: RoomIndeligSectionProps) {
  const translate = useTranslations('trips.rooms.allocation');
  const translateAvailability = useTranslations('trips.rooms.availability');
  const translateCommon = useTranslations('common');
  return (
    <div className="mb-6 rounded-lg bg-white p-6 shadow">
      <div className="mb-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <SectionTitle title={translate('title')} className="mb-0" />
          {roomAvailability.length > 0 && tripStatus !== 'archived' && (
            <EditButton onClick={handlers.handleNavigateToEdit} />
          )}
        </div>
        <div className="flex items-center space-x-4 rtl:space-x-reverse">
          {showRoomAssignmentButton && tripStatus !== 'archived' && (
            <AssignRoomsButton
              isAssigning={isAssigningRooms}
              onStart={handlers.handleStartRoomAssignment}
            />
          )}
          {roomAvailability.length > 0 && (
            <div className="flex items-center space-x-2 rtl:space-x-reverse">
              <InputField
                type="text"
                value={searchQuery}
                onChange={handlers.setSearchQuery}
                placeholder={translateCommon('actions.search')}
                className="ps-10 pe-4"
              />
              <svg
                className="absolute start-3 top-2.5 h-5 w-5 text-gray-400"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                />
              </svg>
            </div>
          )}
        </div>
      </div>

      {roomAvailability.length === 0 ? (
        <div className="py-12 text-center">
          <p className="text-lg text-gray-500">{translate('empty')}</p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="mb-4 grid grid-cols-12 gap-4">
            <div className="col-span-2 text-center font-semibold text-gray-800">
              {translate('roomNumber')}
            </div>
            <div className="col-span-3 text-center font-semibold text-gray-800">
              {translateAvailability('roomType')}
            </div>
            <div className="col-span-5 text-center font-semibold text-gray-800">
              {translate('pilgrims')}
            </div>
            <div className="col-span-2 text-center font-semibold text-gray-800">
              {translate('occupancy')}
            </div>
          </div>
          <RoomList filteredRoomAvailability={filteredRoomAvailability} searchQuery={searchQuery} />
        </div>
      )}
    </div>
  );
}

interface AccommodationHeaderProps {
  accommodation: RoomManagementState['accommodation'];
}

function AccommodationHeader({ accommodation }: AccommodationHeaderProps) {
  const translate = useTranslations('trips.rooms.page');
  const locale = useAppLocale();
  const formatDate = (dateString: string) => formatCalendarDate(dateString, locale, 'numeric');
  return (
    <div className="mb-8">
      <PageTitle title={accommodation?.hotel_name ?? translate('fallbackTitle')} className="mb-4" />
      <div className="grid max-w-md grid-cols-2 gap-4">
        <DataField
          label={translate('checkIn')}
          value={
            accommodation?.check_in_date
              ? formatDate(accommodation.check_in_date)
              : translate('notFilledIn')
          }
        />
        <DataField
          label={translate('checkOut')}
          value={
            accommodation?.check_out_date
              ? formatDate(accommodation.check_out_date)
              : translate('notFilledIn')
          }
        />
      </div>
    </div>
  );
}

function PageBody({ state, handlers, filteredRoomAvailability }: PageBodyProps) {
  const { accommodation, roomTypeCounts, roomAvailability, unassignedPilgrims, trip } = state;

  return (
    <div className="min-h-screen bg-gray-50" data-ph-mask>
      <OrganizerHeader currentPage="reizen" />
      <PageContainer>
        <AccommodationHeader accommodation={accommodation} />

        <RoomAvailabilitySection
          editingAvailability={state.editingAvailability}
          roomTypes={state.roomTypes}
          isSavingAvailability={state.isSavingAvailability}
          roomTypeCounts={state.roomTypeCounts}
          hasAccommodationsWithRoomData={state.hasAccommodationsWithRoomData}
          tripStatus={trip?.status}
          handlers={handlers}
        />

        <RoomIndelingSection
          roomAvailability={roomAvailability}
          filteredRoomAvailability={filteredRoomAvailability}
          searchQuery={state.searchQuery}
          showRoomAssignmentButton={state.showRoomAssignmentButton}
          isAssigningRooms={state.isAssigningRooms}
          tripStatus={trip?.status}
          handlers={handlers}
        />

        {roomTypeCounts.length > 0 && roomAvailability.length > 0 && (
          <UnassignedPilgrimsSection
            unassignedPilgrims={unassignedPilgrims}
            unassignedPilgrimsWithReasons={state.unassignedPilgrimsWithReasons}
          />
        )}

        <PageModals state={state} handlers={handlers} />
      </PageContainer>
    </div>
  );
}

export default function RoomManagementPage() {
  const { state, handlers } = useRoomManagement();
  const filteredRoomAvailability = filterRoomsBySearch(state.roomAvailability, state.searchQuery);

  // Card #803: a city with an upgrade hotel shows both hotels side by side. It comes before the
  // loading screen: a reload after a move must not take the two columns away.
  const stayHotels = stayBoardHotels(state.trip, state.accommodationId);
  if (state.trip && stayHotels) {
    return <StayBoard tripId={state.tripId} trip={state.trip} hotels={stayHotels} />;
  }

  if (state.loading) {
    return <LoadingScreen />;
  }

  if (state.error) {
    return <ErrorScreen message={state.error} onBack={handlers.handleNavigateBack} />;
  }

  return (
    <PageBody
      state={state}
      handlers={handlers}
      filteredRoomAvailability={filteredRoomAvailability}
    />
  );
}
