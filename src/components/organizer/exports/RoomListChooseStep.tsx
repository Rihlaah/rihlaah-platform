import { useTranslations } from 'next-intl';

import { type ExportAccommodation } from '@/lib/exports/export-rows';
import { formatDateRangeText } from '@/lib/i18n/format';
import { DEFAULT_ORGANIZATION_TIME_ZONE, formatDateNumeric } from '@/lib/utils/date-time';
import { hotelNightStart } from '@/lib/utils/hotel-night';
import { useAppLocale } from '@/hooks/useAppLocale';
import { useExportText } from '@/hooks/useExportText';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type { Translate } from '@/lib/i18n/translate';

interface RoomListChooseStepProps {
  accommodations: ExportAccommodation[];
  selectedIds: string[];
  onToggle: (accommodationId: string) => void;
  onContinue: () => void;
}

const PRIMARY_BUTTON_CLASS =
  'min-w-[140px] rounded-lg bg-yellow-400 px-8 py-3 font-medium text-gray-900 transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50';

function stayDateRange(
  accommodation: ExportAccommodation,
  locale: EnabledLocale,
  translateCommon: Translate,
): string {
  const dateOf = (isoDate: string) =>
    formatDateNumeric(isoDate, DEFAULT_ORGANIZATION_TIME_ZONE, locale);
  const range = {
    start: dateOf(hotelNightStart(accommodation)),
    end: dateOf(accommodation.check_out_date),
  };
  return formatDateRangeText(range, locale, translateCommon);
}

function AccommodationOption({
  accommodation,
  selected,
  onToggle,
}: {
  accommodation: ExportAccommodation;
  selected: boolean;
  onToggle: () => void;
}) {
  const { translate } = useExportText();
  const translateCommon = useTranslations('common');
  const locale = useAppLocale();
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
          {stayDateRange(accommodation, locale, translateCommon)}
        </span>
        {disabled && (
          <span className="block text-gray-500">{translate('reasons.noRoomListYet')}</span>
        )}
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
  const { translate } = useExportText();
  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-700">{translate('roomList.chooseAccommodations')}</p>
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
          {translate('common.check')}
        </button>
      </div>
    </div>
  );
}
