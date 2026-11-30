import {
  GROUP_GUIDES_EMBED,
  type GroupGuideLink,
  guidesFromLinks,
} from '@/lib/helpers/group-guides';
import { reportRepositoryError } from '@/lib/observability/report-error';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { supabase } from '@/lib/supabase/client';

import type { Group, GroupGuide, GroupPilgrim, Pilgrim } from '@/lib/types';

// ============================================================
// Constants
// ============================================================

const DEFAULT_MAX_PILGRIMS = 15;

// ============================================================
// Local interfaces
// ============================================================

interface CreateGroupParams {
  trip_id: string;
  group_name: string;
  /** Guides to link through group_guides; omitted or empty = no guides. */
  guide_ids?: string[];
  max_pilgrims?: number;
}

interface UpdateGroupParams {
  group_name?: string;
  /** Replaces every guide of the group when set; omitted = guides unchanged. */
  guide_ids?: string[];
  max_pilgrims?: number;
}

interface AssignPilgrimParams {
  groupId: string;
  pilgrimId: string;
  tripId: string;
}

interface BatchAssignPilgrimsParams {
  groupId: string;
  pilgrimIds: string[];
  tripId: string;
}

interface MovePilgrimToGroupParams {
  pilgrimId: string;
  fromGroupId: string;
  toGroupId: string;
  tripId: string;
}

interface GroupWithSpace {
  id: string;
  group_name: string;
  max_pilgrims: number;
  currentSize: number;
  availableSpace: number;
}

interface AssignmentPlan {
  groupId: string;
  pilgrims: string[];
  bookingNumbers: string[];
}

interface AssignmentStrategy {
  name: string;
  weight: number;
  utilization: number;
}

interface BestCombination {
  allPilgrims: string[];
  bookingNumbers: string[];
  totalSize: number;
  utilization: number;
  splits: number;
}

interface GroupPilgrimRow {
  group_id: string;
  pilgrim_id: string;
}

interface TripPilgrimRow {
  pilgrim_id: string;
  booking_number: string | null;
  pilgrim: { id: string; first_name: string; last_name: string } | null;
}

interface RawGroupPilgrimRow {
  id: string;
  pilgrim: Pilgrim | null;
}

interface RawGroupRow extends Omit<Group, 'guides'> {
  group_guides?: GroupGuideLink[] | null;
  group_pilgrims?: RawGroupPilgrimRow[];
}

// ---- Params objects to stay under max-params limit ----

interface AssignBookingGroupParams {
  bookingNumber: string;
  pilgrimIds: string[];
  bookingGroupsArray: [string, string[]][];
  processedBookings: Set<string>;
  groupsWithSpace: GroupWithSpace[];
  tripId: string;
  maxPilgrims: number;
  useAdmin: boolean;
}

interface TryEntireGroupParams {
  pilgrimIds: string[];
  groupsWithSpace: GroupWithSpace[];
  maxPilgrims: number;
  bookingNumber: string;
  processedBookings: Set<string>;
  tripId: string;
  useAdmin: boolean;
}

interface TryCombineParams {
  remainingPilgrims: string[];
  bookingNumber: string;
  bookingGroupsArray: [string, string[]][];
  processedBookings: Set<string>;
  groupsWithSpace: GroupWithSpace[];
  maxPilgrims: number;
  tripId: string;
  useAdmin: boolean;
}

interface FillGroupsParams {
  remainingPilgrims: string[];
  groupsWithSpace: GroupWithSpace[];
  tripId: string;
  maxPilgrims: number;
  useAdmin: boolean;
}

interface EnsureGroupsParams {
  availableGroups: {
    id: string;
    group_name: string;
    availableSpace: number;
    currentSize: number;
  }[];
  neededGroups: number;
  tripId: string;
  maxPilgrims: number;
  useAdmin: boolean;
}

interface TryStrategyParams {
  bookingGroupsArray: [string, string[]][];
  maxPilgrims: number;
  groupsWithSpace: GroupWithSpace[];
  useAdmin: boolean;
  strategy: AssignmentStrategy;
  tripId: string;
}

interface FindCombinationParams {
  remainingPilgrims: string[];
  bookingGroupsArray: [string, string[]][];
  processedBookings: Set<string>;
  maxPilgrims: number;
  strategy: AssignmentStrategy;
}

