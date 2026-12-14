'use client';

import { useTranslations } from 'next-intl';

import { buildRoomRemovalMessage } from '@/lib/helpers/room-removal-message';
import { formatCalendarDate } from '@/lib/i18n/format';
import {
  bedlessPersonTypeLabels,
  buildBedlessOccupancySuffix,
  countBedsTaken,
} from '@/lib/utils/room-occupancy-label';
import DataField from '@/components/forms/DataField';
import InputField from '@/components/forms/InputField';
import SelectField from '@/components/forms/SelectField';
import OrganizerHeader from '@/components/layout/OrganizerHeader';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import SectionTitle from '@/components/layout/SectionTitle';
import ConfirmationModal from '@/components/modals/ConfirmationModal';
import StandardModal from '@/components/modals/StandardModal';
import RoomOccupantNames from '@/components/organizer/room-guides/RoomOccupantNames';
import EditButton from '@/components/ui/EditButton';
import { useAppLocale } from '@/hooks/useAppLocale';

import { useOccupancyPersonTypes } from './use-occupancy-person-types';
import {
  type AccommodationOption,
  MINIMUM_ROOM_PLACES,
  type RoomManagementHandlers,
  type RoomManagementState,
  type RoomTypeEntry,
  type RoomTypeField,
  type UnassignedPilgrimWithReason,
  useRoomManagement,
} from './use-room-management';

import type { Pilgrim, RoomAvailability, RoomTypeCount } from '@/lib/types';

/** Stored room types ("2-persoons") with the number of beds they stand for. */
const ROOM_TYPE_CAPACITIES = [1, 2, 3, 4];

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

interface RoomAvailabilityEditFormProps {
  roomTypes: RoomTypeEntry[];
  isSaving: boolean;
  onAdd: () => void;
  onCancel: () => void;
  onSave: () => void;
  onTypeChange: (index: number, field: RoomTypeField, value: string) => void;
}

