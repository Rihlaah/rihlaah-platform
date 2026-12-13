'use client';

import Image from 'next/image';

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

import { useOccupancyPersonTypes } from '../use-occupancy-person-types';
import {
  isRoomFull,
  resolveOccupancyButtonTitle,
  useEditRoomAssignment,
} from './use-edit-room-assignment';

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

function describeRoomOccupants(selectedRoom: RoomAvailability): string {
  const pilgrimCount = selectedRoom.assignments?.length ?? 0;
  const guideCount = selectedRoom.guide_assignments?.length ?? 0;
  const parts: string[] = [];
  if (pilgrimCount > 0) {
    parts.push(`${pilgrimCount} pelgrim(s)`);
  }
  if (guideCount > 0) {
    parts.push(`${guideCount} gids(en)`);
  }
  return parts.join(' en ');
}

function buildDeleteRoomMessage(selectedRoom: RoomAvailability): string {
  const occupants = describeRoomOccupants(selectedRoom);
  if (occupants) {
    return `Weet je zeker dat je kamer ${selectedRoom.room_number} wilt verwijderen? De ${occupants} in deze kamer worden uit de kamer verwijderd.`;
  }
  return `Weet je zeker dat je kamer ${selectedRoom.room_number} wilt verwijderen?`;
}

function DeleteRoomModal({ selectedRoom, saving, onConfirm, onCancel }: DeleteRoomModalProps) {
  return (
    <ConfirmationModal
      isOpen
      onCancel={onCancel}
      onConfirm={onConfirm}
      title="Kamer verwijderen"
      message={buildDeleteRoomMessage(selectedRoom)}
      confirmButtonText="Verwijderen"
      cancelButtonText="Annuleren"
      isLoading={saving}
    />
  );
}

interface RoomSearchInputProps {
  searchQuery: string;
  onSearch: (query: string) => void;
}

