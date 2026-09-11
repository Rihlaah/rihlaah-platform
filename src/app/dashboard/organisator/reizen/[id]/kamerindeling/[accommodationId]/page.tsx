'use client';

import DataField from '@/components/forms/DataField';
import InputField from '@/components/forms/InputField';
import SelectField from '@/components/forms/SelectField';
import OrganizerHeader from '@/components/layout/OrganizerHeader';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import SectionTitle from '@/components/layout/SectionTitle';
import ConfirmationModal from '@/components/modals/ConfirmationModal';
import StandardModal from '@/components/modals/StandardModal';
import EditButton from '@/components/ui/EditButton';

import {
  type AccommodationOption,
  MINIMUM_ROOM_PLACES,
  type RoomManagementHandlers,
  type RoomManagementState,
  type RoomTypeCountWithPlaces,
  type RoomTypeEntry,
  type RoomTypeField,
  type UnassignedPilgrimWithReason,
  useRoomManagement,
} from './use-room-management';

import type { Pilgrim, RoomAvailability } from '@/lib/types';

const ROOM_TYPE_OPTIONS = [
  { value: '1-persoons', label: '1-persoons' },
  { value: '2-persoons', label: '2-persoons' },
  { value: '3-persoons', label: '3-persoons' },
  { value: '4-persoons', label: '4-persoons' },
];

function buildOccupancyDisplay(
  assignments: Array<{ pilgrim?: { room_type_booked?: string | null } }>,
  maxOccupancy: number,
): { bedUsers: number; babies: number; maxOccupancy: number } {
  const bedUsers = assignments.filter(
    (assignment) =>
      assignment.pilgrim?.room_type_booked !== null &&
      assignment.pilgrim?.room_type_booked !== undefined,
  ).length;
  const babies = assignments.filter(
    (assignment) =>
      assignment.pilgrim?.room_type_booked === null ||
      assignment.pilgrim?.room_type_booked === undefined,
  ).length;
  return { bedUsers, babies, maxOccupancy };
}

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

interface RoomAvailabilityEditFormProps {
  roomTypes: RoomTypeEntry[];
  roomTypeOptions: Array<{ value: string; label: string }>;
  isSaving: boolean;
  onAdd: () => void;
  onCancel: () => void;
  onSave: () => void;
  onTypeChange: (index: number, field: RoomTypeField, value: string) => void;
}