interface FindOptimalParams {
  bookingGroupsArray: [string, string[]][];
  maxPilgrims: number;
  groupsWithSpace: GroupWithSpace[];
  useAdmin: boolean;
  tripId: string;
}

interface AssignRemainingInStrategyParams {
  remainingPilgrims: string[];
  availableGroups: GroupWithSpace[];
  bookingNumber: string;
  assignments: AssignmentPlan[];
  tripId: string;
  maxPilgrims: number;
  useAdmin: boolean;
}

interface FindGroupWithSpaceParams {
  tripId: string;
  requiredSpace: number;
  maxPilgrims: number;
  useAdmin?: boolean;
}

// ============================================================
// Helpers — client selection
// ============================================================

function selectClient(useAdmin: boolean) {
  return useAdmin ? getSupabaseAdmin() : supabase;
}

// ============================================================
// Helpers — data mapping
// ============================================================

const GROUP_PILGRIM_DETAIL_QUERY = `
  *,
  ${GROUP_GUIDES_EMBED},
  group_pilgrims(
    id,
    pilgrim:pilgrims(
      id,
      first_name,
      last_name,
      email,
      mobile,
      profile_photo_url
    )
  )
`;

// Lightweight projection used by the trip dashboard. Replaces the cartesian
// pilgrim fan-out with a server-side aggregate count, since the trip page
// only renders `group_name`, `guide`, and `pilgrim_count` per group.
const GROUP_SUMMARY_QUERY = `
  id,
  group_name,
  trip_id,
  max_pilgrims,
  created_at,
  updated_at,
  ${GROUP_GUIDES_EMBED},
  group_pilgrims(count)
`;

interface RawGroupSummaryRow extends Omit<Group, 'guides' | 'pilgrims' | 'pilgrim_count'> {
  group_guides?: GroupGuideLink[] | null;
  group_pilgrims?: { count: number }[];
}

function isPilgrimPresent(pilgrim: Pilgrim | null): pilgrim is Pilgrim {
  return pilgrim !== null;
}

function sortedGuides(links: GroupGuideLink[] | null | undefined): GroupGuide[] {
  return guidesFromLinks(links).sort((first, second) =>
    `${first.first_name} ${first.last_name}`.localeCompare(
      `${second.first_name} ${second.last_name}`,
    ),
  );
}

function mapRawGroupToGroup({ group_guides: guideLinks, ...raw }: RawGroupRow): Group {
  return {
    ...raw,
    guides: sortedGuides(guideLinks),
    pilgrims: raw.group_pilgrims?.map((gp) => gp.pilgrim).filter(isPilgrimPresent) ?? [],
    pilgrim_count: raw.group_pilgrims?.length ?? 0,
  };
}

function mapRawGroupSummaryToGroup({
  group_guides: guideLinks,
  ...raw
}: RawGroupSummaryRow): Group {
  return {
    ...raw,
    guides: sortedGuides(guideLinks),
    pilgrim_count: raw.group_pilgrims?.[0]?.count ?? 0,
  };
}

// ============================================================
// Helpers — group guides
// ============================================================

// Replaces every guide of the group in one call (set_group_guides: organisers
// of the trip's organisation only, guides of another organisation refused).
async function setGroupGuides(groupId: string, guideIds: string[], useAdmin: boolean) {
  const { error } = await selectClient(useAdmin).rpc('set_group_guides', {
    p_group_id: groupId,
    p_guide_ids: guideIds,
  });

  if (error) {
    reportRepositoryError('group-repository.setGroupGuides', error);
    throw new Error(`Database error: ${error.message}`);
  }
}

// ============================================================
// Helpers — group space tracking
// ============================================================

async function fetchGroupsForTrip(tripId: string, useAdmin: boolean) {
  const client = selectClient(useAdmin);
  const { data } = await client
    .from('groups')
    .select('id, group_name, max_pilgrims')
    .eq('trip_id', tripId);
  return data ?? [];
}

async function fetchAllGroupPilgrimCounts(groupIds: string[], useAdmin: boolean) {
  if (groupIds.length === 0) {
    return [];
  }
  const client = selectClient(useAdmin);
  const { data } = await client
    .from('group_pilgrims')
    .select('group_id, pilgrim_id')
    .in('group_id', groupIds);
  return (data ?? []) as GroupPilgrimRow[];
}

