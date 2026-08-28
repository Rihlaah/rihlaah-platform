import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import { isDocumentTooLargeError } from '@/lib/repositories/secure-document-repository';
import { OrgAccessError } from '@/lib/services/trip/trip-auth-guard';

const HTTP_PAYLOAD_TOO_LARGE = 413;
const HTTP_INTERNAL_SERVER_ERROR = 500;

/**
 * Maps the known failure modes of the document upload routes to a response:
 * org-guard rejections keep their own status and public message, an
 * encrypted-upload size rejection becomes a 413 (the encryption envelope puts
 * the Edge Function's ceiling slightly under the routes' own 10MB check), and
 * anything else stays a logged, generic 500.
 */
export function uploadErrorResponse(
  error: unknown,
  genericMessage: string,
  context: string,
): NextResponse {
  if (error instanceof OrgAccessError) {
    return NextResponse.json({ error: error.publicMessage }, { status: error.status });
  }
  if (isDocumentTooLargeError(error)) {
    return NextResponse.json(
      { error: 'Bestand is te groot. Maximum grootte is 10MB' },
      { status: HTTP_PAYLOAD_TOO_LARGE },
    );
  }
  return apiError(genericMessage, HTTP_INTERNAL_SERVER_ERROR, { error, context });
}
