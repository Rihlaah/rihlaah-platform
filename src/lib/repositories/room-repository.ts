import { supabase } from '@/lib/supabase/client';

import type { RoomAssignment, RoomAvailability, RoomTypeCount } from '@/lib/types';

// ============================================
// Constants
// ============================================

const ROOM_NUMBER_PADDING = 3;
const ROOM_NUMBER_RADIX = 10;
const ARCHIVED_TRIP_STATUS = 'archived';

// ============================================
// Types
// ============================================

interface RoomTypeCountInput {
  room_type: string;
  count: number;
  remarks?: string;
}

interface RoomChange {
  room_type: string;
  count: number;
  remarks?: string;
}

interface RoomChangeSet {
  additions: RoomChange[];
  removals: RoomAvailability[];
  updates: RoomChange[];
}

interface RoomUpsertResult {
  needsConfirmation: true;
  changes: RoomChangeSet;
  roomTypeCounts: RoomTypeCountInput[];
  affectedRooms: RoomAvailability[];
  totalAffectedPilgrims: number;
}

interface NewRoomRecord {
  accommodation_id: string;
  room_number: string;
  room_type: string;
  max_occupancy: number;
  is_available: boolean;
}

interface BulkUpsertCountRecord {
  room_type: string;
  count: number;
  remarks: string;
}

interface AccommodationWithRoomData {
  id: string;
  trip_id: string;
  city: string;
  hotel_name: string;
  check_in_date: string;
  check_out_date: string;
  hasRoomData: boolean;
  roomTypeCounts: number;
}

// ============================================
// Private helpers — archived trip guards
// ============================================

async function fetchTripIdForAccommodation(accommodationId: string): Promise<string> {
  const { data, error } = await supabase
    .from('trip_accommodations')
    .select('trip_id')
    .eq('id', accommodationId)
    .single();

  if (error || !data) {
    throw new Error('Accommodation not found');
  }

  return data.trip_id;
}

async function isTripArchived(tripId: string): Promise<boolean> {
  const { data, error } = await supabase.from('trips').select('status').eq('id', tripId).single();

  if (error || !data) {
    console.error('Error checking trip status:', error);
    return false;
  }

  return data.status === ARCHIVED_TRIP_STATUS;
}

async function checkTripArchivedViaAccommodation(accommodationId: string): Promise<void> {
  const tripId = await fetchTripIdForAccommodation(accommodationId);
  const archived = await isTripArchived(tripId);

  if (archived) {
    throw new Error('Cannot modify room assignments: trip is archived');
  }
}

async function fetchAccommodationIdForRoom(roomAvailabilityId: string): Promise<string> {
  const { data, error } = await supabase
    .from('room_availability')
    .select('accommodation_id')
    .eq('id', roomAvailabilityId)
    .single();

  if (error || !data) {
    throw new Error('Room not found');
  }

  return data.accommodation_id;
}

async function checkTripArchivedViaRoomAvailability(roomAvailabilityId: string): Promise<void> {
  const accommodationId = await fetchAccommodationIdForRoom(roomAvailabilityId);
  await checkTripArchivedViaAccommodation(accommodationId);
}

// ============================================
// Private helpers — room type counts
// ============================================

function buildExistingRoomCountsByType(existingRooms: RoomAvailability[]): Map<string, number> {
  const roomCountsByType = new Map<string, number>();

  for (const room of existingRooms) {
    const current = roomCountsByType.get(room.room_type) ?? 0;
    roomCountsByType.set(room.room_type, current + 1);
  }

  return roomCountsByType;
}

function collectAdditionsAndRemovals(
  newCountsMap: Map<string, RoomTypeCountInput>,
  existingRoomCountsByType: Map<string, number>,
  existingRooms: RoomAvailability[],
): Pick<RoomChangeSet, 'additions' | 'removals'> {
  const additions: RoomChange[] = [];
  const removals: RoomAvailability[] = [];

  for (const [roomType, newCount] of newCountsMap) {
    const existingCount = existingRoomCountsByType.get(roomType) ?? 0;

    if (newCount.count > existingCount) {
      additions.push({ ...newCount, count: newCount.count - existingCount });
    } else if (newCount.count < existingCount) {
      const roomsOfType = existingRooms.filter((room) => room.room_type === roomType);
      removals.push(...roomsOfType.slice(newCount.count));
    }
  }

  return { additions, removals };
}

