import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import { validateBodyInRequestLanguage } from '@/lib/helpers/api-validation';
import { serverMessage } from '@/lib/i18n/server/server-messages';
import { getRequestTranslator } from '@/lib/i18n/server/translator';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { createNote } from '@/lib/services/organizer/organizer-notes-service';
import {
  OrganizerAuthError,
  OrganizerDatabaseError,
  OrganizerForbiddenError,
  OrganizerNotFoundError,
  OrganizerValidationError,
} from '@/lib/services/organizer/organizer-service-errors';
import { createBookingNoteSchema } from '@/lib/validations';

import type { NextRequest } from 'next/server';

async function mapServiceError(error: unknown): Promise<NextResponse> {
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
  if (error instanceof OrganizerNotFoundError) {
    return NextResponse.json({ error: error.message }, { status: 404 });
  }
  if (error instanceof OrganizerDatabaseError) {
    return apiError(await serverMessage('errors.internal'), 500, {
      error: error,
      context: 'booking-notes-create',
    });
  }
  return apiError(await serverMessage('errors.internal'), 500, {
    error: error,
    context: 'booking-notes-create',
  });
}

async function handlePost(
  req: NextRequest,
  { params }: { params: Promise<{ bookingId: string }> },
) {
  try {
    const { bookingId } = await params;
    const body = await req.json();

    const noteSchema = createBookingNoteSchema(
      await getRequestTranslator('bookingNotes.validation'),
    );
    const validation = await validateBodyInRequestLanguage(noteSchema, body);
    if (!validation.success) {
      return validation.response;
    }

    const result = await createNote({
      bookingId,
      authHeader: req.headers.get('authorization'),
      organizationId: req.headers.get('x-organization-id'),
      noteText: validation.data.note_text,
      attachments: validation.data.attachments ?? [],
    });

    return NextResponse.json(result);
  } catch (error: unknown) {
    return mapServiceError(error);
  }
}

export const POST = withFailedRequestLog('/api/organizer/bookings/[bookingId]/notes', handlePost);
