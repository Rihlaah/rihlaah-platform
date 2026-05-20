import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import {
  deletePilgrimNote,
  NoteNotFoundError,
  updatePilgrimNote,
} from '@/lib/services/pilgrim/pilgrim-note-service';

import type { NextRequest } from 'next/server';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ noteId: string }> }) {
  try {
    const { noteId } = await params;
    const body = await req.json();

    if (!noteId) {
      return NextResponse.json({ error: 'Note ID is required' }, { status: 400 });
    }

    const updatedNote = await updatePilgrimNote(noteId, body);
    return NextResponse.json(updatedNote);
  } catch (error) {
    if (error instanceof NoteNotFoundError) {
      return apiError(API_ERRORS.NOT_FOUND, 404, { error: error, context: 'pilgrims-notes-patch' });
    }
    return apiError(API_ERRORS.INTERNAL, 500, { error: error, context: 'pilgrims-notes-patch' });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ noteId: string }> },
) {
  try {
    const { noteId } = await params;

    if (!noteId) {
      return NextResponse.json({ error: 'Note ID is required' }, { status: 400 });
    }

    await deletePilgrimNote(noteId);
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof NoteNotFoundError) {
      return apiError(API_ERRORS.NOT_FOUND, 404, {
        error: error,
        context: 'pilgrims-notes-delete',
      });
    }
    return apiError(API_ERRORS.INTERNAL, 500, { error: error, context: 'pilgrims-notes-delete' });
  }
}