function buildGroupSizeMap(groupPilgrimRows: GroupPilgrimRow[]): Map<string, number> {
  const groupSizes = new Map<string, number>();
  for (const row of groupPilgrimRows) {
    groupSizes.set(row.group_id, (groupSizes.get(row.group_id) ?? 0) + 1);
  }
  return groupSizes;
}

function buildGroupsWithSpace(
  groups: { id: string; group_name: string; max_pilgrims: number }[],
  groupSizes: Map<string, number>,
  maxPilgrims: number,
): GroupWithSpace[] {
  return groups
    .map((group) => {
      const currentSize = groupSizes.get(group.id) ?? 0;
      return { ...group, currentSize, availableSpace: maxPilgrims - currentSize };
    })
    .filter((group) => group.availableSpace > 0);
}

// ============================================================
// Helpers — auto-assign internals
// ============================================================

async function isAlreadyAssignedToGroup(pilgrimId: string, useAdmin: boolean): Promise<boolean> {
  const client = selectClient(useAdmin);
  const { data } = await client
    .from('group_pilgrims')
    .select('*')
    .eq('pilgrim_id', pilgrimId)
    .single();
  return data !== null;
}

async function fetchTripPilgrimsWithBookingData(
  tripId: string,
  pilgrimIds: string[],
  useAdmin: boolean,
): Promise<TripPilgrimRow[]> {
  const client = selectClient(useAdmin);
  const { data, error } = await client
    .from('trip_pilgrims')
    .select('pilgrim_id, booking_number, pilgrim:pilgrims(id, first_name, last_name)')
    .eq('trip_id', tripId)
    .in('pilgrim_id', pilgrimIds);

  if (error) {
    return [];
  }

  return (data ?? []) as unknown as TripPilgrimRow[];
}

function groupPilgrimsByBookingNumber(tripPilgrims: TripPilgrimRow[]): {
  bookingGroups: Map<string, string[]>;
  unassignedPilgrims: string[];
} {
  const bookingGroups = new Map<string, string[]>();
  const unassignedPilgrims: string[] = [];

  for (const tripPilgrim of tripPilgrims) {
    const bookingNumber = tripPilgrim.booking_number?.trim();
    if (bookingNumber) {
      if (!bookingGroups.has(bookingNumber)) {
        bookingGroups.set(bookingNumber, []);
      }
      bookingGroups.get(bookingNumber)!.push(tripPilgrim.pilgrim_id);
    } else {
      unassignedPilgrims.push(tripPilgrim.pilgrim_id);
    }
  }

  return { bookingGroups, unassignedPilgrims };
}

async function fillExistingGroupsWithPilgrims(params: FillGroupsParams): Promise<GroupPilgrim[]> {
  const { groupsWithSpace, tripId, maxPilgrims, useAdmin } = params;
  const assignments: GroupPilgrim[] = [];
  const mutablePilgrims = [...params.remainingPilgrims];

  while (mutablePilgrims.length > 0) {
    const suitableGroup = groupsWithSpace.find((group) => group.availableSpace > 0);

    if (suitableGroup && suitableGroup.availableSpace > 0) {
      const pilgrimsToAssign = mutablePilgrims.splice(0, suitableGroup.availableSpace);
      const batchResult = await groupService.batchAssignPilgrims(
        { groupId: suitableGroup.id, pilgrimIds: pilgrimsToAssign, tripId },
        useAdmin,
      );
      assignments.push(...batchResult);
      suitableGroup.availableSpace -= pilgrimsToAssign.length;
      suitableGroup.currentSize += pilgrimsToAssign.length;

      if (suitableGroup.availableSpace === 0) {
        const index = groupsWithSpace.findIndex((grp) => grp.id === suitableGroup.id);
        if (index > -1) {
          groupsWithSpace.splice(index, 1);
        }
      }
    } else {
      const newGroup = await groupService.getNextAvailableGroup(tripId, maxPilgrims, useAdmin);
      groupsWithSpace.push({
        id: newGroup.id,
        group_name: newGroup.group_name,
        max_pilgrims: maxPilgrims,
        availableSpace: maxPilgrims,
        currentSize: 0,
      });
    }
  }

  return assignments;
}