function collectRemovedOrphanedRoomTypes(
  newCountsMap: Map<string, RoomTypeCountInput>,
  existingRoomCountsByType: Map<string, number>,
  existingRooms: RoomAvailability[],
): RoomAvailability[] {
  const removals: RoomAvailability[] = [];

  for (const [roomType] of existingRoomCountsByType) {
    if (!newCountsMap.has(roomType)) {
      removals.push(...existingRooms.filter((room) => room.room_type === roomType));
    }
  }

  return removals;
}

function calculateRoomChanges(
  existingCounts: RoomTypeCount[],
  newCounts: RoomTypeCountInput[],
  existingRooms: RoomAvailability[],
): RoomChangeSet {
  const existingRoomCountsByType = buildExistingRoomCountsByType(existingRooms);

  const newCountsMap = new Map(
    newCounts.filter((rtc) => rtc.room_type && rtc.count > 0).map((rtc) => [rtc.room_type, rtc]),
  );

  const { additions, removals } = collectAdditionsAndRemovals(
    newCountsMap,
    existingRoomCountsByType,
    existingRooms,
  );

  const orphanedRemovals = collectRemovedOrphanedRoomTypes(
    newCountsMap,
    existingRoomCountsByType,
    existingRooms,
  );

  return { additions, removals: [...removals, ...orphanedRemovals], updates: [] };
}

// ============================================
// Private helpers — room creation
// ============================================

function extractRoomCapacityFromType(roomType: string): number {
  return parseInt(roomType.split('-')[0], ROOM_NUMBER_RADIX);
}

function findNextAvailableRoomNumber(usedRoomNumbers: Set<number>, startFrom: number): number {
  let candidate = startFrom;

  while (usedRoomNumbers.has(candidate)) {
    candidate++;
  }

  return candidate;
}

function buildUsedRoomNumberSet(existingRooms: RoomAvailability[]): Set<number> {
  const usedNumbers = new Set<number>();

  for (const room of existingRooms) {
    const parsed = parseInt(room.room_number, ROOM_NUMBER_RADIX);
    if (!isNaN(parsed)) {
      usedNumbers.add(parsed);
    }
  }

  return usedNumbers;
}

function generateNewRoomRecords(
  accommodationId: string,
  additions: RoomChange[],
  existingRooms: RoomAvailability[],
): NewRoomRecord[] {
  const usedRoomNumbers = buildUsedRoomNumberSet(existingRooms);
  const newRooms: NewRoomRecord[] = [];
  let currentRoomNumber = 1;

  for (const addition of additions) {
    const maxOccupancy = extractRoomCapacityFromType(addition.room_type);

    for (let roomIndex = 0; roomIndex < addition.count; roomIndex++) {
      currentRoomNumber = findNextAvailableRoomNumber(usedRoomNumbers, currentRoomNumber);

      newRooms.push({
        accommodation_id: accommodationId,
        room_number: currentRoomNumber.toString().padStart(ROOM_NUMBER_PADDING, '0'),
        room_type: addition.room_type,
        max_occupancy: maxOccupancy,
        is_available: true,
      });

      usedRoomNumbers.add(currentRoomNumber);
      currentRoomNumber++;
    }
  }

  return newRooms;
}

// ============================================
// Private helpers — bulk operations
// ============================================

async function bulkDeleteAssignments(assignmentIds: string[]): Promise<void> {
  if (assignmentIds.length === 0) {
    return;
  }

  const { error } = await supabase.from('room_assignments').delete().in('id', assignmentIds);

  if (error) {
    console.error('Supabase error bulk deleting room assignments:', error);
    throw new Error(`Database error: ${error.message}`);
  }
}

async function bulkDeleteRooms(roomIds: string[]): Promise<void> {
  const { error } = await supabase.from('room_availability').delete().in('id', roomIds);

  if (error) {
    console.error('Supabase error bulk deleting rooms:', error);
    throw new Error(`Database error: ${error.message}`);
  }
}

async function bulkInsertRooms(newRooms: NewRoomRecord[]): Promise<void> {
  if (newRooms.length === 0) {
    return;
  }

  const { error } = await supabase.from('room_availability').insert(newRooms).select();

  if (error) {
    console.error('Supabase error bulk inserting rooms:', error);
    throw new Error(`Database error: ${error.message}`);
  }
}

