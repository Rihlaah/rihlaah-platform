import {
  roomAssignmentService,
  roomAvailabilityService,
  roomGuideAssignmentService,
  roomOrganizerAssignmentService,
  roomTypeCountsService,
} from '@/lib/database';
import { keepsEmptyRoomType } from '@/lib/helpers/empty-room-types';

import type { RoomAvailability, RoomTypeCount, User } from '@/lib/types';
import type { RoomCountMode } from '@/lib/utils/room-count-mode';

type TripRoomCountMode = RoomCountMode | null | undefined;

/** Card #793: the writes on one room or person of the room allocation screen. */

/** Where a guide is dropped, and the room of the stay they were dragged from. */
export interface GuideMove {
  guideId: string;
  hotelId: string;
  roomId: string;
  from: GuideSeat | null;
}

/** The hotel and the placement (room_guide_assignments) of a guide with a room. */
export interface GuideSeat {
  hotelId: string;
  roomId: string;
  assignmentId: string;
}

export function editorName(user: User | null): string {
  return user?.first_name && user?.last_name ? `${user.first_name} ${user.last_name}` : 'organizer';
}

export async function takePilgrimOut(assignmentId: string, editor: string): Promise<void> {
  const reason = `Handmatig uit kamer verwijderd door ${editor}`;
  await roomAssignmentService.removePilgrimWithReason(assignmentId, reason);
}

export async function takeGuideOut(assignmentId: string): Promise<void> {
  await roomGuideAssignmentService.removeGuide(assignmentId);
}

/** Where an "Organisator (app)" is put, and the room of the stay they leave (card #869). */
export interface OrganizerMove {
  userId: string;
  hotelId: string;
  roomId: string;
  from: GuideSeat | null;
}

export async function takeOrganizerOut(assignmentId: string): Promise<void> {
  await roomOrganizerAssignmentService.removeOrganizer(assignmentId);
}

/** As `moveGuide`: the room in the other hotel of the stay is freed here. */
export async function moveOrganizer({ userId, hotelId, roomId, from }: OrganizerMove) {
  await roomOrganizerAssignmentService.assignOrganizer({
    room_availability_id: roomId,
    user_id: userId,
    move: true,
  });
  if (from && from.hotelId !== hotelId) {
    await roomOrganizerAssignmentService.removeOrganizer(from.assignmentId);
  }
}

/** The database frees only a room of the same hotel, so the one in the other hotel goes here. */
export async function moveGuide({ guideId, hotelId, roomId, from }: GuideMove): Promise<void> {
  await roomGuideAssignmentService.assignGuide({
    room_availability_id: roomId,
    guide_id: guideId,
    move: true,
  });
  if (from && from.hotelId !== hotelId) {
    await roomGuideAssignmentService.removeGuide(from.assignmentId);
  }
}

export async function renameRoom(roomId: string, name: string): Promise<void> {
  await roomAvailabilityService.update(roomId, { room_number: name });
}

export function countRoomTypes(
  rooms: Pick<RoomAvailability, 'room_type'>[],
  existingCounts: Pick<RoomTypeCount, 'room_type' | 'remarks' | 'count'>[],
  roomCountMode: TripRoomCountMode,
): Array<{ room_type: string; count: number; remarks: string }> {
  const remarks = new Map(existingCounts.map((entry) => [entry.room_type, entry.remarks ?? '']));
  const tallies = new Map<string, number>(
    existingCounts
      .filter((entry) => keepsEmptyRoomType(roomCountMode, entry))
      .map((entry) => [entry.room_type, 0]),
  );
  rooms.forEach(({ room_type: type }) => tallies.set(type, (tallies.get(type) ?? 0) + 1));
  return [...tallies].map(([type, count]) => ({
    room_type: type,
    count,
    remarks: remarks.get(type) ?? '',
  }));
}

// `places` is deliberately not part of these items: see roomTypeCountsService.syncCountsFromRooms
// for why leaving it out keeps the capacity the organiser set.
async function syncRoomTypeCounts(
  hotelId: string,
  roomCountMode: TripRoomCountMode,
): Promise<void> {
  const [rooms, counts] = await Promise.all([
    roomAvailabilityService.getByAccommodationId(hotelId),
    roomTypeCountsService.getByAccommodationId(hotelId),
  ]);
  const tallied = countRoomTypes(rooms, counts, roomCountMode);
  await roomTypeCountsService.syncCountsFromRooms(hotelId, tallied);
}

interface RoomDeletion {
  hotelId: string;
  room: RoomAvailability;
  editor: string;
  roomCountMode: TripRoomCountMode;
}

export async function deleteRoom({
  hotelId,
  room,
  editor,
  roomCountMode,
}: RoomDeletion): Promise<void> {
  for (const assignment of room.assignments ?? []) {
    await roomAssignmentService.removePilgrimWithReason(
      assignment.id,
      `Kamer verwijderd door ${editor}`,
    );
  }
  await roomAvailabilityService.delete(room.id);
  await syncRoomTypeCounts(hotelId, roomCountMode);
}