async function tryAssignEntireBookingGroup(params: TryEntireGroupParams): Promise<{
  assignments: GroupPilgrim[];
  remainingPilgrims: string[];
}> {
  const {
    pilgrimIds,
    groupsWithSpace,
    maxPilgrims,
    bookingNumber,
    processedBookings,
    tripId,
    useAdmin,
  } = params;
  const suitableGroup = groupsWithSpace.find((grp) => grp.availableSpace >= pilgrimIds.length);

  if (!suitableGroup || suitableGroup.currentSize + pilgrimIds.length > maxPilgrims) {
    return { assignments: [], remainingPilgrims: [...pilgrimIds] };
  }

  const batchAssignments = await groupService.batchAssignPilgrims(
    { groupId: suitableGroup.id, pilgrimIds, tripId },
    useAdmin,
  );
  suitableGroup.availableSpace -= pilgrimIds.length;
  suitableGroup.currentSize += pilgrimIds.length;
  processedBookings.add(bookingNumber);

  return { assignments: batchAssignments, remainingPilgrims: [] };
}

async function tryCombineWithOtherBookingGroup(params: TryCombineParams): Promise<{
  assignments: GroupPilgrim[];
  remainingPilgrims: string[];
}> {
  const {
    remainingPilgrims,
    bookingNumber,
    bookingGroupsArray,
    processedBookings,
    groupsWithSpace,
    maxPilgrims,
    tripId,
    useAdmin,
  } = params;

  for (const [otherBookingNumber, otherPilgrimIds] of bookingGroupsArray) {
    if (otherBookingNumber === bookingNumber || processedBookings.has(otherBookingNumber)) {
      continue;
    }

    const combinedSize = remainingPilgrims.length + otherPilgrimIds.length;
    if (combinedSize > maxPilgrims) {
      continue;
    }

    const suitableGroup = groupsWithSpace.find((grp) => grp.availableSpace >= combinedSize);
    if (!suitableGroup || suitableGroup.currentSize + combinedSize > maxPilgrims) {
      continue;
    }

    const allPilgrimsToAssign = [...remainingPilgrims, ...otherPilgrimIds];
    const batchAssignments = await groupService.batchAssignPilgrims(
      { groupId: suitableGroup.id, pilgrimIds: allPilgrimsToAssign, tripId },
      useAdmin,
    );
    suitableGroup.availableSpace -= combinedSize;
    suitableGroup.currentSize += combinedSize;
    processedBookings.add(bookingNumber);
    processedBookings.add(otherBookingNumber);

    return { assignments: batchAssignments, remainingPilgrims: [] };
  }

  return { assignments: [], remainingPilgrims };
}

// eslint-disable-next-line max-lines-per-function -- will be split in phase 5E
async function processBookingGroupAssignment(
  params: AssignBookingGroupParams,
): Promise<GroupPilgrim[]> {
  const {
    bookingNumber,
    pilgrimIds,
    bookingGroupsArray,
    processedBookings,
    groupsWithSpace,
    tripId,
    maxPilgrims,
    useAdmin,
  } = params;

  if (processedBookings.has(bookingNumber)) {
    return [];
  }

  const assignments: GroupPilgrim[] = [];

  const entireGroupResult = await tryAssignEntireBookingGroup({
    pilgrimIds,
    groupsWithSpace,
    maxPilgrims,
    bookingNumber,
    processedBookings,
    tripId,
    useAdmin,
  });
  assignments.push(...entireGroupResult.assignments);

  if (entireGroupResult.remainingPilgrims.length > 0) {
    const combineResult = await tryCombineWithOtherBookingGroup({
      remainingPilgrims: entireGroupResult.remainingPilgrims,
      bookingNumber,
      bookingGroupsArray,
      processedBookings,
      groupsWithSpace,
      maxPilgrims,
      tripId,
      useAdmin,
    });
    assignments.push(...combineResult.assignments);

    if (combineResult.remainingPilgrims.length > 0) {
      const filledAssignments = await fillExistingGroupsWithPilgrims({
        remainingPilgrims: combineResult.remainingPilgrims,
        groupsWithSpace,
        tripId,
        maxPilgrims,
        useAdmin,
      });
      assignments.push(...filledAssignments);
    }
  }

  return assignments;
}

// ============================================================
// Helpers — optimal assignment (strategy engine)
// ============================================================

const ASSIGNMENT_STRATEGIES: AssignmentStrategy[] = [
  { name: 'Minimize Splits', weight: 100, utilization: 50 },
  { name: 'Maximize Utilization', weight: 50, utilization: 100 },
  { name: 'Balanced', weight: 75, utilization: 75 },
];

