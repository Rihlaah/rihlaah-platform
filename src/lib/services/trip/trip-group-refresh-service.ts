import { isTripArchived } from '@/lib/helpers/trip-archive';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

export interface BookingCluster {
  bookingNumber: string | null;
  pilgrimIds: string[];
  size: number;
}

export interface GroupState {
  id: string;
  groupName: string;
  currentSize: number;
  maxSize: number;
  availableSpace: number;
}

export interface Assignment {
  trip_id: string;
  group_id: string;
  pilgrim_id: string;
}

export interface GroupRefreshResult {
  groupsCreated: number;
  pilgrimsAssigned: number;
  forcedSplits: number;
  warnings: string[];
}

interface TripData {
  lead_guide_id: string | null;
  organization_id: string;
  max_group_size: number | null;
  status: string;
  end_date: string | null;
}

const DEFAULT_MAX_GROUP_SIZE = 15;
const BATCH_INSERT_SIZE = 1000;

async function fetchTripForGroupRefresh(tripId: string): Promise<TripData | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('trips')
    .select('lead_guide_id, organization_id, max_group_size, status, end_date')
    .eq('id', tripId)
    .single();

  if (error || !data) {
    return null;
  }

  return data as TripData;
}

async function fetchMaxGroupSizeFromSettings(organizationId: string): Promise<number | null> {
  const { data } = await getSupabaseAdmin()
    .from('trip_settings')
    .select('max_group_size')
    .eq('organization_id', organizationId)
    .maybeSingle();

  return data?.max_group_size ?? null;
}

async function resolveMaxGroupSize(tripData: TripData): Promise<number> {
  if (tripData.max_group_size) {
    return tripData.max_group_size;
  }

  const settingsSize = await fetchMaxGroupSizeFromSettings(tripData.organization_id);
  return settingsSize ?? DEFAULT_MAX_GROUP_SIZE;
}

async function fetchValidatedTripPilgrims(
  tripId: string,
): Promise<Array<{ pilgrim_id: string | null; booking_number: string | null }> | null> {
  const { data: tripPilgrims, error: pilgrimsError } = await getSupabaseAdmin()
    .from('trip_pilgrims')
    .select('pilgrim_id, booking_number')
    .eq('trip_id', tripId);

  if (pilgrimsError || !tripPilgrims?.length) {
    return null;
  }

  const pilgrimIds = tripPilgrims
    .map((tp) => tp.pilgrim_id)
    .filter((id): id is string => id != null);

  if (pilgrimIds.length === 0) {
    return null;
  }

  const { data: validPilgrims, error: validateError } = await getSupabaseAdmin()
    .from('pilgrims')
    .select('id')
    .in('id', pilgrimIds);

  if (validateError) {
    throw new Error(`Failed to validate pilgrims: ${validateError.message}`);
  }

  const validPilgrimIds = new Set(validPilgrims?.map((pilgrim) => pilgrim.id) ?? []);
  return tripPilgrims.filter((tp) => tp.pilgrim_id != null && validPilgrimIds.has(tp.pilgrim_id));
}

function buildBookingClusters(
  tripPilgrims: Array<{ pilgrim_id: string | null; booking_number: string | null }>,
): BookingCluster[] {
  const bookingMap = new Map<string | null, string[]>();

  for (const tripPilgrim of tripPilgrims) {
    const bookingNumber = tripPilgrim.booking_number?.trim() ?? null;

    if (!bookingMap.has(bookingNumber)) {
      bookingMap.set(bookingNumber, []);
    }

    if (tripPilgrim.pilgrim_id) {
      bookingMap.get(bookingNumber)!.push(tripPilgrim.pilgrim_id);
    }
  }

  return Array.from(bookingMap.entries())
    .map(([bookingNumber, pilgrimIds]) => ({ bookingNumber, pilgrimIds, size: pilgrimIds.length }))
    .sort((first, second) => second.size - first.size);
}

