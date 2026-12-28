import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import { serverMessage } from '@/lib/i18n/server/server-messages';
import { getRequestTranslator } from '@/lib/i18n/server/translator';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { deleteNote, updateNote } from '@/lib/services/organizer/organizer-notes-service';
import {
  OrganizerAuthError,
  OrganizerConflictError,
  OrganizerDatabaseError,
  OrganizerForbiddenError,
  OrganizerNotFoundError,
  OrganizerValidationError,
} from '@/lib/services/organizer/organizer-service-errors';
import { EDIT_CONFLICT_CODE, localizeRefusalText } from '@/lib/services/trip/trip-refusals';

import type { NextRequest } from 'next/server';

async function mapServiceError(error: unknown, context: string): Promise<NextResponse> {
  if (error instanceof OrganizerValidationError) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  if (error instanceof OrganizerAuthError) {
    return NextResponse.json(
      { error: await serverMessage('access.unauthorized') },
      { status: 401 },
    );
  }
  if (error instanceof OrganizerForbiddenError) {
    return NextResponse.json({ error: error.message }, { status: 403 });
  }
  if (error instanceof OrganizerConflictError) {
    const translateRefusals = await getRequestTranslator('trips.refusals');
    return NextResponse.json(
      { error: localizeRefusalText(error.message, translateRefusals), code: EDIT_CONFLICT_CODE },
      { status: 409 },
    );
  }
  if (error instanceof OrganizerNotFoundError) {
    return NextResponse.json({ error: error.message }, { status: 404 });
  }
  if (error instanceof OrganizerDatabaseError) {
    return apiError(await serverMessage('errors.internal'), 500, { error, context });
  }
  return apiError(await serverMessage('errors.internal'), 500, { error, context });
}

async function handlePatch(
  req: NextRequest,
  { params }: { params: Promise<{ bookingId: string; noteId: string }> },
) {
  try {
    const { bookingId, noteId } = await params;
    const body = await req.json();

    const result = await updateNote({
      bookingId,
      noteId,
      authHeader: req.headers.get('authorization'),
      organizationId: req.headers.get('x-organization-id'),
      noteText: body.note_text,
      attachments: Array.isArray(body.attachments) ? body.attachments : [],
      expectedUpdatedAt:
        typeof body.expected_updated_at === 'string' ? body.expected_updated_at : null,
    });

    return NextResponse.json(result);
  } catch (error: unknown) {
    return await mapServiceError(error, 'booking-notes-patch');
  }
}

async function handleDelete(
  req: NextRequest,
  { params }: { params: Promise<{ bookingId: string; noteId: string }> },
) {
  try {
    const { noteId } = await params;

    await deleteNote({
      noteId,
      authHeader: req.headers.get('authorization'),
      organizationId: req.headers.get('x-organization-id'),
    });

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    return await mapServiceError(error, 'booking-notes-delete');
  }
}

export const PATCH = withFailedRequestLog(
  '/api/organizer/bookings/[bookingId]/notes/[noteId]',
  handlePatch,
);
export const DELETE = withFailedRequestLog(
  '/api/organizer/bookings/[bookingId]/notes/[noteId]',
  handleDelete,
);
