import { NextResponse } from 'next/server';

import type { RequestBookingErrors } from '@/lib/services/booking/request-booking-errors';
import type { ZodError } from 'zod';

// Card #756: the codes only the site API answers. Their callers are the
// client website's servers, so the sentence is plain English; the stable
// `code` is what a site acts on. Every other code comes from the booking
// table (API_ERROR_CODES) in the language of the request.

const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;
const HTTP_GONE = 410;
const HTTP_UNPROCESSABLE = 422;
const HTTP_PAYLOAD_TOO_LARGE = 413;

const SITE_ONLY_CODES = {
  SITE_KEY_INVALID: { status: HTTP_UNAUTHORIZED, message: 'The site key is missing or not valid.' },
  SITE_API_DISABLED: {
    status: HTTP_FORBIDDEN,
    message: 'The site API is not enabled for this site.',
  },
  NOT_FOUND: { status: HTTP_NOT_FOUND, message: 'Not found.' },
  LINK_USED: { status: HTTP_GONE, message: 'The link was used: the details are complete.' },
  LINK_EXPIRED: { status: HTTP_GONE, message: 'The link has expired.' },
  ATTACHMENT_TOO_LARGE: {
    status: HTTP_PAYLOAD_TOO_LARGE,
    message: 'The attachment is larger than 3 MB.',
  },
  MESSAGES_NOT_CONFIGURED: {
    status: HTTP_UNPROCESSABLE,
    message: 'The organisation has no email address to receive site messages.',
  },
} as const;

export type SiteOnlyCode = keyof typeof SITE_ONLY_CODES;

export function siteCodeResponse(code: SiteOnlyCode): NextResponse {
  const entry = SITE_ONLY_CODES[code];
  return NextResponse.json({ code, error: entry.message }, { status: entry.status });
}

export interface ValidationDetail {
  path: string;
  message: string;
}

export function validationDetailsOf(error: ZodError): ValidationDetail[] {
  return error.issues.map((issue) => ({
    path: issue.path.map(String).join('.'),
    message: issue.message,
  }));
}

/** 400 VALIDATION_FAILED in the request language, with one entry per invalid field. */
export function siteValidationFailedWith(
  errors: RequestBookingErrors,
  details: ValidationDetail[],
): NextResponse {
  return errors.codeResponse('VALIDATION_FAILED', { extra: { details } });
}

export function siteValidationFailed(errors: RequestBookingErrors, error: ZodError): NextResponse {
  return siteValidationFailedWith(errors, validationDetailsOf(error));
}