async function deleteExistingGroups(tripId: string): Promise<void> {
  const { data: existingGroups, error: groupsFetchError } = await getSupabaseAdmin()
    .from('groups')
    .select('id')
    .eq('trip_id', tripId);

  if (groupsFetchError) {
    throw new Error(`Failed to fetch existing groups: ${groupsFetchError.message}`);
  }

  if (existingGroups && existingGroups.length > 0) {
    const groupIds = existingGroups.map((grp) => grp.id);
    const { error: deletePilgrimsError } = await getSupabaseAdmin()
      .from('group_pilgrims')
      .delete()
      .in('group_id', groupIds);

    if (deletePilgrimsError) {
      throw new Error(
        `Failed to delete existing group assignments: ${deletePilgrimsError.message}`,
      );
    }
  }

  const { error: deleteGroupsError } = await getSupabaseAdmin()
    .from('groups')
    .delete()
    .eq('trip_id', tripId);

  if (deleteGroupsError) {
    throw new Error(`Failed to delete existing groups: ${deleteGroupsError.message}`);
  }
}

// Group 1 gets the trip's lead guide (card #610: through group_guides); the
// other groups start without guides and are staffed on the group page.
async function linkLeadGuideToFirstGroup(
  groupId: string,
  groupNumber: number,
  guideId: string | null,
): Promise<void> {
  if (groupNumber !== 1 || !guideId) {
    return;
  }
  const { error } = await getSupabaseAdmin()
    .from('group_guides')
    .insert({ group_id: groupId, guide_id: guideId });

  if (error) {
    throw new Error(`Failed to link lead guide to group: ${error.message}`);
  }
}

async function createGroup(params: {
  tripId: string;
  guideId: string | null;
  groupNumber: number;
  maxPilgrims: number;
}): Promise<GroupState> {
  const { tripId, guideId, groupNumber, maxPilgrims } = params;

  const { data: newGroup, error: createError } = await getSupabaseAdmin()
    .from('groups')
    .insert({
      trip_id: tripId,
      group_name: `Groep ${groupNumber}`,
      max_pilgrims: maxPilgrims,
    })
    .select()
    .single();

  if (createError || !newGroup) {
    throw new Error(`Failed to create group: ${createError?.message ?? 'Unknown error'}`);
  }

  await linkLeadGuideToFirstGroup(newGroup.id, groupNumber, guideId);

  return {
    id: newGroup.id,
    groupName: newGroup.group_name,
    currentSize: 0,
    maxSize: maxPilgrims,
    availableSpace: maxPilgrims,
  };
}

function findGroupWithEnoughSpace(
  groups: GroupState[],
  requiredSpace: number,
): GroupState | undefined {
  return groups.find((group) => group.availableSpace >= requiredSpace);
}

function findGroupWithMostSpace(groups: GroupState[]): GroupState | null {
  return groups.reduce(
    (best, current) => {
      if (!best) {
        return current;
      }
      return current.availableSpace > best.availableSpace ? current : best;
    },
    null as GroupState | null,
  );
}

function assignPilgrimsToGroup(params: {
  pilgrimIds: string[];
  group: GroupState;
  tripId: string;
  assignments: Assignment[];
}): void {
  const { pilgrimIds, group, tripId, assignments } = params;
  for (const pilgrimId of pilgrimIds) {
    assignments.push({ trip_id: tripId, group_id: group.id, pilgrim_id: pilgrimId });
  }
  group.currentSize += pilgrimIds.length;
  group.availableSpace -= pilgrimIds.length;
}

async function getOrCreateGroupWithSpace(params: {
  groups: GroupState[];
  requiredSpace: number;
  tripId: string;
  guideId: string | null;
  maxGroupSize: number;
}): Promise<GroupState> {
  const { groups, requiredSpace, tripId, guideId, maxGroupSize } = params;

  const existingGroup = findGroupWithEnoughSpace(groups, requiredSpace);
  if (existingGroup) {
    return existingGroup;
  }

  const newGroup = await createGroup({
    tripId,
    guideId,
    groupNumber: groups.length + 1,
    maxPilgrims: maxGroupSize,
  });
  groups.push(newGroup);
  return newGroup;
}

async function tryPlaceWholeCluster(params: {
  pilgrimIds: string[];
  clusterSize: number;
  groups: GroupState[];
  assignments: Assignment[];
  tripId: string;
  guideId: string | null;
  maxGroupSize: number;
}): Promise<string[]> {
  const { pilgrimIds, clusterSize, groups, assignments, tripId, guideId, maxGroupSize } = params;

  if (clusterSize > maxGroupSize) {
    return [...pilgrimIds];
  }

  const targetGroup = await getOrCreateGroupWithSpace({
    groups,
    requiredSpace: clusterSize,
    tripId,
    guideId,
    maxGroupSize,
  });

  if (targetGroup.availableSpace >= clusterSize) {
    assignPilgrimsToGroup({ pilgrimIds, group: targetGroup, tripId, assignments });
    return [];
  }

  return [...pilgrimIds];
}