const SCORE_UTILIZATION_DIVISOR = 20;

function findBestCombination(params: FindCombinationParams): BestCombination | null {
  const { remainingPilgrims, bookingGroupsArray, processedBookings, maxPilgrims, strategy } =
    params;
  let bestCombination: BestCombination | null = null;
  let bestScore = -1;

  for (const [otherBookingNumber, otherPilgrimIds] of bookingGroupsArray) {
    if (processedBookings.has(otherBookingNumber)) {
      continue;
    }

    const combinedSize = remainingPilgrims.length + otherPilgrimIds.length;
    if (combinedSize > maxPilgrims) {
      continue;
    }

    const utilization = combinedSize / maxPilgrims;
    const score = strategy.weight + strategy.utilization * utilization;

    if (score > bestScore) {
      bestScore = score;
      bestCombination = {
        allPilgrims: [...remainingPilgrims, ...otherPilgrimIds],
        bookingNumbers: [otherBookingNumber],
        totalSize: combinedSize,
        utilization,
        splits: 0,
      };
    }
  }

  return bestCombination;
}

function calculateAssignmentScore(
  assignments: AssignmentPlan[],
  strategy: AssignmentStrategy,
): number {
  if (assignments.length === 0) {
    return 0;
  }

  let totalSplits = 0;
  let totalUtilization = 0;
  const totalGroups = assignments.length;

  for (const assignment of assignments) {
    if (assignment.bookingNumbers.length > 1) {
      totalSplits += assignment.bookingNumbers.length - 1;
    }
    totalUtilization += assignment.pilgrims.length / SCORE_UTILIZATION_DIVISOR;
  }

  const avgUtilization = totalUtilization / totalGroups;
  const splitPenalty = totalSplits / totalGroups;

  return strategy.weight * (1 - splitPenalty) + strategy.utilization * avgUtilization;
}

async function ensureEnoughGroupsExist(params: EnsureGroupsParams): Promise<void> {
  const { availableGroups, neededGroups, tripId, maxPilgrims, useAdmin } = params;
  while (availableGroups.length < neededGroups) {
    const newGroup = await groupService.getNextAvailableGroup(tripId, maxPilgrims, useAdmin);
    availableGroups.push({
      id: newGroup.id,
      group_name: newGroup.group_name,
      availableSpace: maxPilgrims,
      currentSize: 0,
    });
  }
}

async function assignRemainingPilgrimsInStrategy(
  params: AssignRemainingInStrategyParams,
): Promise<void> {
  const { availableGroups, bookingNumber, assignments, tripId, maxPilgrims, useAdmin } = params;
  const mutableRemaining = [...params.remainingPilgrims];
  while (mutableRemaining.length > 0) {
    const splitGroup = availableGroups.find((grp) => grp.availableSpace > 0);
    if (splitGroup) {
      const pilgrimsToAssign = mutableRemaining.splice(0, splitGroup.availableSpace);
      assignments.push({
        groupId: splitGroup.id,
        pilgrims: pilgrimsToAssign,
        bookingNumbers: [bookingNumber],
      });
      splitGroup.availableSpace -= pilgrimsToAssign.length;
      splitGroup.currentSize += pilgrimsToAssign.length;
    } else {
      const newGroup = await groupService.getNextAvailableGroup(tripId, maxPilgrims, useAdmin);
      availableGroups.push({
        id: newGroup.id,
        group_name: newGroup.group_name,
        max_pilgrims: maxPilgrims,
        availableSpace: maxPilgrims,
        currentSize: 0,
      });
    }
  }
}

