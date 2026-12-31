'use client';

import { useTranslations } from 'next-intl';

import { isTripArchived } from '@/lib/helpers/trip-archive';
import { isolateLeftToRight } from '@/lib/i18n/bidi';
import { byDisplayNumber } from '@/lib/services/booking/booked-rooms';
import {
  personsInRoom,
  personsWithoutChoice,
  roomChoicePersons,
} from '@/lib/services/booking/room-choices-view';
import SectionTitle from '@/components/layout/SectionTitle';
import { useAppLocale } from '@/hooks/useAppLocale';
import { useBookingRoomChoices } from '@/hooks/useBookingRoomChoices';

import RoomChoiceRow, { useRoomTitle } from './RoomChoiceRow';

import type { BookingRoomChoices } from '@/hooks/useBookingRoomChoices';
import type { RoomChoicePerson, RoomChoicePilgrim } from '@/lib/services/booking/room-choices-view';
import type { BookedRoom } from '@/lib/types/booked-room';
import type { PersonTypeConfigInput } from '@/lib/types/person-type';

export interface RoomChoicesBooking {
  id: string;
  booking_status: string;
  trip: { status?: string | null; end_date?: string | null } | null;
  /** Absent on a backend that predates card #865: the block is then left out. */
  room_inventory?: BookedRoom[] | null;
  person_types?: PersonTypeConfigInput[] | null;
  pilgrims: RoomChoicePilgrim[];
}

/** Card #865: who shares which booked room, and changing it. */
export default function RoomChoicesCard({ booking }: { booking: RoomChoicesBooking }) {
  if (!booking.room_inventory?.length) {
    return null;
  }
  return <RoomChoicesContent booking={booking} rooms={byDisplayNumber(booking.room_inventory)} />;
}

interface ContentProps {
  booking: RoomChoicesBooking;
  rooms: BookedRoom[];
}

function RoomChoicesContent({ booking, rooms }: ContentProps) {
  const translate = useTranslations('bookings.detail.rooms');
  const persons = roomChoicePersons(booking.pilgrims, booking.person_types, rooms);
  const choices = useBookingRoomChoices(booking.id, persons);
  const readOnly = booking.booking_status === 'cancelled' || isTripArchived(booking.trip);
  return (
    <section className="mb-6 rounded-xl bg-white p-6 shadow-sm">
      <SectionTitle title={translate('title')} />
      <p className="mb-4 text-sm text-gray-600">{translate('movesNobody')}</p>
      <RoomGroups rooms={rooms} persons={persons} choices={choices} readOnly={readOnly} />
      {!readOnly && <SaveBar choices={choices} />}
    </section>
  );
}

interface RoomGroupsProps {
  rooms: BookedRoom[];
  persons: RoomChoicePerson[];
  choices: BookingRoomChoices;
  readOnly: boolean;
}

// Grouped by what is saved, so a row does not jump away while it is being changed.
function RoomGroups({ rooms, persons, choices, readOnly }: RoomGroupsProps) {
  const translate = useTranslations('bookings.detail.rooms');
  const roomTitle = useRoomTitle();
  const nameOf = usePersonName(persons);
  const board = { rooms, persons, draft: choices.draft };
  const rowsOf = (group: RoomChoicePerson[]) =>
    group.map((person) => (
      <RoomChoiceRow
        key={person.id}
        person={person}
        name={nameOf(person)}
        board={board}
        readOnly={readOnly}
        disabled={choices.isSaving}
        onChoose={choices.choose}
      />
    ));
  const unchosen = personsWithoutChoice(persons);
  return (
    <>
      {rooms.map((room) => {
        const inRoom = personsInRoom(persons, room);
        return (
          <RoomGroup
            key={room.display_number}
            title={roomTitle(room)}
            detail={translate('places', { used: inRoom.length, places: room.places })}
          >
            {rowsOf(inRoom)}
          </RoomGroup>
        );
      })}
      {unchosen.length > 0 && (
        <RoomGroup title={translate('unchosen')}>{rowsOf(unchosen)}</RoomGroup>
      )}
      <WithoutBed persons={persons} nameOf={nameOf} />
    </>
  );
}

function usePersonName(persons: RoomChoicePerson[]) {
  const translate = useTranslations('bookings.detail.rooms');
  return (person: RoomChoicePerson) =>
    person.name || translate('unnamed', { number: persons.indexOf(person) + 1 });
}

interface RoomGroupProps {
  title: string;
  detail?: string;
  children: React.ReactNode;
}

function RoomGroup({ title, detail, children }: RoomGroupProps) {
  return (
    <div className="mb-4 border-t border-gray-100 pt-3">
      <h3 className="font-medium text-gray-900">{title}</h3>
      {detail && <p className="text-sm text-gray-500">{detail}</p>}
      <ul className="mt-1">{children}</ul>
    </div>
  );
}

interface WithoutBedProps {
  persons: RoomChoicePerson[];
  nameOf: (person: RoomChoicePerson) => string;
}

function WithoutBed({ persons, nameOf }: WithoutBedProps) {
  const translate = useTranslations('bookings.detail.rooms');
  const locale = useAppLocale();
  const mainBooker = persons.find((person) => person.isMain);
  const mainName = mainBooker ? nameOf(mainBooker) : translate('mainBooker');
  return (
    <ul className="border-t border-gray-100 pt-3">
      {persons
        .filter((person) => !person.hasBed)
        .map((person) => (
          <li key={person.id} className="py-1 text-gray-700" data-ph-mask>
            <bdi>{nameOf(person)}</bdi>:{' '}
            {translate('sameRoom', { name: isolateLeftToRight(mainName, locale) })}
          </li>
        ))}
    </ul>
  );
}

function SaveBar({ choices }: { choices: BookingRoomChoices }) {
  const translate = useTranslations('bookings.detail.rooms');
  const { result, hasFailed, isSaving } = choices;
  const error = hasFailed ? translate('errors.INTERNAL') : result && !result.ok && result.error;
  return (
    <div className="mt-4 flex flex-wrap items-center gap-4">
      <button
        type="button"
        onClick={choices.save}
        disabled={!choices.hasChanges || isSaving}
        className="rounded-lg bg-yellow-400 px-4 py-2 font-medium text-black transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {translate(isSaving ? 'saving' : 'save')}
      </button>
      <p role="status" className="text-sm text-green-700">
        {result?.ok ? translate('saved') : ''}
      </p>
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
