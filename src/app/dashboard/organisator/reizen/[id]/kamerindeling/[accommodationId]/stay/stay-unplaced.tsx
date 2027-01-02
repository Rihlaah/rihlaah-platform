import { useTranslations } from 'next-intl';

import { useDroppable } from '@dnd-kit/core';

import { formatGuideName } from '@/lib/helpers/group-guides';
import { missingRoomType, type StayHotel } from '@/lib/services/room-assignment/stay-board';
import GuideBadge from '@/components/organizer/room-guides/GuideBadge';
import StaffBadge from '@/components/organizer/room-guides/StaffBadge';

import BookingLinkBadge from './booking-links';
import DragPerson, { type DraggedPerson } from './drag-person';

import type { UnassignedPilgrimWithReason } from '../use-room-management';
import type { GroupGuide, Pilgrim } from '@/lib/types';
import type { ReactNode } from 'react';

interface StayUnplacedProps {
  hotel: StayHotel;
  pilgrims: Pilgrim[];
  guides: GroupGuide[];
  reasons: UnassignedPilgrimWithReason[];
  roomTypes: string[];
  disabled: boolean;
  /** Two people next to each other: a city with one hotel has the whole page. */
  wide: boolean;
}

function useReasonText({ hotel, reasons, roomTypes }: StayUnplacedProps) {
  const translate = useTranslations('trips.rooms.stay');
  const translateUnassigned = useTranslations('trips.rooms.unassigned');
  return (pilgrim: Pilgrim): string | null => {
    const missing = missingRoomType(pilgrim.room_type_booked, roomTypes);
    if (missing) {
      const values = { roomType: missing, hotel: hotel.name, name: pilgrim.first_name };
      return translate('missingRoomType', values);
    }
    const stored = reasons.find((entry) => entry.pilgrim.id === pilgrim.id);
    if (!stored) {
      return null;
    }
    return stored.reasonCode === 'not_assigned'
      ? translateUnassigned('fallbackReason')
      : stored.reason;
  };
}

interface UnplacedRowProps {
  person: DraggedPerson;
  hotelId: string;
  disabled: boolean;
  children: ReactNode;
}

function UnplacedRow({ person, hotelId, disabled, children }: UnplacedRowProps) {
  const translate = useTranslations('trips.rooms.stay');
  return (
    <DragPerson
      person={person}
      hotelId={hotelId}
      disabled={disabled}
      className="items-start rounded-lg bg-gray-100 p-3 text-gray-800"
    >
      <span className="flex justify-between gap-2">
        <span>{children}</span>
        {!disabled && (
          <span className="shrink-0 text-sm text-gray-600">{translate('dragHint')}</span>
        )}
      </span>
    </DragPerson>
  );
}

function UnplacedPeople(props: StayUnplacedProps) {
  const { hotel, pilgrims, guides, disabled } = props;
  const reasonOf = useReasonText(props);
  const row = { hotelId: hotel.id, disabled };
  return (
    <>
      {pilgrims.map((pilgrim) => {
        const reason = reasonOf(pilgrim);
        return (
          <UnplacedRow
            key={pilgrim.id}
            person={{ kind: 'pilgrim', pilgrimId: pilgrim.id }}
            {...row}
          >
            <bdi data-ph-mask>
              {pilgrim.first_name} {pilgrim.last_name}
            </bdi>
            {pilgrim.is_staff && <StaffBadge />}
            <BookingLinkBadge pilgrimId={pilgrim.id} />
            {reason && <span className="mt-1 block text-sm text-red-600">{reason}</span>}
          </UnplacedRow>
        );
      })}
      {guides.map((guide) => (
        <UnplacedRow
          key={guide.id}
          person={{ kind: 'guide', guideId: guide.id, from: null }}
          {...row}
        >
          <bdi data-ph-mask>{formatGuideName(guide)}</bdi>
          <GuideBadge />
        </UnplacedRow>
      ))}
    </>
  );
}

/** "Niet geplaatst" of one hotel of the stay; dropping somebody here takes them out of the room. */
export default function StayUnplaced(props: StayUnplacedProps) {
  const { hotel, pilgrims, guides, disabled, wide } = props;
  const translate = useTranslations('trips.rooms.stay');
  const { setNodeRef, isOver } = useDroppable({
    id: `unplaced:${hotel.id}`,
    data: { hotelId: hotel.id, roomId: null },
    disabled,
  });
  const count = pilgrims.length + guides.length;
  return (
    <div
      ref={setNodeRef}
      className={`space-y-3 border-t pt-4 ${isOver ? 'border-yellow-500 bg-yellow-50' : 'border-gray-200'}`}
    >
      <h3 className="font-semibold text-gray-800">{translate('unplaced', { count })}</h3>
      <div className={`grid gap-2 ${wide ? 'lg:grid-cols-2' : ''}`}>
        <UnplacedPeople {...props} />
        {count === 0 && !disabled && (
          <p className="rounded-md border border-dashed border-gray-300 px-3 py-2 text-sm text-gray-500">
            {translate('allPlaced')}
          </p>
        )}
      </div>
    </div>
  );
}
