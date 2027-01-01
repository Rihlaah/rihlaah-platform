'use client';

import { Fragment, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';

import { isolateLeftToRight } from '@/lib/i18n/bidi';
import { roomChoicePersons } from '@/lib/services/booking/room-choices-view';
import {
  roomsWithLinkState,
  unchosenWithLinkState,
  unlinkedPersonIds,
} from '@/lib/services/booking/room-links-view';
import { usePersonName, useRoomTitle } from '@/components/organizer/room-choices/RoomChoiceRow';
import { useAppLocale } from '@/hooks/useAppLocale';

import type { RoomLinksBooking } from './RoomLinksCard';
import type { BookingRoomLinks } from '@/hooks/useBookingRoomLinks';
import type { RoomChoicePerson } from '@/lib/services/booking/room-choices-view';
import type { BookedRoom } from '@/lib/types/booked-room';

interface BookingRoomsListProps {
  booking: RoomLinksBooking;
  rooms: BookedRoom[];
  changes: BookingRoomLinks;
  readOnly: boolean;
}

/** The booked rooms and, separately, the persons who have no room chosen yet. */
export default function BookingRoomsList(props: BookingRoomsListProps) {
  const translate = useTranslations('bookings.detail.roomLinks');
  const { booking, rooms } = props;
  const persons = roomChoicePersons(booking.pilgrims, booking.person_types, rooms);
  const unlinkedIds = unlinkedPersonIds(booking.pilgrims);
  return (
    <div className="mb-6">
      <h3 className="font-medium text-gray-900">{translate('roomsTitle')}</h3>
      <Rooms {...props} persons={persons} unlinkedIds={unlinkedIds} />
      <Unchosen {...props} persons={persons} unlinkedIds={unlinkedIds} />
    </div>
  );
}

interface RowGroupProps extends BookingRoomsListProps {
  persons: RoomChoicePerson[];
  unlinkedIds: ReadonlySet<string>;
}

function Rooms({ rooms, persons, unlinkedIds, changes, readOnly }: RowGroupProps) {
  const translate = useTranslations('bookings.detail.roomLinks');
  const roomTitle = useRoomTitle();
  return (
    <ul className="mt-1">
      {roomsWithLinkState(rooms, persons, unlinkedIds).map((state) => (
        <LinkRow
          key={state.room.display_number}
          label={roomTitle(state.room)}
          personIds={state.personIds}
          unlinked={state.unlinked}
          changes={changes}
          readOnly={readOnly}
        >
          {state.persons.length > 0 ? (
            <Names persons={state.persons} all={persons} />
          ) : (
            <p className="text-sm text-gray-500">{translate('emptyRoom')}</p>
          )}
        </LinkRow>
      ))}
    </ul>
  );
}

function Unchosen({ persons, unlinkedIds, changes, readOnly }: RowGroupProps) {
  const translate = useTranslations('bookings.detail.roomLinks');
  const nameOf = usePersonName(persons);
  const states = unchosenWithLinkState(persons, unlinkedIds);
  if (states.length === 0) {
    return null;
  }
  return (
    <>
      <h4 className="mt-3 text-sm font-medium text-gray-700">{translate('unchosen')}</h4>
      <ul className="mt-1">
        {states.map(({ person, unlinked }) => (
          <LinkRow
            key={person.id}
            label={nameOf(person)}
            personIds={[person.id]}
            unlinked={unlinked}
            changes={changes}
            readOnly={readOnly}
            isPersonal
          />
        ))}
      </ul>
    </>
  );
}

function Names({ persons, all }: { persons: RoomChoicePerson[]; all: RoomChoicePerson[] }) {
  const nameOf = usePersonName(all);
  return (
    <p className="text-gray-700" data-ph-mask>
      {persons.map((person, index) => (
        <Fragment key={person.id}>
          {index > 0 && ', '}
          <bdi>{nameOf(person)}</bdi>
        </Fragment>
      ))}
    </p>
  );
}

interface LinkRowProps {
  label: string;
  personIds: string[];
  unlinked: boolean;
  changes: BookingRoomLinks;
  readOnly: boolean;
  /** The label is a person's name and must be masked in replays. */
  isPersonal?: boolean;
  children?: ReactNode;
}

function LinkRow(props: LinkRowProps) {
  const translate = useTranslations('bookings.detail.roomLinks');
  const { label, unlinked, isPersonal, children } = props;
  return (
    <li className="flex flex-col gap-2 border-t border-gray-100 py-2 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="font-medium text-gray-900" data-ph-mask={isPersonal || undefined}>
          {label}
        </p>
        {children}
        {unlinked && <p className="text-sm text-amber-700">{translate('unlinkedBadge')}</p>}
      </div>
      <LinkButton {...props} />
    </li>
  );
}

function LinkButton({ label, personIds, unlinked, changes, readOnly }: LinkRowProps) {
  const translate = useTranslations('bookings.detail.roomLinks');
  const locale = useAppLocale();
  if (readOnly || personIds.length === 0) {
    return null;
  }
  const name = isolateLeftToRight(label, locale);
  return (
    <button
      type="button"
      onClick={() => changes.setUnlinked(personIds, !unlinked)}
      disabled={changes.isSaving}
      aria-label={translate(unlinked ? 'linkRoomAgainNamed' : 'unlinkRoomNamed', { name })}
      className="shrink-0 self-start rounded-lg border border-gray-300 px-3 py-1 text-sm font-medium text-gray-900 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
    >
      {translate(unlinked ? 'linkRoomAgain' : 'unlinkRoom')}
    </button>
  );
}
