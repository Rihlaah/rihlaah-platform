import { hasRole } from '@/lib/helpers/role-utils';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

// --- Types ---

interface UserAuthRecord {
  auth_user_id: string | null;
  role: string[];
}

interface TripInfo {
  trip_name: string;
  groups: string[];
}

interface GroupGuideResult {
  groupName: string | null;
  guideName: string | null;
}

interface GroupWithTrip {
  id: string;
  group_name: string;
  trip: {
    id: string;
    trip_name: string;
    status: string;
  };
}

interface GroupPilgrimResult {
  group: {
    group_name: string;
    guide: {
      first_name: string;
      last_name: string;
    } | null;
  } | null;
}

// --- Shared helpers ---

async function fetchUserAuthRecord(userId: string): Promise<UserAuthRecord | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('users')
    .select('auth_user_id, role')
    .eq('id', userId)
    .single();

  if (error || !data) {
    return null;
  }
  return data as UserAuthRecord;
}

async function fetchGuideIdByAuthUser(authUserId: string): Promise<string | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('guides')
    .select('id')
    .eq('auth_user_id', authUserId)
    .single();

  if (error || !data) {
    return null;
  }
  return data.id;
}

async function fetchPilgrimIdByAuthUser(authUserId: string): Promise<string | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('pilgrims')
    .select('id')
    .eq('auth_user_id', authUserId)
    .single();

  if (error || !data) {
    return null;
  }
  return data.id;
}

// --- Guide trips ---

async function fetchDirectTripsForGuide(
  guideId: string,
): Promise<Array<{ id: string; trip_name: string }>> {
  const { data } = await getSupabaseAdmin()
    .from('trips')
    .select('id, trip_name, status')
    .eq('lead_guide_id', guideId)
    .in('status', ['on_trip', 'planned']);

  return (data as Array<{ id: string; trip_name: string }>) ?? [];
}

async function fetchGroupTripsForGuide(guideId: string): Promise<GroupWithTrip[]> {
  const { data } = await getSupabaseAdmin()
    .from('groups')
    .select(`id, group_name, trip:trips!inner(id, trip_name, status)`)
    .eq('guide_id', guideId);

  return (data as unknown as GroupWithTrip[]) ?? [];
}

function addDirectTripsToMap(
  trips: Array<{ id: string; trip_name: string }>,
  tripMap: Map<string, TripInfo>,
): void {
  for (const trip of trips) {
    if (!tripMap.has(trip.id)) {
      tripMap.set(trip.id, { trip_name: trip.trip_name, groups: [] });
    }
  }
}

function addGroupTripsToMap(groups: GroupWithTrip[], tripMap: Map<string, TripInfo>): void {
  for (const group of groups) {
    if (!group.trip) {
      continue;
    }
    const isActiveTrip = group.trip.status === 'on_trip' || group.trip.status === 'planned';
    if (!isActiveTrip) {
      continue;
    }

    addSingleGroupTripToMap(group, tripMap);
  }
}

function addSingleGroupTripToMap(group: GroupWithTrip, tripMap: Map<string, TripInfo>): void {
  const existing = tripMap.get(group.trip.id);
  if (existing) {
    if (group.group_name && !existing.groups.includes(group.group_name)) {
      existing.groups.push(group.group_name);
    }
  } else {
    tripMap.set(group.trip.id, {
      trip_name: group.trip.trip_name,
      groups: group.group_name ? [group.group_name] : [],
    });
  }
}

function formatTripsFromMap(tripMap: Map<string, TripInfo>): string[] {
  return Array.from(tripMap.values()).map((tripData) => {
    if (tripData.groups.length > 0) {
      return `${tripData.trip_name} - ${tripData.groups.join(', ')}`;
    }
    return tripData.trip_name;
  });
}

export async function getGuideTripsForUser(userId: string): Promise<string[]> {
  const user = await fetchUserAuthRecord(userId);
  if (!user?.auth_user_id || !hasRole(user.role, 'guide')) {
    return [];
  }

  const guideId = await fetchGuideIdByAuthUser(user.auth_user_id);
  if (!guideId) {
    return [];
  }

  const [directTrips, groupData] = await Promise.all([
    fetchDirectTripsForGuide(guideId),
    fetchGroupTripsForGuide(guideId),
  ]);

  const tripMap = new Map<string, TripInfo>();
  addDirectTripsToMap(directTrips, tripMap);
  addGroupTripsToMap(groupData, tripMap);

  return formatTripsFromMap(tripMap);
}

// --- Group and guide for pilgrim ---

async function fetchGroupPilgrimData(pilgrimId: string): Promise<GroupPilgrimResult | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('group_pilgrims')
    .select(`group:groups(id, group_name, guide:guides(id, first_name, last_name))`)
    .eq('pilgrim_id', pilgrimId)
    .maybeSingle();

  if (error || !data) {
    return null;
  }
  return data as unknown as GroupPilgrimResult;
}

function extractGroupGuideFromData(data: GroupPilgrimResult): GroupGuideResult {
  if (!data.group) {
    return { groupName: null, guideName: null };
  }

  const groupName = data.group.group_name ?? null;
  const guideName = data.group.guide
    ? `${data.group.guide.first_name ?? ''} ${data.group.guide.last_name ?? ''}`.trim() || null
    : null;

  return { groupName, guideName };
}

export async function getGroupGuideForUser(userId: string): Promise<GroupGuideResult> {
  const emptyResult: GroupGuideResult = { groupName: null, guideName: null };

  const user = await fetchUserAuthRecord(userId);
  if (!user?.auth_user_id || !hasRole(user.role, 'pilgrim')) {
    return emptyResult;
  }

  const pilgrimId = await fetchPilgrimIdByAuthUser(user.auth_user_id);
  if (!pilgrimId) {
    return emptyResult;
  }

  const data = await fetchGroupPilgrimData(pilgrimId);
  if (!data) {
    return emptyResult;
  }

  return extractGroupGuideFromData(data);
}
