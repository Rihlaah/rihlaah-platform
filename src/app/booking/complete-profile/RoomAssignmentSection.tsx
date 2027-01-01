'use client';

import { useTranslations } from 'next-intl';

import { isolateLeftToRight } from '@/lib/i18n/bidi';
import { findBookedRoom, roomValue } from '@/lib/services/booking/booked-rooms';
import { roomsForPerson } from '@/lib/services/booking/complete-profile-rooms';
import { useAppLocale } from '@/hooks/useAppLocale';

import { resolvePilgrimDisplayName } from './pilgrim-names';
import { roomChoiceOf, roomChoicesOf } from './room-question';

import type { BookingPilgrim, PilgrimFormData, Settings } from './CompleteProfilePilgrimCard';
import type { RoomQuestion } from './room-question';
import type { BookedRoom } from '@/lib/types/booked-room';

type UpdatePilgrim = (
  pilgrimId: string,
  field: keyof PilgrimFormData,
  value: PilgrimFormData[keyof PilgrimFormData],
) => void;

interface RoomAssignmentSectionProps {
  sortedPilgrims: BookingPilgrim[];
  /** Whose room a person without a bed shares; outside the link in a partial one. */
  mainBooker: BookingPilgrim | undefined;
  formData: Record<string, PilgrimFormData>;
  question: RoomQuestion;
  settings: Settings;
  onUpdate: UpdatePilgrim;
}

export default function RoomAssignmentSection(props: RoomAssignmentSectionProps) {
  const translate = useTranslations('public.completeProfile.rooms');
  return (
    <div className="mb-6 rounded-xl bg-white p-6 shadow-lg">
      <h2 className="mb-6 text-2xl font-semibold text-gray-900">{translate('title')}</h2>
      <div className="space-y-4">
        {props.sortedPilgrims.map((pilgrim, index) => (
          <RoomAssignmentRow key={pilgrim.id} {...props} pilgrim={pilgrim} index={index} />
        ))}
      </div>
    </div>
  );
}

type RoomRowProps = RoomAssignmentSectionProps & { pilgrim: BookingPilgrim; index: number };

const ROW_CLASS = 'flex flex-col gap-2 lg:grid lg:grid-cols-[30%_60%] lg:items-start lg:gap-4';
const NAME_CLASS = 'text-base font-medium text-gray-700 lg:pt-3';

function RoomAssignmentRow(props: RoomRowProps) {
  const translate = useTranslations('public.completeProfile');
  const locale = useAppLocale();
  const { pilgrim, formData, question } = props;
  const fallbackName = translate('form.pilgrimFallback', { number: props.index + 1 });
  const name = isolateLeftToRight(
    resolvePilgrimDisplayName(pilgrim, formData, fallbackName),
    locale,
  );
  if (!question.bedPilgrimIds.includes(pilgrim.id)) {
    return <SharedRoomRow name={name} mainBooker={props.mainBooker} formData={formData} />;
  }
  const selectId = `room-${pilgrim.id}`;
  return (
    <div className={ROW_CLASS}>
      <label className={NAME_CLASS} htmlFor={selectId}>
        {name}:
      </label>
      <RoomSelect {...props} id={selectId} />
    </div>
  );
}

interface SharedRoomRowProps {
  name: string;
  mainBooker: BookingPilgrim | undefined;
  formData: Record<string, PilgrimFormData>;
}

function SharedRoomRow({ name, mainBooker, formData }: SharedRoomRowProps) {
  const translate = useTranslations('public.completeProfile.rooms');
  const fallbackName = useTranslations('pilgrims.detail.dependent')('mainBooker');
  const locale = useAppLocale();
  const mainBookerName = mainBooker
    ? resolvePilgrimDisplayName(mainBooker, formData, fallbackName)
    : fallbackName;
  return (
    <div className={ROW_CLASS}>
      <span className={NAME_CLASS}>{name}:</span>
      <div className="w-full px-4 py-2 text-gray-600">
        {translate('sameRoom', { name: isolateLeftToRight(mainBookerName, locale) })}
      </div>
    </div>
  );
}

function RoomSelect({
  id,
  pilgrim,
  formData,
  question,
  settings,
  onUpdate,
}: RoomRowProps & {
  id: string;
}) {
  const translate = useTranslations('public.completeProfile.rooms');
  const rooms = roomsForPerson(
    question.offer,
    roomChoicesOf(formData, question.bedPilgrimIds),
    pilgrim.id,
  );
  const chosen = findBookedRoom(rooms, roomChoiceOf(formData[pilgrim.id]));
  const choose = (value: string) => {
    const room = rooms.find((candidate) => roomValue(candidate) === value);
    onUpdate(pilgrim.id, 'assignedRoom', room?.room_type ?? '');
    onUpdate(pilgrim.id, 'assignedRoomNumber', room?.room_number ?? null);
  };
  return (
    <select
      id={id}
      value={chosen ? roomValue(chosen) : ''}
      onChange={(event) => choose(event.target.value)}
      className="w-full rounded-lg border px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-amber-500"
      style={{ borderColor: settings.buttonColor }}
      required
    >
      <option value="">{translate('select')}</option>
      {rooms.map((room) => (
        <RoomOption key={roomValue(room)} room={room} />
      ))}
    </select>
  );
}

function RoomOption({ room }: { room: BookedRoom }) {
  const translate = useTranslations('public.completeProfile.rooms');
  const locale = useAppLocale();
  return (
    <option value={roomValue(room)}>
      {translate('option', {
        number: room.display_number,
        type: isolateLeftToRight(room.room_type, locale),
      })}
    </option>
  );
}