function RoomAvailabilityEditForm({
  roomTypes,
  roomTypeOptions,
  isSaving,
  onAdd,
  onCancel,
  onSave,
  onTypeChange,
}: RoomAvailabilityEditFormProps) {
  return (
    <div className="space-y-4">
      <div className="mb-4 grid grid-cols-4 gap-4">
        <div className="font-semibold text-gray-800">Kamertype</div>
        <div className="font-semibold text-gray-800">Aantal kamers</div>
        <div className="font-semibold text-gray-800">Plaatsen</div>
        <div className="font-semibold text-gray-800">Opmerkingen</div>
      </div>

      {roomTypes.map((roomType, index) => (
        <div key={index} className="grid grid-cols-4 gap-4">
          <SelectField
            value={roomType.type}
            onChange={(value) => onTypeChange(index, 'type', value)}
            options={roomTypeOptions}
            placeholder="Selecteer kamertype"
          />
          <InputField
            type="number"
            min={0}
            value={roomType.quantity}
            onChange={(value) => onTypeChange(index, 'quantity', value)}
            placeholder="Voer aantal in"
          />
          <InputField
            type="number"
            min={MINIMUM_ROOM_PLACES}
            required
            value={roomType.places}
            onChange={(value) => onTypeChange(index, 'places', value)}
            placeholder="Plaatsen per kamer"
          />
          <InputField
            type="text"
            value={roomType.remarks}
            onChange={(value) => onTypeChange(index, 'remarks', value)}
            placeholder="Opmerkingen"
          />
        </div>
      ))}

      <div className="flex justify-between">
        <button
          onClick={onAdd}
          className="rounded-lg border border-yellow-400 px-4 py-2 text-yellow-400 transition-colors hover:bg-yellow-50"
        >
          + Kamertype
        </button>
        <div className="flex space-x-3">
          <button
            onClick={onCancel}
            className="rounded-lg border border-gray-300 px-4 py-2 text-gray-600 transition-colors hover:bg-gray-50"
          >
            Annuleren
          </button>
          <button
            onClick={onSave}
            disabled={isSaving}
            className="flex items-center rounded-lg bg-yellow-400 px-4 py-2 text-gray-800 transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-70"
          >
            {isSaving ? (
              <>
                <svg
                  className="mr-2 -ml-1 h-4 w-4 animate-spin text-gray-800"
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
                Bezig...
              </>
            ) : (
              'Opslaan'
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

interface RoomTypeSummaryProps {
  roomTypeCounts: RoomTypeCountWithPlaces[];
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
  if (roomTypeCounts.length === 0) {
    return (
      <div className="py-12 text-center">
        <p className="mb-6 text-lg text-gray-500">Er is nog geen kamerbeschikbaarheid ingevoerd.</p>
        {hasAccommodationsWithRoomData && (
          <div className="flex justify-center space-x-4">
            <button
              onClick={onCopy}
              className="rounded-lg border-2 border-yellow-400 bg-white px-6 py-3 font-medium text-yellow-400 transition-colors hover:bg-yellow-50"
            >
              Overnemen van andere accommodatie
            </button>
            <button
              onClick={onEdit}
              className="rounded-lg bg-yellow-400 px-6 py-3 font-medium text-gray-800 transition-colors hover:bg-yellow-500"
            >
              Handmatig invoeren
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="mx-8 space-y-4">
      <div className="mb-4 grid grid-cols-12 gap-4">
        <div className="col-span-3 text-center font-semibold text-gray-800">Kamertype</div>
        <div className="col-span-3 text-center font-semibold text-gray-800">Aantal kamers</div>
        <div className="col-span-2 text-center font-semibold text-gray-800">Plaatsen</div>
        <div className="col-span-4 text-center font-semibold text-gray-800">Opmerkingen</div>
      </div>
      {roomTypeCounts.map((roomTypeCount) => (
        <div
          key={roomTypeCount.id}
          className="grid grid-cols-12 gap-4 border-b border-gray-100 py-2"
        >
          <div className="col-span-3 text-center text-gray-800">{roomTypeCount.room_type}</div>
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
  return (
    <button
      onClick={onStart}
      disabled={isAssigning}
      className="flex items-center rounded-lg bg-yellow-500 px-6 py-2 font-medium text-white transition-colors hover:bg-yellow-600 disabled:cursor-not-allowed disabled:opacity-70"
    >
      {isAssigning ? (
        <>
          <svg
            className="mr-2 -ml-1 h-4 w-4 animate-spin text-white"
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
          Bezig...
        </>
      ) : (
        'Kamers indelen'
      )}
    </button>
  );
}

interface RoomListProps {
  filteredRoomAvailability: RoomAvailability[];
  searchQuery: string;
}

function RoomList({ filteredRoomAvailability, searchQuery }: RoomListProps) {
  if (filteredRoomAvailability.length === 0) {
    return (
      <div className="col-span-12 py-8 text-center">
        <p className="text-gray-500">
          {searchQuery.trim()
            ? 'Geen kamers gevonden die overeenkomen met je zoekopdracht.'
            : 'Geen kamers beschikbaar.'}
        </p>
      </div>
    );
  }

  return (
    <>
      {filteredRoomAvailability.map((room) => {
        const occupancy = buildOccupancyDisplay(room.assignments || [], room.max_occupancy);
        return (
          <div key={room.id} className="grid grid-cols-12 gap-4 border-b border-gray-100 py-2">
            <div className="col-span-2 text-center text-gray-800">{room.room_number}</div>
            <div className="col-span-3 text-center text-gray-800">{room.room_type}</div>
            <div className="col-span-5 text-center text-gray-800">
              {room.assignments?.map((assignment, idx) => (
                <span key={assignment.id}>
                  {assignment.pilgrim?.first_name} {assignment.pilgrim?.last_name}
                  {idx < (room.assignments?.length || 0) - 1 ? ', ' : ''}
                </span>
              ))}
            </div>
            <div className="col-span-2 text-center text-gray-800">
              {occupancy.bedUsers}/{occupancy.maxOccupancy}
              {occupancy.babies > 0 && (
                <span className="ml-1 text-gray-500">
                  + {occupancy.babies} {occupancy.babies === 1 ? 'baby' : "baby's"}
                </span>
              )}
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
  return (
    <div className="rounded-lg bg-white p-6 shadow">
      <SectionTitle
        title={`Niet geplaatst in kamer (${unassignedPilgrims.length})`}
        className="mb-6"
      />
      {unassignedPilgrims.length > 0 ? (
        <div className="space-y-2">
          {unassignedPilgrims.map((pilgrim, index) => {
            const pilgrimWithReason = unassignedPilgrimsWithReasons.find(
              (up) => up.pilgrim.id === pilgrim.id,
            );
            const reason = pilgrimWithReason?.reason || 'Niet toegewezen';
            return (
              <div
                key={index}
                className="flex items-center space-x-3 rounded-lg border border-gray-200 p-3"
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
        <p className="py-4 text-center text-gray-500">Alle pelgrims zijn toegewezen aan kamers</p>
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
  return (
    <div>
      <p className="mb-6 text-center text-gray-600">
        Selecteer de accommodatie waarvan je de kamerbeschikbaarheid en kamerindeling wilt
        overnemen:
      </p>

      {availableAccommodations.length === 0 ? (
        <p className="py-8 text-center text-gray-500">
          Geen andere accommodaties met kamerdata gevonden.
        </p>
      ) : (
        <div className="mb-8 space-y-4">
          {availableAccommodations.map((acc) => (
            <label
              key={acc.id}
              className="flex cursor-pointer items-center space-x-4 rounded-lg border border-gray-200 p-4 transition-colors hover:bg-gray-50"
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
                <div className="text-gray-600">{acc.hotel_name}</div>
                <div className="text-sm text-gray-500">
                  {acc.roomTypeCounts} kamertype(n) beschikbaar
                </div>
              </div>
            </label>
          ))}
        </div>
      )}

      <div className="flex justify-center space-x-4">
        <button
          onClick={onCancel}
          disabled={copying}
          className="min-w-[140px] rounded-lg border-2 border-yellow-500 bg-white px-8 py-3 font-medium text-yellow-500 transition-colors hover:bg-yellow-50 disabled:opacity-50"
        >
          Annuleren
        </button>
        <button
          onClick={onConfirm}
          disabled={copying || !selectedSourceAccommodation}
          className="min-w-[140px] rounded-lg bg-yellow-500 px-8 py-3 font-medium text-white transition-colors hover:bg-yellow-600 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Doorgaan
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
  roomTypeCounts: RoomTypeCountWithPlaces[];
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
  return (
    <div className="mb-6 rounded-lg bg-white p-6 shadow">
      <div className="mb-6 flex items-center gap-3">
        <SectionTitle title="Kamerbeschikbaarheid" className="mb-0" />
        {tripStatus !== 'archived' && <EditButton onClick={handlers.handleEditAvailability} />}
      </div>
      {editingAvailability ? (
        <RoomAvailabilityEditForm
          roomTypes={roomTypes}
          roomTypeOptions={ROOM_TYPE_OPTIONS}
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
  return (
    <div className="mb-6 rounded-lg bg-white p-6 shadow">
      <div className="mb-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <SectionTitle title="Kamerindeling" className="mb-0" />
          {roomAvailability.length > 0 && tripStatus !== 'archived' && (
            <EditButton onClick={handlers.handleNavigateToEdit} />
          )}
        </div>
        <div className="flex items-center space-x-4">
          {showRoomAssignmentButton && tripStatus !== 'archived' && (
            <AssignRoomsButton
              isAssigning={isAssigningRooms}
              onStart={handlers.handleStartRoomAssignment}
            />
          )}
          {roomAvailability.length > 0 && (
            <div className="flex items-center space-x-2">
              <InputField
                type="text"
                value={searchQuery}
                onChange={handlers.setSearchQuery}
                placeholder="Zoeken"
                className="pr-4 pl-10"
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
          )}
        </div>
      </div>

      {roomAvailability.length === 0 ? (
        <div className="py-12 text-center">
          <p className="text-lg text-gray-500">
            Er is nog geen kamerindeling uitgevoerd. Vul de kamerbeschikbaarheid in en laat
            vervolgens de kamerindeling starten.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="mb-4 grid grid-cols-12 gap-4">
            <div className="col-span-2 text-center font-semibold text-gray-800">Kamernummer</div>
            <div className="col-span-3 text-center font-semibold text-gray-800">Kamertype</div>
            <div className="col-span-5 text-center font-semibold text-gray-800">Pelgrims</div>
            <div className="col-span-2 text-center font-semibold text-gray-800">Bezetting</div>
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
        title="Kamers verwijderen?"
        message={`De volgende kamers worden verwijderd: ${pendingRoomChanges?.affectedRooms?.map((room) => `Kamer ${room.room_number} (${room.room_type})`).join(', ') || 'Onbekend'}. ${pendingRoomChanges?.totalAffectedPilgrims || 0} pelgrims worden uit hun kamer gehaald.`}
        confirmButtonText="Verwijderen"
        cancelButtonText="Annuleren"
        isLoading={isConfirmingRemoval}
      />
      <ConfirmationModal
        isOpen={showConfirmationModal}
        onCancel={handlers.handleCancelRoomAssignment}
        onConfirm={handlers.handleStartRoomAssignment}
        title="Kamerindeling starten?"
        message="De pelgrims zijn reeds toegevoegd en de kamerbeschikbaarheid is ingevoerd. Wil je nu de automatische kamerverdeling starten op basis van deze gegevens?"
        confirmButtonText="Start"
        cancelButtonText="Later"
        isLoading={isAssigningRooms}
      />
      <StandardModal
        isOpen={showCopyModal}
        title="Kamerdata overnemen"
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
        title="Kamerdata overnemen?"
        message="Weet je zeker dat je de kamerbeschikbaarheid en kamerindeling wilt overnemen? Bestaande kamerdata voor deze accommodatie wordt overschreven."
        confirmButtonText="Overnemen"
        cancelButtonText="Annuleren"
        isLoading={copying}
      />
    </>
  );
}

interface AccommodationHeaderProps {
  accommodation: RoomManagementState['accommodation'];
}

function formatNlDate(dateString: string): string {
  return new Date(dateString).toLocaleDateString('nl-NL');
}

function AccommodationHeader({ accommodation }: AccommodationHeaderProps) {
  return (
    <div className="mb-8">
      <PageTitle title={accommodation?.hotel_name ?? 'Kamerindeling'} className="mb-4" />
      <div className="grid max-w-md grid-cols-2 gap-4">
        <DataField
          label="Check-in"
          value={
            accommodation?.check_in_date
              ? formatNlDate(accommodation.check_in_date)
              : 'Niet ingevuld'
          }
        />
        <DataField
          label="Check-out"
          value={
            accommodation?.check_out_date
              ? formatNlDate(accommodation.check_out_date)
              : 'Niet ingevuld'
          }
        />
      </div>
    </div>
  );
}

function PageBody({ state, handlers, filteredRoomAvailability }: PageBodyProps) {
  const { accommodation, roomTypeCounts, roomAvailability, unassignedPilgrims, trip } = state;

  return (
    <div className="min-h-screen bg-gray-50">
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
