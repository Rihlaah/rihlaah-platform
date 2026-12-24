'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';

import {
  bedlessPersonTypeLabels,
  buildBedlessOccupancySuffix,
  countBedsTaken,
  personTypeSingularName,
} from '@/lib/utils/room-occupancy-label';
import OrganizerHeader from '@/components/layout/OrganizerHeader';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import SectionTitle from '@/components/layout/SectionTitle';
import ConfirmationModal from '@/components/modals/ConfirmationModal';
import RoomGuideRows from '@/components/organizer/room-guides/RoomGuideRows';
import RoomOccupantNames from '@/components/organizer/room-guides/RoomOccupantNames';
import TripGuidesPanel from '@/components/organizer/room-guides/TripGuidesPanel';
import { useAppLocale } from '@/hooks/useAppLocale';

import { useOccupancyPersonTypes } from '../use-occupancy-person-types';
import { translateRoomEditError } from './room-edit-errors';
import {
  type EditRoomAssignmentState,
  isRoomFull,
  occupancyButtonTitle,
  useEditRoomAssignment,
} from './use-edit-room-assignment';

import type { Translate } from '@/lib/i18n/translate';
import type { GroupGuide, Pilgrim, RoomAvailability } from '@/lib/types';

interface OccupancyDisplayProps {
  room: RoomAvailability;
}

function roomMatchesSearch(room: RoomAvailability, searchTerm: string): boolean {
  if (room.room_number.toLowerCase().includes(searchTerm)) {
    return true;
  }
  if (room.room_type.toLowerCase().includes(searchTerm)) {
    return true;
  }
  return (room.assignments ?? []).some((assignment) => {
    const fullName =
      `${assignment.pilgrim?.first_name ?? ''} ${assignment.pilgrim?.last_name ?? ''}`.toLowerCase();
    return fullName.includes(searchTerm);
  });
}

function filterRoomsByQuery(rooms: RoomAvailability[], searchQuery: string): RoomAvailability[] {
  if (!searchQuery.trim()) {
    return rooms;
  }
  const searchTerm = searchQuery.toLowerCase();
  return rooms.filter((room) => roomMatchesSearch(room, searchTerm));
}

interface ErrorBannerProps {
  message: string;
}

function ErrorBanner({ message }: ErrorBannerProps) {
  return (
    <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4">
      <p className="text-red-800">{message}</p>
    </div>
  );
}

interface DeleteRoomModalProps {
  selectedRoom: RoomAvailability;
  saving: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

function describeRoomOccupants(selectedRoom: RoomAvailability, translate: Translate): string {
  const pilgrimCount = selectedRoom.assignments?.length ?? 0;
  const guideCount = selectedRoom.guide_assignments?.length ?? 0;
  const parts: string[] = [];
  if (pilgrimCount > 0) {
    parts.push(translate('deleteModal.pilgrims', { count: pilgrimCount }));
  }
  if (guideCount > 0) {
    parts.push(translate('deleteModal.guides', { count: guideCount }));
  }
  return parts.length === 2
    ? translate('deleteModal.and', { first: parts[0], second: parts[1] })
    : parts.join('');
}

function buildDeleteRoomMessage(selectedRoom: RoomAvailability, translate: Translate): string {
  const occupants = describeRoomOccupants(selectedRoom, translate);
  const number = selectedRoom.room_number;
  if (occupants) {
    const count =
      (selectedRoom.assignments?.length ?? 0) + (selectedRoom.guide_assignments?.length ?? 0);
    return translate('deleteModal.messageWithOccupants', { number, occupants, count });
  }
  return translate('deleteModal.message', { number });
}

function DeleteRoomModal({ selectedRoom, saving, onConfirm, onCancel }: DeleteRoomModalProps) {
  const translate = useTranslations('trips.rooms.edit');
  const commonActions = useTranslations('common.actions');
  return (
    <ConfirmationModal
      isOpen
      onCancel={onCancel}
      onConfirm={onConfirm}
      title={translate('deleteModal.title')}
      message={buildDeleteRoomMessage(selectedRoom, translate)}
      confirmButtonText={commonActions('delete')}
      cancelButtonText={commonActions('cancel')}
      isLoading={saving}
    />
  );
}

interface RoomSearchInputProps {
  searchQuery: string;
  onSearch: (query: string) => void;
}

function RoomSearchInput({ searchQuery, onSearch }: RoomSearchInputProps) {
  const translate = useTranslations('trips.rooms.edit');
  return (
    <div className="relative mb-4">
      <input
        type="text"
        value={searchQuery}
        onChange={(e) => onSearch(e.target.value)}
        placeholder={translate('searchPlaceholder')}
        className="w-full rounded-lg border border-gray-300 py-2 ps-10 pe-4 focus:border-transparent focus:ring-2 focus:ring-yellow-500"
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
  );
}

function OccupancyDisplay({ room }: OccupancyDisplayProps) {
  const translateOccupancy = useTranslations('trips.rooms.occupancy');
  const locale = useAppLocale();
  const { personTypes, personTypeLabelByPilgrimId } = useOccupancyPersonTypes();
  const assignments = room.assignments ?? [];
  const bedlessSuffix = buildBedlessOccupancySuffix(
    bedlessPersonTypeLabels(assignments, personTypeLabelByPilgrimId),
    personTypes,
    { translate: translateOccupancy, locale },
  );
  return (
    <>
      {countBedsTaken(room)}/{room.places}
      {bedlessSuffix && <span className="ms-1 text-gray-500">{bedlessSuffix}</span>}
    </>
  );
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
            {[...Array(5)].map((_, index) => (
              <div key={index} className="h-16 border-b border-gray-200 bg-gray-100"></div>
            ))}
          </div>
        </div>
      </PageContainer>
    </div>
  );
}