async function spreadRemainingPilgrims(params: {
  remainingPilgrims: string[];
  groups: GroupState[];
  assignments: Assignment[];
  tripId: string;
  guideId: string | null;
  maxGroupSize: number;
}): Promise<void> {
  const { remainingPilgrims, groups, assignments, tripId, guideId, maxGroupSize } = params;

  while (remainingPilgrims.length > 0) {
    const targetGroup =
      findGroupWithMostSpace(groups) ??
      (await getOrCreateGroupWithSpace({
        groups,
        requiredSpace: 1,
        tripId,
        guideId,
        maxGroupSize,
      }));

    if (targetGroup.availableSpace > 0) {
      const batch = remainingPilgrims.splice(0, targetGroup.availableSpace);
      assignPilgrimsToGroup({ pilgrimIds: batch, group: targetGroup, tripId, assignments });
    } else {
      await getOrCreateGroupWithSpace({ groups, requiredSpace: 1, tripId, guideId, maxGroupSize });
    }
  }
}

async function placeClusterInGroups(params: {
  cluster: BookingCluster;
  groups: GroupState[];
  assignments: Assignment[];
  forcedSplits: string[];
  tripId: string;
  guideId: string | null;
  maxGroupSize: number;
}): Promise<void> {
  const { cluster, groups, assignments, forcedSplits, tripId, guideId, maxGroupSize } = params;

  const remaining = await tryPlaceWholeCluster({
    pilgrimIds: cluster.pilgrimIds,
    clusterSize: cluster.size,
    groups,
    assignments,
    tripId,
    guideId,
    maxGroupSize,
  });

  if (remaining.length > 0) {
    if (cluster.bookingNumber) {
      forcedSplits.push(cluster.bookingNumber);
    }
    await spreadRemainingPilgrims({
      remainingPilgrims: remaining,
      groups,
      assignments,
      tripId,
      guideId,
      maxGroupSize,
    });
  }
}

async function batchInsertAssignments(assignments: Assignment[]): Promise<number> {
  let insertedCount = 0;

  for (let offset = 0; offset < assignments.length; offset += BATCH_INSERT_SIZE) {
    const batch = assignments.slice(offset, offset + BATCH_INSERT_SIZE);
    const { error: insertError } = await getSupabaseAdmin().from('group_pilgrims').insert(batch);

    if (insertError) {
      throw new Error(`Failed to insert assignments: ${insertError.message}`);
    }

    insertedCount += batch.length;
  }

  return insertedCount;
}

export async function refreshGroups(tripId: string): Promise<GroupRefreshResult | null> {
  const tripData = await fetchTripForGroupRefresh(tripId);
  if (!tripData) {
    return null;
  }

  if (isTripArchived(tripData)) {
    throw new Error('TRIP_ARCHIVED');
  }

  const maxGroupSize = await resolveMaxGroupSize(tripData);
  const validatedPilgrims = await fetchValidatedTripPilgrims(tripId);

  if (!validatedPilgrims || validatedPilgrims.length === 0) {
    return { groupsCreated: 0, pilgrimsAssigned: 0, forcedSplits: 0, warnings: [] };
  }

  const clusters = buildBookingClusters(validatedPilgrims);

  await deleteExistingGroups(tripId);

  const groups: GroupState[] = [];
  const assignments: Assignment[] = [];
  const forcedSplits: string[] = [];

  for (const cluster of clusters) {
    await placeClusterInGroups({
      cluster,
      groups,
      assignments,
      forcedSplits,
      tripId,
      guideId: tripData.lead_guide_id,
      maxGroupSize,
    });
  }

  if (assignments.length === 0) {
    return { groupsCreated: groups.length, pilgrimsAssigned: 0, forcedSplits: 0, warnings: [] };
  }

  const insertedCount = await batchInsertAssignments(assignments);

  const warnings =
    forcedSplits.length > 0
      ? [
          `${forcedSplits.length} booking(s) were split across multiple groups due to size constraints`,
        ]
      : [];

  return {
    groupsCreated: groups.length,
    pilgrimsAssigned: insertedCount,
    forcedSplits: forcedSplits.length,
    warnings,
  };
}
