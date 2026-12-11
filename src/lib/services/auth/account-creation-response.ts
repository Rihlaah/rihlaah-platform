import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import {
  LimitReachedError,
  NoSubscriptionError,
} from '@/lib/services/organization/organizer-manage-service';
import { OrgAccessError } from '@/lib/services/trip/trip-auth-guard';

import { AccountRowConflictError } from './provisioned-login';

// Card #587: the answers of the server calls that add a person with a login.
// Nothing here depends on whether the address already had a login, and no
// backend or GoTrue text ever reaches the body.

const HTTP_CONFLICT = 409;
const HTTP_INTERNAL_SERVER_ERROR = 500;
export const ACCOUNT_CREATION_FAILED_MESSAGE =
  'Er is een fout opgetreden bij het toevoegen. Probeer het later opnieuw.';

function conflict(code: string, message: string): NextResponse {
  return NextResponse.json({ code, error: message }, { status: HTTP_CONFLICT });
}

function knownRefusal(error: unknown): NextResponse | null {
  if (error instanceof OrgAccessError) {
    return NextResponse.json({ error: error.publicMessage }, { status: error.status });
  }
  if (error instanceof AccountRowConflictError) {
    return conflict('DUPLICATE_IN_ORGANIZATION', error.publicMessage);
  }
  if (error instanceof LimitReachedError || error instanceof NoSubscriptionError) {
    return conflict('ORGANIZER_LIMIT_REACHED', error.reason);
  }
  return null;
}

/** Maps a thrown refusal or failure to a response; unknown errors are logged only. */
export function accountCreationErrorResponse(error: unknown, context: string): NextResponse {
  return (
    knownRefusal(error) ??
    apiError(ACCOUNT_CREATION_FAILED_MESSAGE, HTTP_INTERNAL_SERVER_ERROR, { error, context })
  );
}