interface ErrorScreenProps {
  message: string;
  onBack: () => void;
}

function ErrorScreen({ message, onBack }: ErrorScreenProps) {
  const translate = useTranslations('trips.rooms.edit');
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

interface RoomNameEditorProps {
  editingRoomName: boolean;
  newRoomName: string;
  selectedRoom: RoomAvailability | null;
  saving: boolean;
  onNewRoomNameChange: (name: string) => void;
  onSave: () => void;
  onCancel: () => void;
  onEditStart: () => void;
}

function RoomNameEditor({
  editingRoomName,
  newRoomName,
  selectedRoom,
  saving,
  onNewRoomNameChange,
  onSave,
  onCancel,
  onEditStart,
}: RoomNameEditorProps) {
  const translate = useTranslations('trips.rooms.edit');
  const commonActions = useTranslations('common.actions');
  if (editingRoomName) {
    const isSaveDisabled =
      saving || !newRoomName.trim() || newRoomName === selectedRoom?.room_number;
    return (
      <div className="flex items-center space-x-1 rtl:space-x-reverse" style={{ gap: '10px' }}>
        <input
          type="text"
          value={newRoomName}
          onChange={(e) => onNewRoomNameChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              onSave();
            } else if (e.key === 'Escape') {
              onCancel();
            }
          }}
          onBlur={(e) => {
            const currentTarget = e.currentTarget;
            const relatedTarget = e.relatedTarget as HTMLElement;
            if (relatedTarget && currentTarget.closest('.room-section')?.contains(relatedTarget)) {
              return;
            }
            if (newRoomName === selectedRoom?.room_number) {
              onCancel();
            }
          }}
          className="rounded border border-gray-300 px-2 py-1 text-xl font-semibold text-gray-800"
          placeholder={translate('roomNamePlaceholder')}
          autoFocus
        />
        <span
          onClick={isSaveDisabled ? undefined : onSave}
          className={`font-medium transition-colors ${
            isSaveDisabled
              ? 'cursor-not-allowed text-gray-400'
              : 'cursor-pointer text-yellow-500 hover:text-yellow-600'
          }`}
          title={commonActions('save')}
        >
          {commonActions('save')}
        </span>
      </div>
    );
  }

  return (
    <div className="flex items-center space-x-2 rtl:space-x-reverse">
      <SectionTitle
        title={
          selectedRoom
            ? translate('roomTitle', { number: selectedRoom.room_number })
            : translate('selectRoom')
        }
        className="mb-0"
      />
      {selectedRoom && (
        <button
          onClick={onEditStart}
          disabled={saving}
          className="text-gray-500 transition-colors hover:text-gray-700 disabled:opacity-50"
          title={translate('editRoomName')}
        >
          <Image src="/icons/Edit_icon.png" alt={translate('editIcon')} width={25} height={30} />
        </button>
      )}
    </div>
  );
}

