import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { HotelClearance } from './hotel-run-planner';

/**
 * Card #866: the writes of a run are not one transaction. Before each write the writer notes how to
 * undo it, so a hotel whose write fails gets its old assignment back.
 */

/** A stored `room_assignments` row, with every column. */
export type StoredAssignment = Record<string, unknown>;

export type UndoStep = () => Promise<void>;

/** The write failed and so did the undo: this hotel has to be checked by hand. */
export class HotelNotRestoredError extends Error {
  constructor(cause: unknown) {
    super('Restore Assignments Error', { cause });
    this.name = 'HotelNotRestoredError';
  }
}

/** The rows a rebuild is about to delete. */
export async function readClearedAssignments({
  roomIds,
  keptPilgrimIds,
}: HotelClearance): Promise<StoredAssignment[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('room_assignments')
    .select('*')
    .in('room_availability_id', roomIds);
  if (error) {
    throw new Error(`Read Assignments Error: ${error.message}`);
  }
  const kept = new Set(keptPilgrimIds);
  const rows = (data ?? []) as Array<StoredAssignment & { pilgrim_id: string }>;
  return rows.filter((row) => !kept.has(row.pilgrim_id));
}

/** Puts the rows back; a row that was not deleted after all is left alone. */
export async function putBackAssignments(rows: StoredAssignment[]): Promise<void> {
  if (rows.length === 0) {
    return;
  }
  const { error } = await getSupabaseAdmin()
    .from('room_assignments')
    .upsert(rows, { onConflict: 'id', ignoreDuplicates: true });
  if (error) {
    throw new Error(`Put Back Assignments Error: ${error.message}`);
  }
}

/** Removes what this run inserted: the rows of these rooms that carry its time. */
export async function removeInsertedAssignments(
  roomIds: string[],
  insertedAt: string,
): Promise<void> {
  const { error } = await getSupabaseAdmin()
    .from('room_assignments')
    .delete()
    .in('room_availability_id', roomIds)
    .eq('assigned_at', insertedAt);
  if (error) {
    throw new Error(`Remove Inserted Assignments Error: ${error.message}`);
  }
}

/** Runs every step, the last one first, also when one of them fails. */
export async function undoWrites(steps: UndoStep[], cause: unknown): Promise<void> {
  let restored = true;
  for (const step of [...steps].reverse()) {
    try {
      await step();
    } catch (error) {
      console.error('[hotel-run-restore] could not undo a write', error);
      restored = false;
    }
  }
  if (!restored) {
    throw new HotelNotRestoredError(cause);
  }
}