// eslint-disable-next-line max-lines-per-function -- will be split in phase 5E
async function tryAssignmentStrategy(params: TryStrategyParams): Promise<AssignmentPlan[]> {
  const { bookingGroupsArray, maxPilgrims, groupsWithSpace, useAdmin, strategy, tripId } = params;
  const assignments: AssignmentPlan[] = [];
  const processedBookings = new Set<string>();
  const availableGroups = [...groupsWithSpace];

  const totalPilgrims = bookingGroupsArray.reduce((sum, [, ids]) => sum + ids.length, 0);
  const neededGroups = Math.ceil(totalPilgrims / maxPilgrims);

  await ensureEnoughGroupsExist({ availableGroups, neededGroups, tripId, maxPilgrims, useAdmin });
  availableGroups.sort((grpA, grpB) => grpA.availableSpace - grpB.availableSpace);

  for (const [bookingNumber, pilgrimIds] of bookingGroupsArray) {
    if (processedBookings.has(bookingNumber)) {
      continue;
    }

    let remainingPilgrims = [...pilgrimIds];

    const suitableGroup = availableGroups.find(
      (grp) => grp.availableSpace >= remainingPilgrims.length,
    );
    if (suitableGroup) {
      assignments.push({
        groupId: suitableGroup.id,
        pilgrims: remainingPilgrims,
        bookingNumbers: [bookingNumber],
      });
      suitableGroup.availableSpace -= remainingPilgrims.length;
      suitableGroup.currentSize += remainingPilgrims.length;
      processedBookings.add(bookingNumber);
      remainingPilgrims = [];
    }

    if (remainingPilgrims.length > 0) {
      const bestCombination = findBestCombination({
        remainingPilgrims,
        bookingGroupsArray,
        processedBookings,
        maxPilgrims,
        strategy,
      });
      if (bestCombination) {
        const combinedGroup = availableGroups.find(
          (grp) => grp.availableSpace >= bestCombination.totalSize,
        );
        if (combinedGroup) {
          assignments.push({
            groupId: combinedGroup.id,
            pilgrims: bestCombination.allPilgrims,
            bookingNumbers: bestCombination.bookingNumbers,
          });
          combinedGroup.availableSpace -= bestCombination.totalSize;
          combinedGroup.currentSize += bestCombination.totalSize;
          bestCombination.bookingNumbers.forEach((booking) => processedBookings.add(booking));
          remainingPilgrims = [];
        }
      }
    }

    if (remainingPilgrims.length > 0) {
      await assignRemainingPilgrimsInStrategy({
        remainingPilgrims,
        availableGroups,
        bookingNumber,
        assignments,
        tripId,
        maxPilgrims,
        useAdmin,
      });
    }
  }

  return assignments;
}

async function findOptimalAssignment(params: FindOptimalParams): Promise<AssignmentPlan[]> {
  const { bookingGroupsArray, maxPilgrims, groupsWithSpace, useAdmin, tripId } = params;
  let bestAssignment: AssignmentPlan[] | null = null;
  let bestScore = -1;

  for (const strategy of ASSIGNMENT_STRATEGIES) {
    const assignment = await tryAssignmentStrategy({
      bookingGroupsArray,
      maxPilgrims,
      groupsWithSpace,
      useAdmin,
      strategy,
      tripId,
    });
    const score = calculateAssignmentScore(assignment, strategy);

    if (score > bestScore) {
      bestScore = score;
      bestAssignment = assignment;
    }
  }

  return bestAssignment ?? [];
}

// ============================================================
// Repository
// ============================================================

