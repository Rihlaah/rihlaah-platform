import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import { isDocumentTooLargeError } from '@/lib/repositories/secure-document-repository';
import { OrgAccessError } from '@/lib/services/trip/trip-auth-guard';
import { UploadValidationError } from '@/lib/services/upload/file-upload-service';

const DOCUMENT_TOO_LARGE_MESSAGE = 'Bestand is te groot. Maximum grootte is 10MB';
const HTTP_BAD_REQUEST = 400;
const HTTP_PAYLOAD_TOO_LARGE = 413;
const HTTP_INTERNAL_SERVER_ERROR = 500;

export interface UploadFailure {
  /** The answer for a failure nobody expected (logged, generic 500). */
  genericMessage: string;
  context: string;
  /** The 413 answer; the route passes it in the language of the request. */
  tooLargeMessage: string;
}

/**
 * Maps the known failure modes of the document upload routes to a response:
 * org-guard rejections keep their own status and public message, a
 * rejected file (empty, wrong type or content) becomes a 400 with its message
 * (the services throw it in the language of the request, Dutch without a
 * language signal), an
 * encrypted-upload size rejection becomes a 413 (the encryption envelope puts
 * the Edge Function's ceiling slightly under the routes' own 10MB check), and
 * anything else stays a logged, generic 500.
 */
export function uploadFailureResponse(error: unknown, failure: UploadFailure): NextResponse {
  if (error instanceof OrgAccessError) {
    return NextResponse.json({ error: error.publicMessage }, { status: error.status });
  }
  if (error instanceof UploadValidationError) {
    return NextResponse.json({ error: error.message }, { status: HTTP_BAD_REQUEST });
  }
  if (isDocumentTooLargeError(error)) {
    return NextResponse.json(
      { error: failure.tooLargeMessage },
      { status: HTTP_PAYLOAD_TOO_LARGE },
    );
  }
  return apiError(failure.genericMessage, HTTP_INTERNAL_SERVER_ERROR, {
    error,
    context: failure.context,
  });
}

/** The same mapping with the Dutch size message, for callers without a request language. */
export function uploadErrorResponse(
  error: unknown,
  genericMessage: string,
  context: string,
): NextResponse {
  return uploadFailureResponse(error, {
    genericMessage,
    context,
    tooLargeMessage: DOCUMENT_TOO_LARGE_MESSAGE,
  });
}
