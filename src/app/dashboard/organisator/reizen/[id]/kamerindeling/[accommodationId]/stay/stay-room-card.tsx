import { useTranslations } from 'next-intl';

import { useDraggable, useDroppable } from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';

import { guideAssignmentName } from '@/lib/helpers/room-guides';
import {
  bedlessPersonTypeLabels,
  buildBedlessOccupancySuffix,
  countBedsTaken,
  personTypeSingularName,
} from '@/lib/utils/room-occupancy-label';
import GuideBadge from '@/components/organizer/room-guides/GuideBadge';
import { useAppLocale } from '@/hooks/useAppLocale';

import { useOccupancyPersonTypes } from '../use-occupancy-person-types';

import type { RoomAssignment, RoomAvailability } from '@/lib/types';
import type { ReactNode } from 'react';

interface DraggablePilgrimProps {
  pilgrimId: string;
  hotelId: string;
  disabled: boolean;
  className: string;
  children: ReactNode;
}

export function DraggablePilgrim(props: DraggablePilgrimProps) {
  const { pilgrimId, hotelId, disabled, className, children } = props;
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: `pilgrim:${hotelId}:${pilgrimId}`,
    data: { pilgrimId },
    disabled,
  });
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      style={{ transform: CSS.Translate.toString(transform) }}
      className={`${className} ${disabled ? '' : 'cursor-grab'} ${isDragging ? 'relative z-10 shadow-lg' : ''}`}
    >
      {children}
    </div>
  );
}

interface OccupantChipProps {
  assignment: RoomAssignment;
  hotelId: string;
  disabled: boolean;
  bookedElsewhere: boolean;
}

function OccupantChip({ assignment, hotelId, disabled, bookedElsewhere }: OccupantChipProps) {
  const translate = useTranslations('trips.rooms.stay');
  const translateOccupancy = useTranslations('trips.rooms.occupancy');
  const { personTypes, personTypeLabelByPilgrimId } = useOccupancyPersonTypes();
  const [bedlessLabel] = bedlessPersonTypeLabels([assignment], personTypeLabelByPilgrimId);
  const typeName =
    bedlessLabel === undefined
      ? null
      : personTypeSingularName(bedlessLabel, personTypes, translateOccupancy);
  return (
    <DraggablePilgrim
      pilgrimId={assignment.pilgrim_id}
      hotelId={hotelId}
      disabled={disabled}
      className="rounded-md bg-gray-100 px-3 py-1.5 text-gray-800"
    >
      <bdi>
        {assignment.pilgrim?.first_name} {assignment.pilgrim?.last_name}
      </bdi>
      {typeName && <span> · {typeName.toLowerCase()}</span>}
      {bookedElsewhere && (
        <span className="ms-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
          {translate('otherHotelBooked')}
        </span>
      )}
    </DraggablePilgrim>
  );
}

function RoomHeading({ room }: { room: RoomAvailability }) {
  const translate = useTranslations('trips.rooms.stay');
  const translateOccupancy = useTranslations('trips.rooms.occupancy');
  const locale = useAppLocale();
  const { personTypes, personTypeLabelByPilgrimId } = useOccupancyPersonTypes();
  const suffix = buildBedlessOccupancySuffix(
    bedlessPersonTypeLabels(room.assignments ?? [], personTypeLabelByPilgrimId),
    personTypes,
    { translate: translateOccupancy, locale },
  );
  return (
    <div className="flex items-center justify-between gap-2">
      <strong>{translate('room', { number: room.room_number })}</strong>
      <span className="text-sm text-gray-500">
        <bdi>{room.room_type}</bdi> ·{' '}
        <bdi dir="ltr">{`${countBedsTaken(room)}/${room.places}`}</bdi>
        {suffix && ` ${suffix}`}
      </span>
    </div>
  );
}

interface StayRoomCardProps {
  hotelId: string;
  room: RoomAvailability;
  disabled: boolean;
  isBookedElsewhere: (pilgrimId: string) => boolean;
}

export default function StayRoomCard(props: StayRoomCardProps) {
  const { hotelId, room, disabled, isBookedElsewhere } = props;
  const translate = useTranslations('trips.rooms.edit.guides');
  const { setNodeRef, isOver } = useDroppable({
    id: `room:${hotelId}:${room.id}`,
    data: { hotelId, roomId: room.id },
    disabled,
  });
  return (
    <div
      ref={setNodeRef}
      role="group"
      aria-label={room.room_number}
      className={`space-y-2 rounded-lg border p-3 ${
        isOver ? 'border-dashed border-yellow-500 bg-yellow-50' : 'border-gray-200'
      }`}
    >
      <RoomHeading room={room} />
      {(room.assignments ?? []).map((assignment) => (
        <OccupantChip
          key={assignment.id}
          assignment={assignment}
          hotelId={hotelId}
          disabled={disabled}
          bookedElsewhere={isBookedElsewhere(assignment.pilgrim_id)}
        />
      ))}
      {(room.guide_assignments ?? []).map((guide) => (
        <div key={guide.id} className="rounded-md bg-gray-100 px-3 py-1.5 text-gray-800">
          {guideAssignmentName(guide, [], translate('unknownName'))}
          <GuideBadge />
        </div>
      ))}
    </div>
  );
}