interface RoomAssignmentContentProps {
  state: ReturnType<typeof useEditRoomAssignment>['state'];
  handlers: ReturnType<typeof useEditRoomAssignment>['handlers'];
}

function RoomAssignmentContent({ state, handlers }: RoomAssignmentContentProps) {
  const translate = useTranslations('trips.rooms.edit');
  const translateErrors = useTranslations('trips.rooms.errors');
  const errorTranslators = { errors: translateErrors, refusals: useTranslations('trips.refusals') };
  const {
    accommodation,
    roomAvailability,
    unassignedPilgrims,
    selectedRoom,
    error,
    saving,
    editingRoomName,
    newRoomName,
    searchQuery,
    showDeleteRoomModal,
    guideEntries,
    tripGuides,
  } = state;
  const filteredRoomAvailability = filterRoomsByQuery(roomAvailability, searchQuery);
  return (
    <div className="min-h-screen bg-gray-50" data-ph-mask>
      <OrganizerHeader currentPage="reizen" />
      <PageContainer>
        <div className="mb-8">
          <PageTitle
            title={translate('title')}
            subtitle={`${accommodation?.hotel_name} - ${accommodation?.city}`}
            className="mb-0"
          />
        </div>
        {error && <ErrorBanner message={translateRoomEditError(error, errorTranslators)} />}
        <div className="grid h-full grid-cols-12 gap-6">
          <div className="col-span-7">
            <div className="h-full rounded-lg bg-white p-6 shadow">
              <SectionTitle title={translate('roomList')} className="mb-4" />
              <RoomSearchInput searchQuery={searchQuery} onSearch={handlers.setSearchQuery} />
              <RoomListTable
                filteredRoomAvailability={filteredRoomAvailability}
                selectedRoom={selectedRoom}
                searchQuery={searchQuery}
                tripGuides={tripGuides}
                onRoomSelect={handlers.handleRoomSelect}
              />
            </div>
          </div>
          <div className="col-span-5">
            <div className="grid h-full grid-cols-1 gap-6">
              <div className="room-section rounded-lg bg-white px-6 pt-6 pb-3 shadow">
                <div className="mb-4 flex items-center">
                  <RoomNameEditor
                    editingRoomName={editingRoomName}
                    newRoomName={newRoomName}
                    selectedRoom={selectedRoom}
                    saving={saving}
                    onNewRoomNameChange={handlers.setNewRoomName}
                    onSave={handlers.handleSaveRoomName}
                    onCancel={handlers.handleCancelEditRoomName}
                    onEditStart={handlers.handleEditRoomName}
                  />
                </div>
                {selectedRoom && (
                  <SelectedRoomContent
                    selectedRoom={selectedRoom}
                    editingRoomName={editingRoomName}
                    saving={saving}
                    tripGuides={tripGuides}
                    upgradeStay={state.upgradeStay}
                    onRemovePilgrim={handlers.handleRemovePilgrim}
                    onRemoveGuide={handlers.handleRemoveGuide}
                    onDeleteRoom={handlers.handleDeleteRoom}
                  />
                )}
              </div>
              <UnassignedPilgrimsPanel
                unassignedPilgrims={unassignedPilgrims}
                selectedRoom={selectedRoom}
                saving={saving}
                onAddPilgrim={handlers.handleAddPilgrim}
              />
              <TripGuidesPanel
                entries={guideEntries}
                selectedRoom={selectedRoom}
                saving={saving}
                onAddGuide={handlers.handleAddGuide}
                onMoveGuide={handlers.handleMoveGuide}
              />
            </div>
          </div>
        </div>
      </PageContainer>
      {showDeleteRoomModal && selectedRoom && (
        <DeleteRoomModal
          selectedRoom={selectedRoom}
          saving={saving}
          onConfirm={handlers.confirmDeleteRoom}
          onCancel={() => handlers.setShowDeleteRoomModal(false)}
        />
      )}
    </div>
  );
}

