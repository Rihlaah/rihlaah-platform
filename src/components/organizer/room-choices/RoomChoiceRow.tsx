'use client';

import { useTranslations } from 'next-intl';

import { isolateLeftToRight } from '@/lib/i18n/bidi';
import { chosenNumber, roomOptionsFor } from '@/lib/services/booking/room-choices-view';
import { useAppLocale } from '@/hooks/useAppLocale';

import type { RoomBoard, RoomChoicePerson } from '@/lib/services/booking/room-choices-view';
import type { BookedRoom } from '@/lib/types/booked-room';

export interface RoomChoiceRowProps {
  person: RoomChoicePerson;
  name: string;
  board: RoomBoard;
  readOnly: boolean;
  disabled: boolean;
  onChoose: (personId: string, roomNumber: number | null) => void;
}

/** "Kamer 1 (2-persoons)". */
export function useRoomTitle() {
  const translate = useTranslations('bookings.detail.rooms');
  const locale = useAppLocale();
  return (room: BookedRoom) =>
    translate('room', {
      number: room.display_number,
      type: isolateLeftToRight(room.room_type, locale),
    });
}

/** The name of a person, or "Pelgrim {number}" while none is filled in. */
export function usePersonName(persons: RoomChoicePerson[]) {
  const translate = useTranslations('bookings.detail.rooms');
  return (person: RoomChoicePerson) =>
    person.name || translate('unnamed', { number: persons.indexOf(person) + 1 });
}

/** One person with a bed: the name, and the select that moves them. */
export default function RoomChoiceRow(props: RoomChoiceRowProps) {
  const translate = useTranslations('bookings.detail.rooms');
  const { person, name, readOnly } = props;
  if (readOnly) {
    return (
      <li className="py-1 text-gray-700" data-ph-mask>
        <bdi>{name}</bdi>
      </li>
    );
  }
  const selectId = `room-choice-${person.id}`;
  return (
    <li className="flex flex-col gap-1 py-1 sm:flex-row sm:items-center sm:gap-4">
      <label htmlFor={selectId} className="text-gray-700 sm:w-1/3" data-ph-mask>
        <bdi>{name}</bdi>
      </label>
      {person.roomType ? (
        <RoomSelect {...props} id={selectId} />
      ) : (
        <span className="text-sm text-gray-500">{translate('noRoomType')}</span>
      )}
    </li>
  );
}

function RoomSelect({
  id,
  person,
  board,
  disabled,
  onChoose,
}: RoomChoiceRowProps & { id: string }) {
  const translate = useTranslations('bookings.detail.rooms');
  const roomTitle = useRoomTitle();
  return (
    <select
      id={id}
      value={chosenNumber(person, board.draft) ?? ''}
      disabled={disabled}
      onChange={(event) =>
        onChoose(person.id, event.target.value ? Number(event.target.value) : null)
      }
      className="h-9 w-full rounded border border-gray-300 bg-white px-2 py-1 text-gray-900 disabled:bg-gray-100 sm:w-64"
    >
      <option value="">{translate('noChoice')}</option>
      {roomOptionsFor(board, person).map((room) => (
        <option key={room.room_number} value={room.room_number}>
          {roomTitle(room)}
        </option>
      ))}
    </select>
  );
}
