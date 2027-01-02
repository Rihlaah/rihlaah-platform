'use client';

import { useTranslations } from 'next-intl';

import { bookingsDecideRooms } from '@/lib/utils/room-count-mode';
import InputField from '@/components/forms/InputField';
import SelectField from '@/components/forms/SelectField';
import SectionTitle from '@/components/layout/SectionTitle';
import EditButton from '@/components/ui/EditButton';

import {
  MINIMUM_ROOM_PLACES,
  type RoomManagementHandlers,
  type RoomTypeEntry,
  type RoomTypeField,
} from './use-room-management';

import type { RoomTypeCount } from '@/lib/types';
import type { RoomCountMode } from '@/lib/utils/room-count-mode';

/** Stored room types ("2-persoons") with the number of beds they stand for. */
const ROOM_TYPE_CAPACITIES = [1, 2, 3, 4];

interface RoomAvailabilityEditFormProps {
  roomTypes: RoomTypeEntry[];
  isSaving: boolean;
  onAdd: () => void;
  onCancel: () => void;
  onSave: () => void;
  onTypeChange: (index: number, field: RoomTypeField, value: string) => void;
}

interface RoomTypeFieldsProps {
  roomType: RoomTypeEntry;
  options: Array<{ value: string; label: string }>;
  onChange: (field: RoomTypeField, value: string) => void;
}

function RoomTypeFields({ roomType, options, onChange }: RoomTypeFieldsProps) {
  const translate = useTranslations('trips.rooms.availability');
  return (
    <div className="grid grid-cols-4 gap-4">
      <SelectField
        value={roomType.type}
        onChange={(value) => onChange('type', value)}
        options={options}
        placeholder={translate('selectRoomType')}
      />
      <InputField
        type="number"
        min={0}
        value={roomType.quantity}
        onChange={(value) => onChange('quantity', value)}
        placeholder={translate('enterQuantity')}
      />
      <InputField
        type="number"
        min={MINIMUM_ROOM_PLACES}
        required
        value={roomType.places}
        onChange={(value) => onChange('places', value)}
        placeholder={translate('capacityPerRoom')}
      />
      <InputField
        type="text"
        value={roomType.remarks}
        onChange={(value) => onChange('remarks', value)}
        placeholder={translate('remarks')}
      />
    </div>
  );
}

function SaveSpinner() {
  return (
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
  );
}

type EditFormActionsProps = Pick<
  RoomAvailabilityEditFormProps,
  'isSaving' | 'onAdd' | 'onCancel' | 'onSave'
>;

function EditFormActions({ isSaving, onAdd, onCancel, onSave }: EditFormActionsProps) {
  const translate = useTranslations('trips.rooms.availability');
  const translateCommon = useTranslations('common');
  return (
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
              <SaveSpinner />
              {translateCommon('status.busy')}
            </>
          ) : (
            translateCommon('actions.save')
          )}
        </button>
      </div>
    </div>
  );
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
        <RoomTypeFields
          key={index}
          roomType={roomType}
          options={roomTypeOptions}
          onChange={(field, value) => onTypeChange(index, field, value)}
        />
      ))}

      <EditFormActions isSaving={isSaving} onAdd={onAdd} onCancel={onCancel} onSave={onSave} />
    </div>
  );
}

interface RoomTypeSummaryProps {
  roomTypeCounts: RoomTypeCount[];
  hasAccommodationsWithRoomData: boolean;
  roomCountMode: RoomCountMode | null | undefined;
  onCopy: () => void;
  onEdit: () => void;
}

type NoRoomTypesProps = Omit<RoomTypeSummaryProps, 'roomTypeCounts'>;

function NoRoomTypes({
  hasAccommodationsWithRoomData,
  roomCountMode,
  onCopy,
  onEdit,
}: NoRoomTypesProps) {
  const translate = useTranslations('trips.rooms.availability');
  return (
    <div className="py-12 text-center">
      <p className="mb-6 text-lg text-gray-500">
        {translate(bookingsDecideRooms(roomCountMode) ? 'emptyFromBookings' : 'empty')}
      </p>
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

function RoomTypeHeadings() {
  const translate = useTranslations('trips.rooms.availability');
  return (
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
  );
}

function RoomTypeSummary({
  roomTypeCounts,
  hasAccommodationsWithRoomData,
  roomCountMode,
  onCopy,
  onEdit,
}: RoomTypeSummaryProps) {
  if (roomTypeCounts.length === 0) {
    return (
      <NoRoomTypes
        hasAccommodationsWithRoomData={hasAccommodationsWithRoomData}
        roomCountMode={roomCountMode}
        onCopy={onCopy}
        onEdit={onEdit}
      />
    );
  }

  return (
    <div className="space-y-2">
      <RoomTypeHeadings />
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

interface RoomAvailabilitySectionProps {
  editingAvailability: boolean;
  roomTypes: RoomTypeEntry[];
  isSavingAvailability: boolean;
  roomTypeCounts: RoomTypeCount[];
  hasAccommodationsWithRoomData: boolean;
  tripStatus: string | undefined;
  roomCountMode: RoomCountMode | null | undefined;
  handlers: RoomManagementHandlers;
}

export default function RoomAvailabilitySection({
  editingAvailability,
  roomTypes,
  isSavingAvailability,
  roomTypeCounts,
  hasAccommodationsWithRoomData,
  tripStatus,
  roomCountMode,
  handlers,
}: RoomAvailabilitySectionProps) {
  const translate = useTranslations('trips.rooms.availability');
  return (
    <div className="min-w-0 rounded-lg bg-gray-50 p-4">
      <div className="mb-4 flex items-center gap-3">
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
          roomCountMode={roomCountMode}
          onCopy={handlers.handleShowCopyModal}
          onEdit={handlers.handleEditAvailability}
        />
      )}
    </div>
  );
}
