import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { validateBody } from '@/lib/helpers/api-validation';
import { getRequestTranslator } from '@/lib/i18n/server/translator';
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

function mapServiceError(error: unknown): NextResponse {
  if (error instanceof OrganizerValidationError) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  if (error instanceof OrganizerAuthError) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (error instanceof OrganizerForbiddenError) {
    return NextResponse.json({ error: error.message }, { status: 403 });
  }
  if (error instanceof OrganizerNotFoundError) {
    return NextResponse.json({ error: error.message }, { status: 404 });
  }
  if (error instanceof OrganizerDatabaseError) {
    return apiError(API_ERRORS.INTERNAL, 500, { error: error, context: 'booking-notes-create' });
  }
  return apiError(API_ERRORS.INTERNAL, 500, { error: error, context: 'booking-notes-create' });
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ bookingId: string }> },
) {
  try {
    const { bookingId } = await params;
    const body = await req.json();

    const noteSchema = createBookingNoteSchema(
      await getRequestTranslator('bookingNotes.validation'),
    );
    const validation = validateBody(noteSchema, body);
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
