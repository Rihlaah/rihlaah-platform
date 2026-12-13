import { getSupabaseAdmin } from '@/lib/supabase/admin';

import {
  INVALID_TIME_ZONE,
  isInvalidTimeZoneFailure,
  resolveActivityTimeZone,
} from './activity-time-zone';
import { isTripArchivedById } from './trip-archive-guard';

export interface UpdateActivityInput {
  date: string;
  time: string;
  name: string;
  description?: string;
  remarks?: string | null;
  activity_type?: string | null;
  deadline_time?: string | null;
  /** IANA zone of the place where the activity happens; omitted = keep the stored zone. */
  time_zone?: string | null;
  send_notification?: boolean;
  show_in_schedule?: boolean;
  response_type?: string | null;
  target_group?: string | null;
  is_manual?: boolean;
}

export interface ActivityRecord {
  id: string;
  trip_id: string;
  date: string;
  time: string;
  name: string;
  [key: string]: unknown;
}

async function fetchExistingIsManual(activityId: string, tripId: string): Promise<boolean | null> {
  const { data } = await getSupabaseAdmin()
    .from('activities')
    .select('is_manual')
    .eq('id', activityId)
    .eq('trip_id', tripId)
    .single();

  return data?.is_manual ?? null;
}

async function persistActivityUpdate(
  activityId: string,
  tripId: string,
  updateData: Record<string, unknown>,
): Promise<ActivityRecord | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('activities')
    .update(updateData)
    .eq('id', activityId)
    .eq('trip_id', tripId)
    .select()
    .single();

  if (isInvalidTimeZoneFailure(error)) {
    throw new Error(INVALID_TIME_ZONE);
  }
  if (error) {
    throw new Error(`Failed to update activity: ${error.message}`);
  }

  return data as ActivityRecord | null;
}

function resolveIsManual(
  inputIsManual: boolean | undefined,
  existingIsManual: boolean | null,
): boolean {
  if (inputIsManual !== undefined) {
    return inputIsManual;
  }
  return existingIsManual ?? true;
}

function buildActivityUpdateData(
  input: UpdateActivityInput,
  existingIsManual: boolean | null,
): Record<string, unknown> {
  return {
    date: input.date,
    time: input.time,
    name: input.name,
    description: input.description,
    remarks: input.remarks,
    activity_type: input.activity_type ?? null,
    deadline_time: input.deadline_time ?? null,
    send_notification: input.send_notification ?? false,
    show_in_schedule: input.show_in_schedule ?? true,
    response_type: input.response_type ?? null,
    target_group: input.target_group ?? null,
    is_manual: resolveIsManual(input.is_manual, existingIsManual),
    ...zoneColumn(input.time_zone),
  };
}

function zoneColumn(timeZone: unknown): { time_zone?: string } {
  const resolved = resolveActivityTimeZone(timeZone);
  return resolved === undefined ? {} : { time_zone: resolved };
}

export async function updateActivity(params: {
  tripId: string;
  activityId: string;
  input: UpdateActivityInput;
}): Promise<ActivityRecord> {
  const { tripId, activityId, input } = params;

  if (await isTripArchivedById(tripId)) {
    throw new Error('TRIP_ARCHIVED');
  }

  const existingIsManual = await fetchExistingIsManual(activityId, tripId);
  const updateData = buildActivityUpdateData(input, existingIsManual);
  const updated = await persistActivityUpdate(activityId, tripId, updateData);

  if (!updated) {
    throw new Error('ACTIVITY_NOT_FOUND');
  }

  return updated;
}

export async function deleteActivity(params: {
  tripId: string;
  activityId: string;
}): Promise<void> {
  const { tripId, activityId } = params;

  if (await isTripArchivedById(tripId)) {
    throw new Error('TRIP_ARCHIVED');
  }

  const { error } = await getSupabaseAdmin()
    .from('activities')
    .delete()
    .eq('id', activityId)
    .eq('trip_id', tripId);

  if (error) {
    throw new Error(`Failed to delete activity: ${error.message}`);
  }
}