function RoomAvailabilityEditForm({
  roomTypes,
  isSaving,
  onAdd,
  onCancel,
  onSave,
  onTypeChange,
}: RoomAvailabilityEditFormProps) {
  const translate = useTranslations('trips.rooms.availability');
  const translateCommon = useTranslations('common');
  const roomTypeOptions = ROOM_TYPE_CAPACITIES.map((count) => ({
    value: `${count}-persoons`,
    label: translate('roomTypeOption', { count }),
  }));
  return (
    <div className="space-y-4">
      <div className="mb-4 grid grid-cols-4 gap-4">
        <div className="font-semibold text-gray-800">{translate('roomType')}</div>
        <div className="font-semibold text-gray-800">{translate('roomCount')}</div>
        <div className="font-semibold text-gray-800">{translate('capacity')}</div>
        <div className="font-semibold text-gray-800">{translate('remarks')}</div>
      </div>

      {roomTypes.map((roomType, index) => (
        <div key={index} className="grid grid-cols-4 gap-4">
          <SelectField
            value={roomType.type}
            onChange={(value) => onTypeChange(index, 'type', value)}
            options={roomTypeOptions}
            placeholder={translate('selectRoomType')}
          />
          <InputField
            type="number"
            min={0}
            value={roomType.quantity}
            onChange={(value) => onTypeChange(index, 'quantity', value)}
            placeholder={translate('enterQuantity')}
          />
          <InputField
            type="number"
            min={MINIMUM_ROOM_PLACES}
            required
            value={roomType.places}
            onChange={(value) => onTypeChange(index, 'places', value)}
            placeholder={translate('capacityPerRoom')}
          />
          <InputField
            type="text"
            value={roomType.remarks}
            onChange={(value) => onTypeChange(index, 'remarks', value)}
            placeholder={translate('remarks')}
          />
        </div>
      ))}

      <div className="flex justify-between">
        <button
          onClick={onAdd}
          className="rounded-lg border border-yellow-400 px-4 py-2 text-yellow-400 transition-colors hover:bg-yellow-50"
        >
          {translate('addRoomType')}
        </button>
        <div className="flex space-x-3 rtl:space-x-reverse">
          <button
            onClick={onCancel}
            className="rounded-lg border border-gray-300 px-4 py-2 text-gray-600 transition-colors hover:bg-gray-50"
          >
            {translateCommon('actions.cancel')}
          </button>
          <button
            onClick={onSave}
            disabled={isSaving}
            className="flex items-center rounded-lg bg-yellow-400 px-4 py-2 text-gray-800 transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-70"
          >
            {isSaving ? (
              <>
                <svg
                  className="-ms-1 me-2 h-4 w-4 animate-spin text-gray-800"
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
              translateCommon('actions.save')
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

interface RoomTypeSummaryProps {
  roomTypeCounts: RoomTypeCount[];
  hasAccommodationsWithRoomData: boolean;
  onCopy: () => void;
  onEdit: () => void;
}

function RoomTypeSummary({
  roomTypeCounts,
  hasAccommodationsWithRoomData,
  onCopy,
  onEdit,
}: RoomTypeSummaryProps) {
  const translate = useTranslations('trips.rooms.availability');
  if (roomTypeCounts.length === 0) {
    return (
      <div className="py-12 text-center">
        <p className="mb-6 text-lg text-gray-500">{translate('empty')}</p>
        {hasAccommodationsWithRoomData && (
          <div className="flex justify-center space-x-4 rtl:space-x-reverse">
            <button
              onClick={onCopy}
              className="rounded-lg border-2 border-yellow-400 bg-white px-6 py-3 font-medium text-yellow-400 transition-colors hover:bg-yellow-50"
            >
              {translate('copyFromOther')}
            </button>
            <button
              onClick={onEdit}
              className="rounded-lg bg-yellow-400 px-6 py-3 font-medium text-gray-800 transition-colors hover:bg-yellow-500"
            >
              {translate('enterManually')}
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="mx-8 space-y-4">
      <div className="mb-4 grid grid-cols-12 gap-4">
        <div className="col-span-3 text-center font-semibold text-gray-800">
          {translate('roomType')}
        </div>
        <div className="col-span-3 text-center font-semibold text-gray-800">
          {translate('roomCount')}
        </div>
        <div className="col-span-2 text-center font-semibold text-gray-800">
          {translate('capacity')}
        </div>
        <div className="col-span-4 text-center font-semibold text-gray-800">
          {translate('remarks')}
        </div>
      </div>
      {roomTypeCounts.map((roomTypeCount) => (
        <div
          key={roomTypeCount.id}
          className="grid grid-cols-12 gap-4 border-b border-gray-100 py-2"
        >
          <div className="col-span-3 text-center text-gray-800">
            <bdi>{roomTypeCount.room_type}</bdi>
          </div>
          <div className="col-span-3 text-center text-gray-800">{roomTypeCount.count}</div>
          <div className="col-span-2 text-center text-gray-800">{roomTypeCount.places ?? '-'}</div>
          <div className="col-span-4 text-center text-gray-600">{roomTypeCount.remarks || '-'}</div>
        </div>
      ))}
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

interface CopyAccommodationModalContentProps {
  availableAccommodations: AccommodationOption[];
  selectedSourceAccommodation: string;
  copying: boolean;
  onSelect: (value: string) => void;
  onCancel: () => void;
  onConfirm: () => void;
}

function CopyAccommodationModalContent({
  availableAccommodations,
  selectedSourceAccommodation,
  copying,
  onSelect,
  onCancel,
  onConfirm,
}: CopyAccommodationModalContentProps) {
  const translate = useTranslations('trips.rooms.copy');
  const translateCommon = useTranslations('common');
  return (
    <div>
      <p className="mb-6 text-center text-gray-600">{translate('intro')}</p>

      {availableAccommodations.length === 0 ? (
        <p className="py-8 text-center text-gray-500">{translate('none')}</p>
      ) : (
        <div className="mb-8 space-y-4">
          {availableAccommodations.map((acc) => (
            <label
              key={acc.id}
              className="flex cursor-pointer items-center space-x-4 rounded-lg border border-gray-200 p-4 transition-colors hover:bg-gray-50 rtl:space-x-reverse"
            >
              <input
                type="radio"
                name="sourceAccommodation"
                value={acc.id}
                checked={selectedSourceAccommodation === acc.id}
                onChange={(e) => onSelect(e.target.value)}
                className="h-5 w-5 text-yellow-500"
              />
              <div className="flex-1">
                <div className="text-lg font-semibold text-gray-800">{acc.city}</div>
                <div className="text-gray-600">
                  <bdi>{acc.hotel_name}</bdi>
                </div>
                <div className="text-sm text-gray-500">
                  {translate('roomTypesAvailable', { count: acc.roomTypeCounts })}
                </div>
              </div>
            </label>
          ))}
        </div>
      )}

      <div className="flex justify-center space-x-4 rtl:space-x-reverse">
        <button
          onClick={onCancel}
          disabled={copying}
          className="min-w-[140px] rounded-lg border-2 border-yellow-500 bg-white px-8 py-3 font-medium text-yellow-500 transition-colors hover:bg-yellow-50 disabled:opacity-50"
        >
          {translateCommon('actions.cancel')}
        </button>
        <button
          onClick={onConfirm}
          disabled={copying || !selectedSourceAccommodation}
          className="min-w-[140px] rounded-lg bg-yellow-500 px-8 py-3 font-medium text-white transition-colors hover:bg-yellow-600 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {translateCommon('actions.continue')}
        </button>
      </div>
    </div>
  );
}

interface PageBodyProps {
  state: RoomManagementState;
  handlers: RoomManagementHandlers;
  filteredRoomAvailability: RoomAvailability[];
}

interface RoomAvailabilitySectionProps {
  editingAvailability: boolean;
  roomTypes: RoomTypeEntry[];
  isSavingAvailability: boolean;
  roomTypeCounts: RoomTypeCount[];
  hasAccommodationsWithRoomData: boolean;
  tripStatus: string | undefined;
  handlers: RoomManagementHandlers;
}

function RoomAvailabilitySection({
  editingAvailability,
  roomTypes,
  isSavingAvailability,
  roomTypeCounts,
  hasAccommodationsWithRoomData,
  tripStatus,
  handlers,
}: RoomAvailabilitySectionProps) {
  const translate = useTranslations('trips.rooms.availability');
  return (
    <div className="mb-6 rounded-lg bg-white p-6 shadow">
      <div className="mb-6 flex items-center gap-3">
        <SectionTitle title={translate('title')} className="mb-0" />
        {tripStatus !== 'archived' && <EditButton onClick={handlers.handleEditAvailability} />}
      </div>
      {editingAvailability ? (
        <RoomAvailabilityEditForm
          roomTypes={roomTypes}
          isSaving={isSavingAvailability}
          onAdd={handlers.handleAddRoomType}
          onCancel={handlers.handleCancelAvailability}
          onSave={handlers.handleSaveAvailability}
          onTypeChange={handlers.handleRoomTypeChange}
        />
      ) : (
        <RoomTypeSummary
          roomTypeCounts={roomTypeCounts}
          hasAccommodationsWithRoomData={hasAccommodationsWithRoomData}
          onCopy={handlers.handleShowCopyModal}
          onEdit={handlers.handleEditAvailability}
        />
      )}
    </div>
  );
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

interface PageModalsProps {
  state: RoomManagementState;
  handlers: RoomManagementHandlers;
}

function PageModals({ state, handlers }: PageModalsProps) {
  const translate = useTranslations('trips.rooms.modals');
  const translateRemoval = useTranslations('trips.rooms.removal');
  const translateCopy = useTranslations('trips.rooms.copy');
  const translateCommon = useTranslations('common');
  const locale = useAppLocale();
  const {
    showRoomRemovalModal,
    pendingRoomChanges,
    isConfirmingRemoval,
    showConfirmationModal,
    isAssigningRooms,
    showCopyModal,
    showCopyConfirmationModal,
    availableAccommodations,
    selectedSourceAccommodation,
    copying,
  } = state;

  return (
    <>
      <ConfirmationModal
        isOpen={showRoomRemovalModal}
        onCancel={handlers.handleCancelRoomRemoval}
        onConfirm={handlers.handleConfirmRoomRemoval}
        title={translate('removeTitle')}
        message={buildRoomRemovalMessage(pendingRoomChanges, translateRemoval, locale)}
        confirmButtonText={translateCommon('actions.delete')}
        cancelButtonText={translateCommon('actions.cancel')}
        isLoading={isConfirmingRemoval}
      />
      <ConfirmationModal
        isOpen={showConfirmationModal}
        onCancel={handlers.handleCancelRoomAssignment}
        onConfirm={handlers.handleStartRoomAssignment}
        title={translate('startTitle')}
        message={translate('startMessage')}
        confirmButtonText={translate('startConfirm')}
        cancelButtonText={translate('startLater')}
        isLoading={isAssigningRooms}
      />
      <StandardModal
        isOpen={showCopyModal}
        title={translateCopy('title')}
        onClose={handlers.handleCancelCopy}
        showCloseButton={false}
        maxWidth="md"
      >
        <CopyAccommodationModalContent
          availableAccommodations={availableAccommodations}
          selectedSourceAccommodation={selectedSourceAccommodation}
          copying={copying}
          onSelect={handlers.setSelectedSourceAccommodation}
          onCancel={handlers.handleCancelCopy}
          onConfirm={handlers.handleConfirmCopy}
        />
      </StandardModal>
      <ConfirmationModal
        isOpen={showCopyConfirmationModal}
        onCancel={handlers.handleCancelCopy}
        onConfirm={handlers.handleCopyRoomData}
        title={translate('copyConfirmTitle')}
        message={translate('copyConfirmMessage')}
        confirmButtonText={translate('copyConfirm')}
        cancelButtonText={translateCommon('actions.cancel')}
        isLoading={copying}
      />
    </>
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
