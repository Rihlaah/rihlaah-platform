import { NextResponse } from 'next/server';

import type { RequestBookingErrors } from '@/lib/services/booking/request-booking-errors';
import type { ZodError } from 'zod';

// Card #756: the codes only the site API answers. Their callers are the
// client website's servers, so the sentence is plain English; the stable
// `code` is what a site acts on. Every other code comes from the booking
// table (API_ERROR_CODES) in the language of the request.

const HTTP_BAD_REQUEST = 400;
const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;
const HTTP_GONE = 410;
const HTTP_UNPROCESSABLE = 422;
const HTTP_PAYLOAD_TOO_LARGE = 413;
const HTTP_PRECONDITION_REQUIRED = 428;
const HTTP_UNAVAILABLE = 503;

const SITE_ONLY_CODES = {
  SITE_KEY_INVALID: { status: HTTP_UNAUTHORIZED, message: 'The site key is missing or not valid.' },
  SITE_API_DISABLED: {
    status: HTTP_FORBIDDEN,
    message: 'The site API is not enabled for this site.',
  },
  NOT_FOUND: { status: HTTP_NOT_FOUND, message: 'Not found.' },
  LINK_USED: { status: HTTP_GONE, message: 'The link was used: the details are complete.' },
  LINK_EXPIRED: { status: HTTP_GONE, message: 'The link has expired.' },
  // Card #838: the passport-update page of a company's own website.
  LINK_REPLACED: { status: HTTP_GONE, message: 'The link was replaced by a newer link.' },
  PASSPORT_STILL_INSUFFICIENT: {
    status: HTTP_UNPROCESSABLE,
    message: 'The passport is not valid long enough for every trip.',
  },
  ATTACHMENT_TOO_LARGE: {
    status: HTTP_PAYLOAD_TOO_LARGE,
    message: 'The attachment is larger than 3 MB.',
  },
  MESSAGES_NOT_CONFIGURED: {
    status: HTTP_UNPROCESSABLE,
    message: 'The organisation has no email address to receive site messages.',
  },
  // Card #819: the account pages of a company's own app.
  VISITOR_IP_REQUIRED: {
    status: HTTP_BAD_REQUEST,
    message: 'X-Rihlaah-Visitor-IP with the IP address of the visitor is required.',
  },
  ACCOUNT_PAGES_UNAVAILABLE: {
    status: HTTP_FORBIDDEN,
    message: 'Account pages are not available for this site.',
  },
  INVALID_LINK: { status: HTTP_NOT_FOUND, message: 'The link is not valid.' },
  TOKEN_STILL_VALID: { status: HTTP_CONFLICT, message: 'The link still works.' },
  ALREADY_ACTIVATED: { status: HTTP_CONFLICT, message: 'The account is already active.' },
  CHANGE_NOT_POSSIBLE: { status: HTTP_CONFLICT, message: 'The address could not be changed.' },
  WEAK_PASSWORD: {
    status: HTTP_UNPROCESSABLE,
    message: 'The password does not meet the password rule.',
  },
  SAME_PASSWORD: { status: HTTP_UNPROCESSABLE, message: 'Choose a different password.' },
  CAPTCHA_REQUIRED: { status: HTTP_PRECONDITION_REQUIRED, message: 'A captcha is required.' },
  CAPTCHA_FAILED: { status: HTTP_PRECONDITION_REQUIRED, message: 'The captcha was not accepted.' },
  SERVICE_UNAVAILABLE: {
    status: HTTP_UNAVAILABLE,
    message: 'The service is not available. Try again later.',
  },
} as const;

export type SiteOnlyCode = keyof typeof SITE_ONLY_CODES;

export interface SiteCodeOptions {
  /** Replaces the sentence of the code. */
  message?: string;
  extra?: Record<string, unknown>;
}

export function siteCodeResponse(code: SiteOnlyCode, options: SiteCodeOptions = {}): NextResponse {
  const { status, message } = SITE_ONLY_CODES[code];
  const body = { ...options.extra, code, error: options.message ?? message };
  return NextResponse.json(body, { status });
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