async function processRoomRemovals(removals: RoomAvailability[]): Promise<void> {
  if (removals.length === 0) {
    return;
  }

  const assignmentIdsToDelete: string[] = [];
  const roomIdsToDelete: string[] = [];

  for (const room of removals) {
    if (room.assignments && room.assignments.length > 0) {
      for (const assignment of room.assignments) {
        assignmentIdsToDelete.push(assignment.id);
      }
    }
    roomIdsToDelete.push(room.id);
  }

  await bulkDeleteAssignments(assignmentIdsToDelete);
  await bulkDeleteRooms(roomIdsToDelete);
}

async function processRoomAdditions(
  accommodationId: string,
  additions: RoomChange[],
): Promise<void> {
  if (additions.length === 0) {
    return;
  }

  const existingRooms = await roomAvailabilityService.getByAccommodationId(accommodationId);
  const newRooms = generateNewRoomRecords(accommodationId, additions, existingRooms);

  await bulkInsertRooms(newRooms);
}

// ============================================
// Private helpers — room type count rebuilding
// ============================================

function buildFinalCountsFromInput(roomTypeCounts: RoomTypeCountInput[]): CountsMap {
  const finalCounts: CountsMap = new Map();

  for (const input of roomTypeCounts) {
    finalCounts.set(input.room_type, {
      count: input.count,
      remarks: input.remarks ?? null,
    });
  }

  return finalCounts;
}

type CountsMap = Map<string, { count: number; remarks: string | null }>;

function applyAdditionsToCountsMap(counts: CountsMap, additions: RoomChange[]): void {
  for (const addition of additions) {
    const current = counts.get(addition.room_type) ?? { count: 0, remarks: null };
    counts.set(addition.room_type, {
      count: current.count + addition.count,
      remarks: addition.remarks ?? current.remarks,
    });
  }
}

function applyUpdatesToCountsMap(
  counts: CountsMap,
  updates: RoomChange[],
  newCountsWithRemarks: Map<string, RoomTypeCountInput>,
): void {
  for (const update of updates) {
    const remarks = newCountsWithRemarks.get(update.room_type)?.remarks ?? null;
    counts.set(update.room_type, { count: update.count, remarks });
  }
}

function applyRemovalsToCountsMap(
  counts: CountsMap,
  removals: RoomAvailability[],
  newCountsWithRemarks: Map<string, RoomTypeCountInput>,
): void {
  for (const removal of removals) {
    const current = counts.get(removal.room_type) ?? { count: 0, remarks: null };
    const updatedCount = Math.max(0, current.count - 1);

    if (updatedCount > 0) {
      const remarks = newCountsWithRemarks.get(removal.room_type)?.remarks ?? current.remarks;
      counts.set(removal.room_type, { count: updatedCount, remarks });
    } else {
      counts.delete(removal.room_type);
    }
  }
}

async function buildFinalCountsFromExistingPlusChanges(
  accommodationId: string,
  changes: RoomChangeSet,
  newCountsWithRemarks: Map<string, RoomTypeCountInput>,
): Promise<CountsMap> {
  const finalCounts: CountsMap = new Map();
  const existingCountsData = await roomTypeCountsService.getByAccommodationId(accommodationId);

  for (const existing of existingCountsData) {
    finalCounts.set(existing.room_type, {
      count: existing.count,
      remarks: existing.remarks ?? null,
    });
  }

  applyAdditionsToCountsMap(finalCounts, changes.additions);
  applyUpdatesToCountsMap(finalCounts, changes.updates, newCountsWithRemarks);
  applyRemovalsToCountsMap(finalCounts, changes.removals, newCountsWithRemarks);

  return finalCounts;
}

function formatCountsForRpc(finalCounts: CountsMap): BulkUpsertCountRecord[] {
  return Array.from(finalCounts.entries()).map(([roomType, data]) => ({
    room_type: roomType,
    count: data.count,
    remarks: data.remarks ?? '',
  }));
}

async function upsertRoomTypeCountsViaRpc(
  accommodationId: string,
  formattedCounts: BulkUpsertCountRecord[],
): Promise<void> {
  const { error } = await supabase.rpc('bulk_upsert_room_type_counts', {
    _param_accommodation_id: accommodationId,
    _param_counts: formattedCounts,
  });

  if (error) {
    console.error('Supabase RPC error bulk upserting room type counts:', error);
    throw new Error(`Database error: ${error.message}`);
  }
}

