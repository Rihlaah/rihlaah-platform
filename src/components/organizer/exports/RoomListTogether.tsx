'use client';

import { useTranslations } from 'next-intl';

import { letterGroups, type ListedRoom, unlinkedRooms } from '@/lib/exports/room-list-linking';
import { isTripArchived } from '@/lib/helpers/trip-archive';
import { useTrip } from '@/hooks/queries/useTrips';
import { type RecheckAfter, useRoomListUnlink } from '@/hooks/useRoomListUnlink';

import type { RoomListCheck } from '@/lib/exports/room-list-export';

interface RoomListTogetherProps {
  tripId: string;
  check: RoomListCheck;
  disabled: boolean;
  recheck: RecheckAfter;
}

/** Card #867: the rooms that share a letter and the unlinked rooms of one hotel. */
export default function RoomListTogether(props: RoomListTogetherProps) {
  const hasCards = props.check.sections.some((section) => (section.cards?.length ?? 0) > 0);
  return hasCards ? <Together {...props} /> : null;
}

interface RoomRowProps {
  room: ListedRoom;
  unlinked: boolean;
  disabled: boolean;
  onChange?: (room: ListedRoom, unlinked: boolean) => void;
}

function Together({ tripId, check, disabled, recheck }: RoomListTogetherProps) {
  const translate = useTranslations('bookings.exports.roomList.together');
  const { data: trip } = useTrip(tripId);
  const linking = useRoomListUnlink(recheck);
  // Unknown until loaded: no buttons rather than buttons on an archived trip.
  const readOnly = !trip || isTripArchived(trip);
  const onChange = readOnly
    ? undefined
    : (room: ListedRoom, unlinked: boolean) => linking.change(room.targets, unlinked);
  const rowProps = { disabled: disabled || linking.status === 'saving', onChange };
  return (
    <>
      <Lists check={check} {...rowProps} />
      <p role="status" className="text-sm text-gray-600">
        {linking.status === 'saving' && translate('saving')}
        {linking.status === 'saved' && translate('saved')}
      </p>
      {linking.error && (
        <p role="alert" className="text-sm text-red-700">
          {linking.error}
        </p>
      )}
    </>
  );
}

type ListsProps = Pick<RoomRowProps, 'disabled' | 'onChange'> & { check: RoomListCheck };

function Lists({ check, ...rowProps }: ListsProps) {
  const translate = useTranslations('bookings.exports.roomList.together');
  const letters = letterGroups(check.sections);
  const unlinked = unlinkedRooms(check.sections);
  if (letters.length === 0 && unlinked.length === 0) {
    return null;
  }
  return (
    <div className="space-y-2 border-t border-gray-100 pt-3">
      <h4 className="text-sm font-semibold text-gray-900">{translate('title')}</h4>
      {letters.map((group) => (
        <RoomGroup
          key={group.letter}
          title={translate('letter', { letter: group.letter })}
          rooms={group.rooms}
          unlinked={false}
          {...rowProps}
        />
      ))}
      {unlinked.length > 0 && (
        <RoomGroup title={translate('unlinkedTitle')} rooms={unlinked} unlinked {...rowProps} />
      )}
    </div>
  );
}

type RoomGroupProps = Omit<RoomRowProps, 'room'> & { title: string; rooms: ListedRoom[] };

function RoomGroup({ title, rooms, ...rowProps }: RoomGroupProps) {
  return (
    <div>
      <h5 className="text-sm font-medium text-gray-700">{title}</h5>
      <ul>
        {rooms.map((room) => (
          <RoomRow key={room.roomId} room={room} {...rowProps} />
        ))}
      </ul>
    </div>
  );
}

function RoomRow({ room, unlinked, disabled, onChange }: RoomRowProps) {
  const translate = useTranslations('bookings.exports.roomList.together');
  const names = room.names.join(', ');
  return (
    <li className="flex items-start justify-between gap-2 py-1 text-sm text-gray-800">
      <p>
        {room.section}: <bdi data-ph-mask>{names}</bdi>
      </p>
      {onChange && room.targets.length > 0 && (
        <button
          type="button"
          onClick={() => onChange(room, !unlinked)}
          disabled={disabled}
          aria-label={translate(unlinked ? 'linkAgainNamed' : 'unlinkNamed', { names })}
          className="shrink-0 rounded-lg border border-gray-300 px-2 py-1 font-medium text-gray-900 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {translate(unlinked ? 'linkAgain' : 'unlink')}
        </button>
      )}
    </li>
  );
}