export const groupService = {
  async getByTripId(tripId: string, useAdmin: boolean = false): Promise<Group[]> {
    const client = selectClient(useAdmin);

    const { data, error } = await client
      .from('groups')
      .select(GROUP_PILGRIM_DETAIL_QUERY)
      .eq('trip_id', tripId)
      .order('group_name', { ascending: true });

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    return (data ?? []).map((group) => mapRawGroupToGroup(group as RawGroupRow));
  },

  // Trip-dashboard variant: skips the pilgrim fan-out. The detail page only
  // renders group_name, guide, and pilgrim_count per group, so a server-side
  // COUNT aggregate is enough and avoids a cartesian join through pilgrims.
  async getSummariesByTripId(tripId: string, useAdmin: boolean = false): Promise<Group[]> {
    const client = selectClient(useAdmin);

    const { data, error } = await client
      .from('groups')
      .select(GROUP_SUMMARY_QUERY)
      .eq('trip_id', tripId)
      .order('group_name', { ascending: true });

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    return (data ?? []).map((group) =>
      mapRawGroupSummaryToGroup(group as unknown as RawGroupSummaryRow),
    );
  },

  async getById(groupId: string): Promise<Group> {
    const { data, error } = await supabase
      .from('groups')
      .select(GROUP_PILGRIM_DETAIL_QUERY)
      .eq('id', groupId)
      .single();

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    return mapRawGroupToGroup(data as RawGroupRow);
  },

  async create(groupData: CreateGroupParams, useAdmin: boolean = false): Promise<Group> {
    const client = selectClient(useAdmin);
    const { guide_ids: guideIds, ...groupRow } = groupData;

    const { data, error } = await client
      .from('groups')
      .insert({ ...groupRow, max_pilgrims: groupRow.max_pilgrims ?? DEFAULT_MAX_PILGRIMS })
      .select()
      .single();

    if (error) {
      reportRepositoryError('group-repository.create', error);
      throw new Error(`Database error: ${error.message}`);
    }

    const group = data as Group;
    if (guideIds && guideIds.length > 0) {
      await setGroupGuides(group.id, guideIds, useAdmin);
    }
    return group;
  },

  async update(
    groupId: string,
    groupData: UpdateGroupParams,
    useAdmin: boolean = false,
  ): Promise<Group> {
    const client = selectClient(useAdmin);
    const { guide_ids: guideIds, ...groupRow } = groupData;

    const { data, error } = await client
      .from('groups')
      .update({ ...groupRow, updated_at: new Date().toISOString() })
      .eq('id', groupId)
      .select()
      .single();

    if (error) {
      reportRepositoryError('group-repository.update', error);
      throw new Error(`Database error: ${error.message}`);
    }

    if (guideIds !== undefined) {
      await setGroupGuides(groupId, guideIds, useAdmin);
    }
    return data as Group;
  },

  async delete(groupId: string): Promise<void> {
    const { error } = await supabase.from('groups').delete().eq('id', groupId);

    if (error) {
      reportRepositoryError('group-repository.delete', error);
      throw new Error(`Database error: ${error.message}`);
    }
  },

  async batchAssignPilgrims(
    params: BatchAssignPilgrimsParams,
    useAdmin: boolean = false,
  ): Promise<GroupPilgrim[]> {
    const { groupId, pilgrimIds, tripId } = params;
    if (pilgrimIds.length === 0) {
      return [];
    }

    const client = selectClient(useAdmin);
    const assignments = pilgrimIds.map((pilgrimId) => ({
      group_id: groupId,
      pilgrim_id: pilgrimId,
      trip_id: tripId,
    }));

    const { data, error } = await client.from('group_pilgrims').insert(assignments).select();

    if (error) {
      reportRepositoryError('group-repository.batchAssignPilgrims', error);
      throw error;
    }

    return (data ?? []) as GroupPilgrim[];
  },

  async assignPilgrim(
    params: AssignPilgrimParams,
    useAdmin: boolean = false,
  ): Promise<GroupPilgrim> {
    const { groupId, pilgrimId, tripId } = params;
    const client = selectClient(useAdmin);

    const { data, error } = await client
      .from('group_pilgrims')
      .insert({ group_id: groupId, pilgrim_id: pilgrimId, trip_id: tripId })
      .select()
      .single();

    if (error) {
      reportRepositoryError('group-repository.assignPilgrim', error);
      throw new Error(`Database error: ${error.message}`);
    }

    return data as GroupPilgrim;
  },

  async removePilgrim(groupId: string, pilgrimId: string): Promise<void> {
    const { error } = await supabase
      .from('group_pilgrims')
      .delete()
      .eq('group_id', groupId)
      .eq('pilgrim_id', pilgrimId);

    if (error) {
      reportRepositoryError('group-repository.removePilgrim', error);
      throw new Error(`Database error: ${error.message}`);
    }
  },

  async removePilgrimFromGroup(pilgrimId: string, groupId: string): Promise<void> {
    return this.removePilgrim(groupId, pilgrimId);
  },

  async movePilgrimToGroup(params: MovePilgrimToGroupParams): Promise<void> {
    const { pilgrimId, fromGroupId, toGroupId, tripId } = params;
    await this.removePilgrim(fromGroupId, pilgrimId);
    await this.assignPilgrim({ groupId: toGroupId, pilgrimId, tripId });
  },

  async getNextAvailableGroup(
    tripId: string,
    maxPilgrims: number = DEFAULT_MAX_PILGRIMS,
    useAdmin: boolean = false,
  ): Promise<Group> {
    const groups = await this.getByTripId(tripId, useAdmin);
    const client = selectClient(useAdmin);

    for (const group of groups) {
      const { data: currentPilgrims } = await client
        .from('group_pilgrims')
        .select('pilgrim_id')
        .eq('group_id', group.id);

      const currentSize = currentPilgrims?.length ?? 0;
      if (currentSize < maxPilgrims) {
        return group;
      }
    }

    const nextGroupNumber = groups.length + 1;
    return this.create(
      { trip_id: tripId, group_name: `Groep ${nextGroupNumber}`, max_pilgrims: maxPilgrims },
      useAdmin,
    );
  },

  // eslint-disable-next-line max-params -- backward-compatible public API
  async autoAssignPilgrims(
    tripId: string,
    pilgrimIds: string[],
    maxPilgrims: number = DEFAULT_MAX_PILGRIMS,
    useAdmin: boolean = false,
  ): Promise<GroupPilgrim[]> {
    const assignments: GroupPilgrim[] = [];

    for (const pilgrimId of pilgrimIds) {
      const alreadyAssigned = await isAlreadyAssignedToGroup(pilgrimId, useAdmin);
      if (alreadyAssigned) {
        continue;
      }

      const group = await this.getNextAvailableGroup(tripId, maxPilgrims, useAdmin);
      const assignment = await this.assignPilgrim(
        { groupId: group.id, pilgrimId, tripId },
        useAdmin,
      );
      assignments.push(assignment);
    }

    return assignments;
  },

  // eslint-disable-next-line max-params -- backward-compatible public API
  async autoAssignPilgrimsWithBookingLogic(
    tripId: string,
    pilgrimIds: string[],
    maxPilgrims: number = DEFAULT_MAX_PILGRIMS,
    useAdmin: boolean = false,
  ): Promise<GroupPilgrim[]> {
    const tripPilgrims = await fetchTripPilgrimsWithBookingData(tripId, pilgrimIds, useAdmin);

    if (tripPilgrims.length === 0) {
      return this.autoAssignPilgrims(tripId, pilgrimIds, maxPilgrims, useAdmin);
    }

    const { bookingGroups, unassignedPilgrims } = groupPilgrimsByBookingNumber(tripPilgrims);
    const bookingGroupsArray = Array.from(bookingGroups.entries());
    bookingGroupsArray.sort(([, aIds], [, bIds]) => bIds.length - aIds.length);

    const existingGroups = await fetchGroupsForTrip(tripId, useAdmin);
    const groupIds = existingGroups.map((grp) => grp.id);
    const allGroupPilgrimRows = await fetchAllGroupPilgrimCounts(groupIds, useAdmin);
    const groupSizes = buildGroupSizeMap(allGroupPilgrimRows);
    const groupsWithSpace = buildGroupsWithSpace(existingGroups, groupSizes, maxPilgrims);
    groupsWithSpace.sort((grpA, grpB) => grpA.availableSpace - grpB.availableSpace);

    const processedBookings = new Set<string>();
    const assignments: GroupPilgrim[] = [];

    for (const [bookingNumber, bookingPilgrimIds] of bookingGroupsArray) {
      const bookingAssignments = await processBookingGroupAssignment({
        bookingNumber,
        pilgrimIds: bookingPilgrimIds,
        bookingGroupsArray,
        processedBookings,
        groupsWithSpace,
        tripId,
        maxPilgrims,
        useAdmin,
      });
      assignments.push(...bookingAssignments);
    }

    if (unassignedPilgrims.length > 0) {
      const regularAssignments = await this.autoAssignPilgrims(
        tripId,
        unassignedPilgrims,
        maxPilgrims,
        useAdmin,
      );
      assignments.push(...regularAssignments);
    }

    return assignments;
  },

  async findOptimalGroupAssignment(params: FindOptimalParams): Promise<AssignmentPlan[]> {
    return findOptimalAssignment(params);
  },

  async findGroupWithSpace(params: FindGroupWithSpaceParams): Promise<Group | null> {
    const { tripId, requiredSpace, maxPilgrims, useAdmin = false } = params;
    const client = selectClient(useAdmin);

    const { data: groups } = await client
      .from('groups')
      .select('id, group_name, max_pilgrims')
      .eq('trip_id', tripId);

    if (!groups) {
      return null;
    }

    for (const group of groups) {
      const { data: currentPilgrims } = await client
        .from('group_pilgrims')
        .select('pilgrim_id')
        .eq('group_id', group.id);

      const currentSize = currentPilgrims?.length ?? 0;
      if (maxPilgrims - currentSize >= requiredSpace) {
        return group as Group;
      }
    }

    return null;
  },
};