async function rebuildRoomTypeCounts(
  accommodationId: string,
  changes: RoomChangeSet,
  roomTypeCounts?: RoomTypeCountInput[],
): Promise<void> {
  const newCountsWithRemarks = new Map<string, RoomTypeCountInput>(
    (roomTypeCounts ?? []).map((rtc) => [rtc.room_type, rtc]),
  );

  const finalCounts =
    roomTypeCounts && roomTypeCounts.length > 0
      ? buildFinalCountsFromInput(roomTypeCounts)
      : await buildFinalCountsFromExistingPlusChanges(
          accommodationId,
          changes,
          newCountsWithRemarks,
        );

  const formattedCounts = formatCountsForRpc(finalCounts);
  await upsertRoomTypeCountsViaRpc(accommodationId, formattedCounts);
}

// ============================================
// Room Type Counts Service
// ============================================

export const roomTypeCountsService = {
  // Perf: routes through an admin-backed server endpoint. Same reason as
  // roomAvailabilityService.getByAccommodationId — the kamerindeling page
  // fires this concurrently with other accommodation-scoped queries and
  // was tripping the PostgREST statement timeout on cold connections.
  async getByAccommodationId(accommodationId: string): Promise<RoomTypeCount[]> {
    const response = await fetch(
      `/api/accommodations/${encodeURIComponent(accommodationId)}/room-type-counts`,
      { credentials: 'include' },
    );

    if (!response.ok) {
      throw new Error(`Failed to load room type counts (HTTP ${response.status})`);
    }

    return (await response.json()) as RoomTypeCount[];
  },

  async upsert(
    accommodationId: string,
    roomTypeCounts: RoomTypeCountInput[],
  ): Promise<RoomTypeCount[] | RoomUpsertResult> {
    const existingCounts = await this.getByAccommodationId(accommodationId);
    const existingRooms = await roomAvailabilityService.getByAccommodationId(accommodationId);
    const changes = calculateRoomChanges(existingCounts, roomTypeCounts, existingRooms);

    const roomsToRemoveWithPilgrims = changes.removals.filter(
      (room) => room.assignments && room.assignments.length > 0,
    );

    if (roomsToRemoveWithPilgrims.length > 0) {
      return {
        needsConfirmation: true,
        changes,
        roomTypeCounts,
        affectedRooms: roomsToRemoveWithPilgrims,
        totalAffectedPilgrims: roomsToRemoveWithPilgrims.reduce(
          (sum, room) => sum + (room.assignments?.length ?? 0),
          0,
        ),
      };
    }

    await applyRoomChanges(accommodationId, changes, roomTypeCounts);
    return this.getByAccommodationId(accommodationId);
  },

  async confirmRoomChanges(
    accommodationId: string,
    confirmationData: { changes: RoomChangeSet; roomTypeCounts: RoomTypeCountInput[] },
  ): Promise<RoomTypeCount[]> {
    const changes = confirmationData.changes ?? {
      additions: [],
      removals: [],
      updates: [],
    };
    const targetRoomTypeCounts = confirmationData.roomTypeCounts;

    await applyRoomChanges(accommodationId, changes, targetRoomTypeCounts);
    return this.getByAccommodationId(accommodationId);
  },

  async deleteByAccommodationId(accommodationId: string): Promise<void> {
    const existingRooms = await roomAvailabilityService.getByAccommodationId(accommodationId);

    if (existingRooms.length > 0) {
      throw new Error(
        'Kan kamerbeschikbaarheid niet verwijderen: er zijn al kamers aangemaakt. Verwijder eerst de kamerindeling.',
      );
    }

    const { error } = await supabase
      .from('room_type_counts')
      .delete()
      .eq('accommodation_id', accommodationId);

    if (error) {
      console.error('Supabase error deleting room type counts:', error);
      throw new Error(`Database error: ${error.message}`);
    }
  },

  async deleteRoomAssignmentsAndRooms(accommodationId: string): Promise<void> {
    const rooms = await roomAvailabilityService.getByAccommodationId(accommodationId);

    for (const room of rooms) {
      if (room.assignments && room.assignments.length > 0) {
        for (const assignment of room.assignments) {
          await roomAssignmentService.removePilgrim(assignment.id);
        }
      }
    }

    for (const room of rooms) {
      await roomAvailabilityService.delete(room.id);
    }
  },
};