function RoomSearchInput({ searchQuery, onSearch }: RoomSearchInputProps) {
  return (
    <div className="relative mb-4">
      <input
        type="text"
        value={searchQuery}
        onChange={(e) => onSearch(e.target.value)}
        placeholder="Zoeken op kamernummer, kamertype of pelgrimnaam..."
        className="w-full rounded-lg border border-gray-300 py-2 pr-4 pl-10 focus:border-transparent focus:ring-2 focus:ring-yellow-500"
      />
      <svg
        className="absolute top-2.5 left-3 h-5 w-5 text-gray-400"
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
  const { personTypes, personTypeLabelByPilgrimId } = useOccupancyPersonTypes();
  const assignments = room.assignments ?? [];
  const bedlessSuffix = buildBedlessOccupancySuffix(
    bedlessPersonTypeLabels(assignments, personTypeLabelByPilgrimId),
    personTypes,
  );
  return (
    <>
      {countBedsTaken(room)}/{room.places}
      {bedlessSuffix && <span className="ml-1 text-gray-500">{bedlessSuffix}</span>}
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
            Terug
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
  if (editingRoomName) {
    const isSaveDisabled =
      saving || !newRoomName.trim() || newRoomName === selectedRoom?.room_number;
    return (
      <div className="flex items-center space-x-1" style={{ gap: '10px' }}>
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
          placeholder="Kamernaam"
          autoFocus
        />
        <span
          onClick={isSaveDisabled ? undefined : onSave}
          className={`font-medium transition-colors ${
            isSaveDisabled
              ? 'cursor-not-allowed text-gray-400'
              : 'cursor-pointer text-yellow-500 hover:text-yellow-600'
          }`}
          title="Opslaan"
        >
          Opslaan
        </span>
      </div>
    );
  }

  return (
    <div className="flex items-center space-x-2">
      <SectionTitle
        title={selectedRoom ? `Kamer ${selectedRoom.room_number}` : 'Selecteer een kamer'}
        className="mb-0"
      />
      {selectedRoom && (
        <button
          onClick={onEditStart}
          disabled={saving}
          className="text-gray-500 transition-colors hover:text-gray-700 disabled:opacity-50"
          title="Kamernaam bewerken"
        >
          <Image src="/icons/Edit_icon.png" alt="Bewerken" width={25} height={30} />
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
            title="Kamerindeling wijzigen"
            subtitle={`${accommodation?.hotel_name} - ${accommodation?.city}`}
            className="mb-0"
          />
        </div>
        {error && <ErrorBanner message={error} />}
        <div className="grid h-full grid-cols-12 gap-6">
          <div className="col-span-7">
            <div className="h-full rounded-lg bg-white p-6 shadow">
              <SectionTitle title="Kamerlijst" className="mb-4" />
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
  const { state, handlers } = useEditRoomAssignment();
  if (state.loading) {
    return <LoadingScreen />;
  }
  if (state.error && !state.selectedRoom && state.roomAvailability.length === 0) {
    return <ErrorScreen message={state.error} onBack={handlers.navigateBack} />;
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
  return (
    <div className="overflow-x-auto">
      <table className="w-full">
        <thead>
          <tr className="border-b border-gray-200">
            <th className="px-4 py-3 text-center font-semibold text-gray-800">Kamer</th>
            <th className="px-4 py-3 text-center font-semibold text-gray-800">Pelgrims</th>
            <th className="px-4 py-3 text-center font-semibold text-gray-800">Bezetting</th>
            <th className="w-16 px-4 py-3 text-center font-semibold text-gray-800"></th>
          </tr>
        </thead>
        <tbody>
          {filteredRoomAvailability.length === 0 ? (
            <tr>
              <td colSpan={4} className="py-8 text-center text-gray-500">
                {searchQuery.trim()
                  ? 'Geen kamers gevonden die overeenkomen met je zoekopdracht.'
                  : 'Geen kamers beschikbaar.'}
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
                    alt="Selecteren"
                    width={28}
                    height={28}
                    className="mx-auto"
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

interface SelectedRoomContentProps {
  selectedRoom: RoomAvailability;
  editingRoomName: boolean;
  saving: boolean;
  tripGuides: GroupGuide[];
  onRemovePilgrim: (assignmentId: string, pilgrimId: string) => void;
  onRemoveGuide: (assignmentId: string) => void;
  onDeleteRoom: () => void;
}

function SelectedRoomContent({
  selectedRoom,
  editingRoomName,
  saving,
  tripGuides,
  onRemovePilgrim,
  onRemoveGuide,
  onDeleteRoom,
}: SelectedRoomContentProps) {
  return (
    <>
      <div className="mb-4 flex items-center justify-between">
        <span className="text-base text-gray-600">
          Bezetting: <OccupancyDisplay room={selectedRoom} />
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
            </span>
            <button
              onClick={() => onRemovePilgrim(assignment.id, assignment.pilgrim_id)}
              disabled={saving}
              className="rounded p-1 text-red-500 transition-colors hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
              title="Pelgrim uit kamer verwijderen"
            >
              <Image src="/icons/Trash_icon.png" alt="Verwijderen" width={20} height={20} />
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
              Verwijder kamer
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
  const { personTypes, personTypeLabelByPilgrimId } = useOccupancyPersonTypes();

  return (
    <div className="rounded-lg bg-white p-6 shadow">
      <SectionTitle
        title={`Niet geplaatst in kamer (${unassignedPilgrims.length})`}
        className="mb-4"
      />

      {unassignedPilgrims.length === 0 ? (
        <p className="py-4 text-center text-gray-500">Alle pelgrims zijn toegewezen aan kamers</p>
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
                title={resolveOccupancyButtonTitle(
                  selectedRoom,
                  pilgrim,
                  personTypeSingularName(personTypeLabelByPilgrimId.get(pilgrim.id), personTypes),
                )}
              >
                <Image src="/icons/Plus_icon.png" alt="Toevoegen" width={20} height={20} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