export default function EditRoomAssignmentPage() {
  const translateErrors = useTranslations('trips.rooms.errors');
  const errorTranslators = { errors: translateErrors, refusals: useTranslations('trips.refusals') };
  const { state, handlers } = useEditRoomAssignment();
  if (state.loading) {
    return <LoadingScreen />;
  }
  if (state.error && !state.selectedRoom && state.roomAvailability.length === 0) {
    return (
      <ErrorScreen
        message={translateRoomEditError(state.error, errorTranslators)}
        onBack={handlers.navigateBack}
      />
    );
  }
  return <RoomAssignmentContent state={state} handlers={handlers} />;
}

interface RoomListTableProps {
  filteredRoomAvailability: RoomAvailability[];
  selectedRoom: RoomAvailability | null;
  searchQuery: string;
  tripGuides: GroupGuide[];
  onRoomSelect: (room: RoomAvailability) => void;
}

function RoomListTable({
  filteredRoomAvailability,
  selectedRoom,
  searchQuery,
  tripGuides,
  onRoomSelect,
}: RoomListTableProps) {
  const translate = useTranslations('trips.rooms.edit');
  return (
    <div className="overflow-x-auto">
      <table className="w-full">
        <thead>
          <tr className="border-b border-gray-200">
            <th className="px-4 py-3 text-center font-semibold text-gray-800">
              {translate('columns.room')}
            </th>
            <th className="px-4 py-3 text-center font-semibold text-gray-800">
              {translate('columns.pilgrims')}
            </th>
            <th className="px-4 py-3 text-center font-semibold text-gray-800">
              {translate('columns.occupancy')}
            </th>
            <th className="w-16 px-4 py-3 text-center font-semibold text-gray-800"></th>
          </tr>
        </thead>
        <tbody>
          {filteredRoomAvailability.length === 0 ? (
            <tr>
              <td colSpan={4} className="py-8 text-center text-gray-500">
                {searchQuery.trim() ? translate('noRoomsFound') : translate('noRooms')}
              </td>
            </tr>
          ) : (
            filteredRoomAvailability.map((room) => (
              <tr
                key={room.id}
                onClick={() => onRoomSelect(room)}
                className={`cursor-pointer transition-all duration-200 hover:bg-gray-50 ${
                  selectedRoom?.id === room.id ? 'bg-yellow-50' : 'bg-white'
                }`}
              >
                <td className="px-4 py-3 text-center font-medium text-gray-800">
                  {room.room_number}
                </td>
                <td className="px-4 py-3 text-center text-gray-700">
                  <RoomOccupantNames
                    assignments={room.assignments ?? []}
                    guideAssignments={room.guide_assignments ?? []}
                    tripGuides={tripGuides}
                  />
                </td>
                <td className="px-4 py-3 text-center text-gray-800">
                  <OccupancyDisplay room={room} />
                </td>
                <td className="w-16 px-4 py-3 text-center">
                  <Image
                    src="/icons/Arrow_icon.png"
                    alt={translate('select')}
                    width={28}
                    height={28}
                    className="mx-auto rtl:-scale-x-100"
                  />
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

interface OtherHotelLabelProps {
  upgradeStay: EditRoomAssignmentState['upgradeStay'];
  pilgrimId: string;
  hotelId: string;
}

/** Card #803: a pilgrim in this hotel who booked the other hotel of the stay. */
function OtherHotelLabel({ upgradeStay, pilgrimId, hotelId }: OtherHotelLabelProps) {
  const translate = useTranslations('trips.rooms.stay');
  const stay = upgradeStay?.stays.find((entry) => entry.pilgrimId === pilgrimId);
  if (!stay || stay.bookedAccommodationId === hotelId) {
    return null;
  }
  return (
    <span className="ms-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
      {translate('otherHotelBooked')}
    </span>
  );
}

interface SelectedRoomContentProps {
  selectedRoom: RoomAvailability;
  editingRoomName: boolean;
  saving: boolean;
  tripGuides: GroupGuide[];
  upgradeStay: EditRoomAssignmentState['upgradeStay'];
  onRemovePilgrim: (assignmentId: string, pilgrimId: string) => void;
  onRemoveGuide: (assignmentId: string) => void;
  onDeleteRoom: () => void;
}

function SelectedRoomContent({
  selectedRoom,
  editingRoomName,
  saving,
  tripGuides,
  upgradeStay,
  onRemovePilgrim,
  onRemoveGuide,
  onDeleteRoom,
}: SelectedRoomContentProps) {
  const translate = useTranslations('trips.rooms.edit');
  return (
    <>
      <div className="mb-4 flex items-center justify-between">
        <span className="text-base text-gray-600">
          {translate('occupancyLabel')} <OccupancyDisplay room={selectedRoom} />
        </span>
      </div>

      <div className="space-y-3">
        {selectedRoom.assignments?.map((assignment) => (
          <div
            key={assignment.id}
            className="flex items-center justify-between rounded-lg bg-gray-50 p-3 transition-all duration-200 hover:bg-gray-100"
          >
            <span className="text-gray-800">
              {assignment.pilgrim?.first_name} {assignment.pilgrim?.last_name}
              <OtherHotelLabel
                upgradeStay={upgradeStay}
                pilgrimId={assignment.pilgrim_id}
                hotelId={selectedRoom.accommodation_id}
              />
            </span>
            <button
              onClick={() => onRemovePilgrim(assignment.id, assignment.pilgrim_id)}
              disabled={saving}
              className="rounded p-1 text-red-500 transition-colors hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
              title={translate('removePilgrim')}
            >
              <Image
                src="/icons/Trash_icon.png"
                alt={translate('removeIcon')}
                width={20}
                height={20}
              />
            </button>
          </div>
        ))}

        <RoomGuideRows
          guideAssignments={selectedRoom.guide_assignments ?? []}
          saving={saving}
          tripGuides={tripGuides}
          onRemoveGuide={onRemoveGuide}
        />

        {editingRoomName && (
          <div style={{ marginTop: '170px' }}>
            <button
              onClick={onDeleteRoom}
              disabled={saving}
              className="w-full rounded-lg border-2 border-red-500 bg-white p-3 font-medium text-red-500 transition-colors hover:bg-red-50 disabled:opacity-50"
            >
              {translate('deleteRoom')}
            </button>
          </div>
        )}
      </div>
    </>
  );
}

interface UnassignedPilgrimsPanelProps {
  unassignedPilgrims: Pilgrim[];
  selectedRoom: RoomAvailability | null;
  saving: boolean;
  onAddPilgrim: (pilgrimId: string) => void;
}

function UnassignedPilgrimsPanel({
  unassignedPilgrims,
  selectedRoom,
  saving,
  onAddPilgrim,
}: UnassignedPilgrimsPanelProps) {
  const translate = useTranslations('trips.rooms.edit');
  const translateOccupancy = useTranslations('trips.rooms.occupancy');
  const { personTypes, personTypeLabelByPilgrimId } = useOccupancyPersonTypes();

  return (
    <div className="rounded-lg bg-white p-6 shadow">
      <SectionTitle
        title={translate('unassignedTitle', { count: unassignedPilgrims.length })}
        className="mb-4"
      />

      {unassignedPilgrims.length === 0 ? (
        <p className="py-4 text-center text-gray-500">{translate('allAssigned')}</p>
      ) : (
        <div className="space-y-3">
          {unassignedPilgrims.map((pilgrim) => (
            <div
              key={pilgrim.id}
              className="flex items-center justify-between rounded-lg bg-gray-50 p-3 transition-all duration-200 hover:bg-gray-100"
            >
              <span className="text-gray-800">
                {pilgrim.first_name} {pilgrim.last_name}
              </span>
              <button
                onClick={() => onAddPilgrim(pilgrim.id)}
                disabled={saving || !selectedRoom || isRoomFull(selectedRoom, pilgrim)}
                className="rounded p-1 text-green-500 transition-colors hover:bg-green-50 hover:text-green-700 disabled:cursor-not-allowed disabled:opacity-50"
                title={occupancyButtonTitle({
                  selectedRoom,
                  pilgrim,
                  bedlessPersonTypeName: personTypeSingularName(
                    personTypeLabelByPilgrimId.get(pilgrim.id),
                    personTypes,
                    translateOccupancy,
                  ),
                  translate,
                })}
              >
                <Image
                  src="/icons/Plus_icon.png"
                  alt={translate('addIcon')}
                  width={20}
                  height={20}
                />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