// ============================================
// Private helper — apply room changes
// ============================================

async function applyRoomChanges(
  accommodationId: string,
  changes: RoomChangeSet,
  roomTypeCounts?: RoomTypeCountInput[],
): Promise<void> {
  await checkTripArchivedViaAccommodation(accommodationId);
  await processRoomRemovals(changes.removals);
  await processRoomAdditions(accommodationId, changes.additions);
  await rebuildRoomTypeCounts(accommodationId, changes, roomTypeCounts);
}

// ============================================
// Room Availability Service
// ============================================

export const roomAvailabilityService = {
  // Perf: the room+assignments+pilgrim join was tripping the PostgREST
  // statement timeout when fired concurrently from the browser with other
  // kamerindeling queries. Delegate to a server route that runs the same
  // fetch with the service-role client (no RLS).
  async getByAccommodationId(accommodationId: string): Promise<RoomAvailability[]> {
    const response = await fetch(
      `/api/accommodations/${encodeURIComponent(accommodationId)}/room-availability`,
      { credentials: 'include' },
    );

    if (!response.ok) {
      throw new Error(`Failed to load room availability (HTTP ${response.status})`);
    }

    return (await response.json()) as RoomAvailability[];
  },

  async create(roomData: {
    accommodation_id: string;
    room_number: string;
    room_type: string;
    max_occupancy: number;
    is_available?: boolean;
  }): Promise<RoomAvailability> {
    const { data, error } = await supabase
      .from('room_availability')
      .insert({ ...roomData, is_available: roomData.is_available ?? true })
      .select()
      .single();

    if (error) {
      console.error('Supabase error creating room availability:', error);
      throw new Error(`Database error: ${error.message}`);
    }

    return data as RoomAvailability;
  },

  async update(
    roomId: string,
    updates: Partial<{
      room_number: string;
      room_type: string;
      max_occupancy: number;
      is_available: boolean;
    }>,
  ): Promise<RoomAvailability> {
    await checkTripArchivedViaRoomAvailability(roomId);

    const { data, error } = await supabase
      .from('room_availability')
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq('id', roomId)
      .select()
      .single();

    if (error) {
      console.error('Supabase error updating room availability:', error);
      throw new Error(`Database error: ${error.message}`);
    }

    return data as RoomAvailability;
  },

  async delete(roomId: string): Promise<void> {
    await checkTripArchivedViaRoomAvailability(roomId);

    const { error } = await supabase.from('room_availability').delete().eq('id', roomId);

    if (error) {
      console.error('Supabase error deleting room availability:', error);
      throw new Error(`Database error: ${error.message}`);
    }
  },
};

// ============================================
// Unassigned Pilgrim Reasons Service
// ============================================

export const unassignedPilgrimReasonsService = {
  async create(data: {
    pilgrim_id: string;
    accommodation_id: string;
    reason: string;
    created_by?: string;
  }) {
    const { data: result, error } = await supabase
      .from('unassigned_pilgrim_reasons')
      .insert([data])
      .select()
      .single();

    if (error) {
      throw error;
    }

    return result;
  },

  // Perf: routes through an admin-backed server endpoint to avoid
  // pilgrims-table RLS evaluation per row. Same pattern as
  // roomAvailabilityService.getByAccommodationId.
  async getByAccommodationId(accommodationId: string) {
    const response = await fetch(
      `/api/accommodations/${encodeURIComponent(accommodationId)}/unassigned-reasons`,
      { credentials: 'include' },
    );

    if (!response.ok) {
      throw new Error(`Failed to load unassigned reasons (HTTP ${response.status})`);
    }

    return (await response.json()) as unknown[];
  },

  async getByPilgrimId(pilgrimId: string) {
    const { data, error } = await supabase
      .from('unassigned_pilgrim_reasons')
      .select('*')
      .eq('pilgrim_id', pilgrimId)
      .order('created_at', { ascending: false });

    if (error) {
      throw error;
    }

    return data ?? [];
  },

  async update(id: string, updates: { reason?: string; updated_at?: string }) {
    const { data, error } = await supabase
      .from('unassigned_pilgrim_reasons')
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      throw error;
    }

    return data;
  },

  async delete(id: string): Promise<void> {
    const { error } = await supabase.from('unassigned_pilgrim_reasons').delete().eq('id', id);

    if (error) {
      throw error;
    }
  },

  async deleteByPilgrimId(pilgrimId: string): Promise<void> {
    const { error } = await supabase
      .from('unassigned_pilgrim_reasons')
      .delete()
      .eq('pilgrim_id', pilgrimId);

    if (error) {
      throw error;
    }
  },

  async deleteByAccommodationId(accommodationId: string): Promise<void> {
    const { error } = await supabase
      .from('unassigned_pilgrim_reasons')
      .delete()
      .eq('accommodation_id', accommodationId);

    if (error) {
      throw error;
    }
  },
};

