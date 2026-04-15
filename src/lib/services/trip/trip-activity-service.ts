import { tripService } from '@/lib/database';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

export interface UpdateActivityInput {
  datum: string;
  tijd: string;
  naam: string;
  omschrijving?: string;
  opmerkingen?: string | null;
  activity_type?: string | null;
  deadline_tijd?: string | null;
  verzend_notificatie?: boolean;
  toon_in_schema?: boolean;
  type_reactie?: string | null;
  doelgroep?: string | null;
  is_manual?: boolean;
}

export interface ActivityRecord {
  id: string;
  reis_id: string;
  datum: string;
  tijd: string;
  naam: string;
  [key: string]: unknown;
}

async function fetchExistingIsManual(activityId: string, tripId: string): Promise<boolean | null> {
  const { data } = await getSupabaseAdmin()
    .from('activiteiten')
    .select('is_manual')
    .eq('id', activityId)
    .eq('reis_id', tripId)
    .single();

  return data?.is_manual ?? null;
}

async function persistActivityUpdate(
  activityId: string,
  tripId: string,
  updateData: Record<string, unknown>,
): Promise<ActivityRecord | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('activiteiten')
    .update(updateData)
    .eq('id', activityId)
    .eq('reis_id', tripId)
    .select()
    .single();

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
    datum: input.datum,
    tijd: input.tijd,
    naam: input.naam,
    omschrijving: input.omschrijving,
    opmerkingen: input.opmerkingen,
    activity_type: input.activity_type ?? null,
    deadline_tijd: input.deadline_tijd ?? null,
    verzend_notificatie: input.verzend_notificatie ?? false,
    toon_in_schema: input.toon_in_schema ?? true,
    type_reactie: input.type_reactie ?? null,
    doelgroep: input.doelgroep ?? null,
    is_manual: resolveIsManual(input.is_manual, existingIsManual),
  };
}

export async function updateActivity(params: {
  tripId: string;
  activityId: string;
  input: UpdateActivityInput;
}): Promise<ActivityRecord> {
  const { tripId, activityId, input } = params;

  const isArchived = await tripService.isArchived(tripId);
  if (isArchived) {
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

  const isArchived = await tripService.isArchived(tripId);
  if (isArchived) {
    throw new Error('TRIP_ARCHIVED');
  }

  const { error } = await getSupabaseAdmin()
    .from('activiteiten')
    .delete()
    .eq('id', activityId)
    .eq('reis_id', tripId);

  if (error) {
    throw new Error(`Failed to delete activity: ${error.message}`);
  }
}
