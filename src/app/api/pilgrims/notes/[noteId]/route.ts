import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import { serverMessage } from '@/lib/i18n/server/server-messages';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import {
  deletePilgrimNote,
  NoteNotFoundError,
  updatePilgrimNote,
} from '@/lib/services/pilgrim/pilgrim-note-service';
import { assertOrgMembership, OrgAccessError } from '@/lib/services/trip/trip-auth-guard';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { NextRequest } from 'next/server';

async function resolveNotePilgrimId(noteId: string): Promise<string> {
  const { data } = await getSupabaseAdmin()
    .from('pilgrim_notes')
    .select('pilgrim_id')
    .eq('id', noteId)
    .maybeSingle();

  if (!data) {
    throw new NoteNotFoundError(noteId);
  }
  return data.pilgrim_id;
}

async function assertNoteOrgAccess(noteId: string): Promise<void> {
  const pilgrimId = await resolveNotePilgrimId(noteId);
  const { data: pilgrim } = await getSupabaseAdmin()
    .from('pilgrims')
    .select('organization_id')
    .eq('id', pilgrimId)
    .maybeSingle();

  if (!pilgrim) {
    throw new NoteNotFoundError(noteId);
  }
  await assertOrgMembership(pilgrim.organization_id);
}

async function noteErrorResponse(error: unknown, context: string): Promise<NextResponse> {
  if (error instanceof NoteNotFoundError) {
    return apiError(await serverMessage('errors.resourceNotFound'), 404, { error: error, context });
  }
  if (error instanceof OrgAccessError) {
    return NextResponse.json({ error: error.publicMessage }, { status: error.status });
  }
  return apiError(await serverMessage('errors.internal'), 500, { error: error, context });
}

async function handlePatch(req: NextRequest, { params }: { params: Promise<{ noteId: string }> }) {
  try {
    const { noteId } = await params;

    if (!noteId) {
      return NextResponse.json({ error: await serverMessage('required.noteId') }, { status: 400 });
    }

    await assertNoteOrgAccess(noteId);
    const body = await req.json();
    const updatedNote = await updatePilgrimNote(noteId, body);
    return NextResponse.json(updatedNote);
  } catch (error) {
    return noteErrorResponse(error, 'pilgrims-notes-patch');
  }
}

async function handleDelete(req: NextRequest, { params }: { params: Promise<{ noteId: string }> }) {
  try {
    const { noteId } = await params;

    if (!noteId) {
      return NextResponse.json({ error: await serverMessage('required.noteId') }, { status: 400 });
    }

    await assertNoteOrgAccess(noteId);
    await deletePilgrimNote(noteId);
    return NextResponse.json({ success: true });
  } catch (error) {
    return noteErrorResponse(error, 'pilgrims-notes-delete');
  }
}

export const PATCH = withFailedRequestLog('/api/pilgrims/notes/[noteId]', handlePatch);
export const DELETE = withFailedRequestLog('/api/pilgrims/notes/[noteId]', handleDelete);