// ============================================
// Room Assignment Service
// ============================================

export const roomAssignmentService = {
  // Perf: the rooms-then-assignments chain with a nested pilgrim join was
  // tripping the PostgREST statement timeout on big trips. Route through
  // an admin endpoint that runs both queries server-side (no RLS).
  async getByAccommodationId(accommodationId: string): Promise<RoomAssignment[]> {
    const response = await fetch(
      `/api/accommodations/${encodeURIComponent(accommodationId)}/room-assignments`,
      { credentials: 'include' },
    );

    if (!response.ok) {
      throw new Error(`Failed to load room assignments (HTTP ${response.status})`);
    }

    return (await response.json()) as RoomAssignment[];
  },

  async getByRoomId(roomId: string) {
    const { data, error } = await supabase
      .from('room_assignments')
      .select(
        `
        *,
        pilgrim:pilgrims(
          id,
          first_name,
          last_name,
          email,
          mobile,
          profile_photo_url
        )
      `,
      )
      .eq('room_availability_id', roomId)
      .order('assigned_at', { ascending: true });

    if (error) {
      console.error('Supabase error getting room assignments:', error);
      throw new Error(`Database error: ${error.message}`);
    }

    return data ?? [];
  },

  async assignPilgrim(assignmentData: {
    room_availability_id: string;
    pilgrim_id: string;
    assigned_by?: string;
  }) {
    await checkTripArchivedViaRoomAvailability(assignmentData.room_availability_id);

    const { data, error } = await supabase
      .from('room_assignments')
      .insert(assignmentData)
      .select(
        `
        *,
        pilgrim:pilgrims(
          id,
          first_name,
          last_name,
          email,
          mobile,
          profile_photo_url
        )
      `,
      )
      .single();

    if (error) {
      console.error('Supabase error assigning pilgrim to room:', error);
      throw new Error(`Database error: ${error.message}`);
    }

    return data;
  },

  async removePilgrim(assignmentId: string): Promise<void> {
    const { data: assignment, error: fetchError } = await supabase
      .from('room_assignments')
      .select('room_availability_id')
      .eq('id', assignmentId)
      .single();

    if (fetchError || !assignment) {
      throw new Error('Assignment not found');
    }

    await checkTripArchivedViaRoomAvailability(assignment.room_availability_id);

    const { error } = await supabase.from('room_assignments').delete().eq('id', assignmentId);

    if (error) {
      console.error('Supabase error removing pilgrim from room:', error);
      throw new Error(`Database error: ${error.message}`);
    }
  },

  // eslint-disable-next-line max-lines-per-function -- will be split in phase 5E
  async removePilgrimWithReason(assignmentId: string, reason: string): Promise<void> {
    const { data: assignment, error: fetchError } = await supabase
      .from('room_assignments')
      .select(
        `
        pilgrim_id,
        room_availability:room_availability_id (
          accommodation_id
        )
      `,
      )
      .eq('id', assignmentId)
      .maybeSingle();

    if (fetchError) {
      console.error('Supabase error fetching room assignment:', fetchError);
      throw new Error(`Database error: ${fetchError.message}`);
    }

    // Idempotent: a concurrent or retried delete may have already removed
    // the row. Treat as success rather than surfacing "Assignment not found"
    // to the UI when the user did nothing wrong.
    if (!assignment) {
      console.warn('[room-assignments] already removed:', { assignmentId });
      return;
    }

    const roomAvailabilityData = assignment.room_availability as unknown as {
      accommodation_id: string;
    } | null;
    const accommodationId = roomAvailabilityData?.accommodation_id;

    if (accommodationId) {
      await checkTripArchivedViaAccommodation(accommodationId);
    }

    const { error } = await supabase.from('room_assignments').delete().eq('id', assignmentId);

    if (error) {
      console.error('Supabase error removing pilgrim from room:', error);
      throw new Error(`Database error: ${error.message}`);
    }

    if (accommodationId) {
      await unassignedPilgrimReasonsService.create({
        pilgrim_id: assignment.pilgrim_id,
        accommodation_id: accommodationId,
        reason,
      });
    }

    if (typeof window !== 'undefined') {
      const removalLog = JSON.parse(sessionStorage.getItem('roomRemovalLog') ?? '[]') as {
        assignmentId: string;
        pilgrimId: string;
        reason: string;
        timestamp: string;
      }[];
      removalLog.push({
        assignmentId,
        pilgrimId: assignment.pilgrim_id,
        reason,
        timestamp: new Date().toISOString(),
      });
      sessionStorage.setItem('roomRemovalLog', JSON.stringify(removalLog));
    }
  },

  async getByPilgrimId(pilgrimId: string) {
    const { data, error } = await supabase
      .from('room_assignments')
      .select(
        `
        *,
        room:room_availability(
          id,
          room_number,
          room_type,
          accommodation_id
        )
      `,
      )
      .eq('pilgrim_id', pilgrimId)
      .order('assigned_at', { ascending: true });

    if (error) {
      console.error('Supabase error getting room assignments for pilgrim:', error);
      throw new Error(`Database error: ${error.message}`);
    }

    return data ?? [];
  },

  async removePilgrimFromAllRooms(pilgrimId: string) {
    const assignments = await this.getByPilgrimId(pilgrimId);

    if (assignments.length === 0) {
      return [];
    }

    const assignmentIds = assignments.map((assignment) => assignment.id);
    const { error } = await supabase.from('room_assignments').delete().in('id', assignmentIds);

    if (error) {
      console.error('Supabase error removing pilgrim from all rooms:', error);
      throw new Error(`Database error: ${error.message}`);
    }

    return assignments;
  },

  async getAvailablePilgrims(accommodationId: string, tripId: string) {
    const { data: tripPilgrims, error: tripError } = await supabase
      .from('trip_pilgrims')
      .select(
        `
        pilgrim:pilgrims(
          id,
          first_name,
          last_name,
          email,
          mobile,
          profile_photo_url
        )
      `,
      )
      .eq('trip_id', tripId);

    if (tripError) {
      console.error('Supabase error getting trip pilgrims:', tripError);
      throw new Error(`Database error: ${tripError.message}`);
    }

    const { data: assignments, error: assignmentError } = await supabase
      .from('room_assignments')
      .select(
        `
        pilgrim_id,
        room_availability!inner(accommodation_id)
      `,
      )
      .eq('room_availability.accommodation_id', accommodationId);

    if (assignmentError) {
      console.error('Supabase error getting room assignments:', assignmentError);
      throw new Error(`Database error: ${assignmentError.message}`);
    }

    const assignedPilgrimIds = new Set(
      assignments?.map((assignment) => assignment.pilgrim_id) ?? [],
    );

    return (
      tripPilgrims
        ?.map((tp) => (tp as unknown as { pilgrim: { id: string } | null }).pilgrim)
        .filter((pilgrim) => pilgrim && !assignedPilgrimIds.has(pilgrim.id)) ?? []
    );
  },

  async performAutomaticAssignment(accommodationId: string, tripId: string, assignedBy: string) {
    try {
      // Call the server action so the underlying admin-client logic
      // executes on the server. A dynamic import from this client-bound
      // repository previously bundled the service into the browser,
      // where SUPABASE_SERVICE_ROLE_KEY is undefined.
      const { runAutomaticRoomAssignment } = await import('@/lib/actions/room-assignment');
      return await runAutomaticRoomAssignment(accommodationId, tripId, assignedBy);
    } catch (error) {
      console.error('Error in automatic room assignment:', error);
      const message = error instanceof Error ? error.message : 'Unknown error';
      throw new Error(`Automatic room assignment failed: ${message}`, { cause: error });
    }
  },
};

