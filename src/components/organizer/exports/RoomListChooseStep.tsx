import { type ExportAccommodation, NO_ROOM_LIST_YET_LABEL } from '@/lib/exports/export-rows';
import { formatDateNumeric } from '@/lib/utils/date-time';

interface RoomListChooseStepProps {
  accommodations: ExportAccommodation[];
  selectedIds: string[];
  onToggle: (accommodationId: string) => void;
  onContinue: () => void;
}

const PRIMARY_BUTTON_CLASS =
  'min-w-[140px] rounded-lg bg-yellow-400 px-8 py-3 font-medium text-gray-900 transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50';

function AccommodationOption({
  accommodation,
  selected,
  onToggle,
}: {
  accommodation: ExportAccommodation;
  selected: boolean;
  onToggle: () => void;
}) {
  const disabled = !accommodation.hasRoomAssignment;
  return (
    <label
      className={`flex items-start gap-3 rounded-lg border p-3 ${
        disabled ? 'cursor-not-allowed border-gray-200 opacity-60' : 'cursor-pointer'
      } ${selected ? 'border-yellow-500 bg-yellow-50' : 'border-gray-200'}`}
    >
      <input
        type="checkbox"
        checked={selected}
        disabled={disabled}
        onChange={onToggle}
        className="mt-1 accent-yellow-500"
      />
      <span className="text-sm text-gray-800">
        <span className="block font-semibold">
          {accommodation.hotel_name} - {accommodation.city}
        </span>
        <span className="block text-gray-600">
          {formatDateNumeric(accommodation.check_in_date)} t/m{' '}
          {formatDateNumeric(accommodation.check_out_date)}
        </span>
        {disabled && <span className="block text-gray-500">{NO_ROOM_LIST_YET_LABEL}</span>}
      </span>
    </label>
  );
}

/** Step 1: pick the accommodations to export; at least one is required. */
export default function RoomListChooseStep({
  accommodations,
  selectedIds,
  onToggle,
  onContinue,
}: RoomListChooseStepProps) {
  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-700">
        Kies de accommodaties waarvoor je de kamerindeling wilt maken.
      </p>
      <div className="space-y-2">
        {accommodations.map((accommodation) => (
          <AccommodationOption
            key={accommodation.id}
            accommodation={accommodation}
            selected={selectedIds.includes(accommodation.id)}
            onToggle={() => onToggle(accommodation.id)}
          />
        ))}
      </div>
      <div className="flex justify-center">
        <button
          type="button"
          onClick={onContinue}
          disabled={selectedIds.length === 0}
          className={PRIMARY_BUTTON_CLASS}
        >
          Controleren
        </button>
      </div>
    </div>
  );
}
