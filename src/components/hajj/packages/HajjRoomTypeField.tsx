import { useTranslations } from 'next-intl';

import { HAJJ_ROOM_TYPES } from '@/lib/validations/hajj-package.schema';

import type { HajjRoomType } from '@/lib/services/hajj-packages/hajj-package-types';

// Card #765: the room types a customer can choose, as checkboxes.

interface RoomTypeFieldProps {
  chosen: HajjRoomType[];
  errors?: string[];
  onChange: (chosen: HajjRoomType[]) => void;
}

export default function HajjRoomTypeField({ chosen, errors, onChange }: RoomTypeFieldProps) {
  const fields = useTranslations('hajjSeasons.packages.fields');
  const roomType = useTranslations('hajjSeasons.packages.roomTypes');
  const toggle = (type: HajjRoomType) =>
    onChange(chosen.includes(type) ? chosen.filter((other) => other !== type) : [...chosen, type]);
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="text-sm font-medium text-gray-700">{fields('roomTypes')}</legend>
      <div className="flex flex-wrap gap-4 py-2">
        {HAJJ_ROOM_TYPES.map((type) => (
          <label key={type} className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={chosen.includes(type)}
              onChange={() => toggle(type)}
              className="h-4 w-4 accent-yellow-500"
            />
            {roomType(type)}
          </label>
        ))}
      </div>
      {errors?.map((message) => (
        <p key={message} className="text-sm text-red-700">
          {message}
        </p>
      ))}
    </fieldset>
  );
}