// ============================================
// Room Copy Service
// ============================================

export const roomCopyService = {
  /**
   * @deprecated Use copyAllRoomData() which uses an optimized RPC function.
   */
  async copyRoomTypeCounts(
    fromAccommodationId: string,
    toAccommodationId: string,
  ): Promise<RoomTypeCount[]> {
    try {
      const sourceRoomTypeCounts =
        await roomTypeCountsService.getByAccommodationId(fromAccommodationId);

      if (sourceRoomTypeCounts.length === 0) {
        throw new Error('Geen kamerbeschikbaarheid gevonden in de bron-accommodatie');
      }

      await roomTypeCountsService.deleteByAccommodationId(toAccommodationId);

      const roomTypeCountsToCopy = sourceRoomTypeCounts.map((rtc) => ({
        room_type: rtc.room_type,
        count: rtc.count,
        remarks: rtc.remarks,
      }));

      await roomTypeCountsService.upsert(toAccommodationId, roomTypeCountsToCopy);
      return roomTypeCountsService.getByAccommodationId(toAccommodationId);
    } catch (error) {
      console.error('Error copying room type counts:', error);
      throw error;
    }
  },

  /**
   * @deprecated Use copyAllRoomData() which uses an optimized RPC function.
   */
  async copyRoomAssignments(
    fromAccommodationId: string,
    toAccommodationId: string,
  ): Promise<RoomAvailability[]> {
    try {
      const sourceRoomAvailability =
        await roomAvailabilityService.getByAccommodationId(fromAccommodationId);

      if (sourceRoomAvailability.length === 0) {
        throw new Error('Geen kamerindeling gevonden in de bron-accommodatie');
      }

      const existingRooms = await roomAvailabilityService.getByAccommodationId(toAccommodationId);
      for (const room of existingRooms) {
        await roomAvailabilityService.delete(room.id);
      }

      const copiedRooms: RoomAvailability[] = [];

      for (const sourceRoom of sourceRoomAvailability) {
        const newRoom = await roomAvailabilityService.create({
          accommodation_id: toAccommodationId,
          room_number: sourceRoom.room_number,
          room_type: sourceRoom.room_type,
          max_occupancy: sourceRoom.max_occupancy,
          is_available: sourceRoom.is_available,
        });

        if (sourceRoom.assignments && sourceRoom.assignments.length > 0) {
          for (const assignment of sourceRoom.assignments) {
            await roomAssignmentService.assignPilgrim({
              room_availability_id: newRoom.id,
              pilgrim_id: assignment.pilgrim_id,
              assigned_by: assignment.assigned_by ?? undefined,
            });
          }
        }

        copiedRooms.push(newRoom);
      }

      return copiedRooms;
    } catch (error) {
      console.error('Error copying room assignments:', error);
      throw error;
    }
  },

  async copyAllRoomData(fromAccommodationId: string, toAccommodationId: string) {
    const { data, error } = await supabase.rpc('copy_room_data', {
      _source_acc_id: fromAccommodationId,
      _target_acc_id: toAccommodationId,
    });

    if (error) {
      console.error('RPC Copy Error:', error);
      throw new Error(`Kopiëren mislukt: ${error.message}`);
    }

    return data;
  },

  async getAccommodationsWithRoomData(
    tripId: string,
    excludeAccommodationId?: string,
  ): Promise<AccommodationWithRoomData[]> {
    try {
      const { data: accommodations, error: accommodationsError } = await supabase
        .from('trip_accommodations')
        .select('*')
        .eq('trip_id', tripId)
        .order('check_in_date', { ascending: true });

      if (accommodationsError) {
        throw new Error(`Database error: ${accommodationsError.message}`);
      }

      const accommodationsWithData: AccommodationWithRoomData[] = [];

      for (const accommodation of accommodations ?? []) {
        if (excludeAccommodationId && accommodation.id === excludeAccommodationId) {
          continue;
        }

        const roomTypeCounts = await roomTypeCountsService.getByAccommodationId(accommodation.id);

        if (roomTypeCounts.length > 0) {
          accommodationsWithData.push({
            ...accommodation,
            hasRoomData: true,
            roomTypeCounts: roomTypeCounts.length,
          });
        }
      }

      return accommodationsWithData;
    } catch (error) {
      console.error('Error getting accommodations with room data:', error);
      throw error;
    }
  },
};
