import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { useDroppable } from '@dnd-kit/core';
import { X } from 'lucide-react';

import { guideAssignmentName } from '@/lib/helpers/room-guides';
import { organizerAssignmentName } from '@/lib/helpers/room-organizers';
import {
  bedlessPersonTypeLabels,
  countBedsTaken,
  personTypeSingularName,
} from '@/lib/utils/room-occupancy-label';
import GuideBadge from '@/components/organizer/room-guides/GuideBadge';
import StaffBadge from '@/components/organizer/room-guides/StaffBadge';

import { useOccupancyPersonTypes } from '../use-occupancy-person-types';
import BookingLinkBadge from './booking-links';
import DeleteRoomDialog from './delete-room-dialog';
import DragPerson from './drag-person';
import RoomHeading from './room-heading';

import type { RoomEdits } from './use-room-edits';
import type {
  RoomAssignment,
  RoomAvailability,
  RoomGuideAssignment,
  RoomOrganizerAssignment,
} from '@/lib/types';

const OCCUPANT = 'items-center rounded-md bg-gray-100 py-1.5 ps-3 pe-1.5 text-gray-800';

function TakeOutButton({ name, onClick }: { name: string; onClick: () => void }) {
  const translate = useTranslations('trips.rooms.edit.guides');
  const label = translate('removeLabel', { name });
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      className="rounded-md p-1 text-gray-600 hover:bg-gray-200 hover:text-gray-900"
    >
      <X aria-hidden className="h-4 w-4" />
    </button>
  );
}

interface StayRoomCardProps {
  hotelId: string;
  room: RoomAvailability;
  disabled: boolean;
  isBookedElsewhere: (pilgrimId: string) => boolean;
  edits: RoomEdits;
}

function usePersonTypeName(assignment: RoomAssignment): string | null {
  const translate = useTranslations('trips.rooms.occupancy');
  const { personTypes, personTypeLabelByPilgrimId } = useOccupancyPersonTypes();
  const [label] = bedlessPersonTypeLabels([assignment], personTypeLabelByPilgrimId);
  return label === undefined ? null : personTypeSingularName(label, personTypes, translate);
}

function PilgrimRow({ assignment, card }: { assignment: RoomAssignment; card: StayRoomCardProps }) {
  const translate = useTranslations('trips.rooms.stay');
  const { hotelId, disabled, edits } = card;
  const { id: assignmentId, pilgrim_id: pilgrimId } = assignment;
  const typeName = usePersonTypeName(assignment);
  const name =
    `${assignment.pilgrim?.first_name ?? ''} ${assignment.pilgrim?.last_name ?? ''}`.trim();
  return (
    <DragPerson
      person={{ kind: 'pilgrim', pilgrimId }}
      hotelId={hotelId}
      disabled={disabled}
      className={OCCUPANT}
      action={
        !disabled && (
          <TakeOutButton
            name={name}
            onClick={() => void edits.removePilgrim({ hotelId, assignmentId, pilgrimId })}
          />
        )
      }
    >
      <bdi data-ph-mask>{name}</bdi>
      {assignment.pilgrim?.is_staff && <StaffBadge />}
      {typeName && <span> · {typeName.toLowerCase()}</span>}
      {card.isBookedElsewhere(pilgrimId) && (
        <span className="ms-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
          {translate('otherHotelBooked')}
        </span>
      )}
      <BookingLinkBadge pilgrimId={pilgrimId} />
    </DragPerson>
  );
}

function GuideRow({ guide, card }: { guide: RoomGuideAssignment; card: StayRoomCardProps }) {
  const translate = useTranslations('trips.rooms.edit.guides');
  const { hotelId, room, disabled, edits } = card;
  const name = guideAssignmentName(guide, [], translate('unknownName'));
  const from = { hotelId, roomId: room.id, assignmentId: guide.id };
  return (
    <DragPerson
      person={{ kind: 'guide', guideId: guide.guide_id, from }}
      hotelId={hotelId}
      disabled={disabled}
      className={OCCUPANT}
      action={
        !disabled && (
          <TakeOutButton name={name} onClick={() => void edits.removeGuide(hotelId, guide.id)} />
        )
      }
    >
      <bdi data-ph-mask>{name}</bdi>
      <GuideBadge />
    </DragPerson>
  );
}

function OrganizerRow({
  entry,
  card,
}: {
  entry: RoomOrganizerAssignment;
  card: StayRoomCardProps;
}) {
  const translate = useTranslations('trips.rooms.edit.staff');
  const { hotelId, room, disabled, edits } = card;
  const name = organizerAssignmentName(entry, translate('unknownName'));
  const from = { hotelId, roomId: room.id, assignmentId: entry.id };
  return (
    <DragPerson
      person={{ kind: 'organizer', userId: entry.user_id, from }}
      hotelId={hotelId}
      disabled={disabled}
      className={OCCUPANT}
      action={
        !disabled && (
          <TakeOutButton
            name={name}
            onClick={() => void edits.removeOrganizer(hotelId, entry.id)}
          />
        )
      }
    >
      <bdi data-ph-mask>{name}</bdi>
      <StaffBadge />
    </DragPerson>
  );
}

function FreeBeds({ room }: { room: RoomAvailability }) {
  const translate = useTranslations('trips.rooms.stay');
  const count = room.places - countBedsTaken(room);
  return count > 0 ? (
    <p className="rounded-md border border-dashed border-gray-300 px-3 py-1.5 text-sm text-gray-500">
      {translate('freeBeds', { count })}
    </p>
  ) : null;
}

export default function StayRoomCard(props: StayRoomCardProps) {
  const { hotelId, room, disabled, edits } = props;
  const [deleting, setDeleting] = useState(false);
  const { setNodeRef, isOver } = useDroppable({
    id: `room:${hotelId}:${room.id}`,
    data: { hotelId, roomId: room.id },
    disabled,
  });
  const confirmDelete = () => {
    setDeleting(false);
    void edits.deleteRoom(hotelId, room);
  };
  return (
    <div
      ref={setNodeRef}
      role="group"
      aria-label={room.room_number}
      className={`space-y-2 rounded-lg border p-3 ${
        isOver ? 'border-dashed border-yellow-500 bg-yellow-50' : 'border-gray-200'
      }`}
    >
      <RoomHeading
        room={room}
        disabled={disabled}
        onRename={(name) => void edits.renameRoom(hotelId, room.id, name)}
        onDelete={() => setDeleting(true)}
      />
      {(room.assignments ?? []).map((assignment) => (
        <PilgrimRow key={assignment.id} assignment={assignment} card={props} />
      ))}
      {(room.guide_assignments ?? []).map((guide) => (
        <GuideRow key={guide.id} guide={guide} card={props} />
      ))}
      {(room.organizer_assignments ?? []).map((entry) => (
        <OrganizerRow key={entry.id} entry={entry} card={props} />
      ))}
      <FreeBeds room={room} />
      {deleting && (
        <DeleteRoomDialog
          room={room}
          onConfirm={confirmDelete}
          onCancel={() => setDeleting(false)}
        />
      )}
    </div>
  );
}
