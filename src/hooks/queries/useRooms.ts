'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import {
  roomAssignmentService,
  roomAvailabilityService,
  roomCopyService,
  roomTypeCountsService,
  unassignedPilgrimReasonsService,
} from '@/lib/database';
import { queryKeys, staleTimes } from '@/lib/query-keys';

type QueryClientInstance = ReturnType<typeof useQueryClient>;

interface RoomWriteContext {
  accommodationId: string;
  tripId: string;
}

// rooms.byAccommodation is an umbrella key (room_type_counts + room_availability
// + room_assignments + unassigned reasons "change together, invalidate
// together"). Each read gets a leaf discriminator under that umbrella so the
// four projections don't clobber each other; invalidating
// rooms.byAccommodation (or rooms.root) still matches every leaf.
const roomTypeCountsKey = (accommodationId: string) =>
  [...queryKeys.rooms.byAccommodation(accommodationId), 'type-counts'] as const;
const roomAvailabilityKey = (accommodationId: string) =>
  [...queryKeys.rooms.byAccommodation(accommodationId), 'availability'] as const;
const roomAssignmentsKey = (accommodationId: string) =>
  [...queryKeys.rooms.byAccommodation(accommodationId), 'assignments'] as const;
const unassignedReasonsKey = (accommodationId: string) =>
  [...queryKeys.rooms.byAccommodation(accommodationId), 'unassigned-reasons'] as const;

// ============================================================
// Invalidation helper (per src/hooks/queries/README.md map)
// ============================================================

function invalidateRoomWrite(queryClient: QueryClientInstance, context: RoomWriteContext): void {
  queryClient.invalidateQueries({
    queryKey: queryKeys.rooms.byAccommodation(context.accommodationId),
  });
  queryClient.invalidateQueries({ queryKey: queryKeys.trips.occupancy(context.tripId) });
}

// ============================================================
// Query hooks
// ============================================================

/** Room type counts for an accommodation (roomTypeCountsService). */
export function useRoomTypeCounts(accommodationId: string) {
  return useQuery({
    queryKey: roomTypeCountsKey(accommodationId),
    queryFn: () => roomTypeCountsService.getByAccommodationId(accommodationId),
    staleTime: staleTimes.standard,
    enabled: !!accommodationId,
  });
}

/** Room availability for an accommodation (roomAvailabilityService). */
export function useRoomAvailability(accommodationId: string) {
  return useQuery({
    queryKey: roomAvailabilityKey(accommodationId),
    queryFn: () => roomAvailabilityService.getByAccommodationId(accommodationId),
    staleTime: staleTimes.standard,
    enabled: !!accommodationId,
  });
}

/** Room assignments for an accommodation (roomAssignmentService). */
export function useRoomAssignments(accommodationId: string) {
  return useQuery({
    queryKey: roomAssignmentsKey(accommodationId),
    queryFn: () => roomAssignmentService.getByAccommodationId(accommodationId),
    staleTime: staleTimes.standard,
    enabled: !!accommodationId,
  });
}

/** Persistent unassigned-pilgrim reasons for an accommodation. */
export function useUnassignedReasons(accommodationId: string) {
  return useQuery({
    queryKey: unassignedReasonsKey(accommodationId),
    queryFn: () => unassignedPilgrimReasonsService.getByAccommodationId(accommodationId),
    staleTime: staleTimes.standard,
    enabled: !!accommodationId,
  });
}

// ============================================================
// Mutation hooks
// ============================================================

/** Assign a pilgrim to a room (roomAssignmentService.assignPilgrim). */
export function useAssignPilgrimToRoom(context: RoomWriteContext) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (args: Parameters<typeof roomAssignmentService.assignPilgrim>) =>
      roomAssignmentService.assignPilgrim(...args),
    onSuccess: () => invalidateRoomWrite(queryClient, context),
  });
}

/** Remove a pilgrim from a room with a reason (removePilgrimWithReason). */
export function useRemovePilgrimFromRoom(context: RoomWriteContext) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (args: Parameters<typeof roomAssignmentService.removePilgrimWithReason>) =>
      roomAssignmentService.removePilgrimWithReason(...args),
    onSuccess: () => invalidateRoomWrite(queryClient, context),
  });
}

/** Rename / edit a room (roomAvailabilityService.update). */
export function useUpdateRoom(context: RoomWriteContext) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (args: Parameters<typeof roomAvailabilityService.update>) =>
      roomAvailabilityService.update(...args),
    onSuccess: () => invalidateRoomWrite(queryClient, context),
  });
}

/** Delete a room (roomAvailabilityService.delete). */
export function useDeleteRoom(context: RoomWriteContext) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (roomId: string) => roomAvailabilityService.delete(roomId),
    onSuccess: () => invalidateRoomWrite(queryClient, context),
  });
}

/** Save room-type counts (roomTypeCountsService.upsert). */
export function useUpsertRoomTypeCounts(context: RoomWriteContext) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (args: Parameters<typeof roomTypeCountsService.upsert>) =>
      roomTypeCountsService.upsert(...args),
    onSuccess: () => invalidateRoomWrite(queryClient, context),
  });
}

/** Confirm pending room-count changes that remove occupied rooms. */
export function useConfirmRoomChanges(context: RoomWriteContext) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (args: Parameters<typeof roomTypeCountsService.confirmRoomChanges>) =>
      roomTypeCountsService.confirmRoomChanges(...args),
    onSuccess: () => invalidateRoomWrite(queryClient, context),
  });
}

/** Copy an accommodation's full room config (roomCopyService.copyAllRoomData). */
export function useCopyRoomData(context: RoomWriteContext) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (args: Parameters<typeof roomCopyService.copyAllRoomData>) =>
      roomCopyService.copyAllRoomData(...args),
    onSuccess: () => invalidateRoomWrite(queryClient, context),
  });
}

/** Run automatic room assignment (delegates to runAutomaticRoomAssignment). */
export function useAutomaticRoomAssignment(context: RoomWriteContext) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (args: Parameters<typeof roomAssignmentService.performAutomaticAssignment>) =>
      roomAssignmentService.performAutomaticAssignment(...args),
    onSuccess: () => invalidateRoomWrite(queryClient, context),
  });
}
