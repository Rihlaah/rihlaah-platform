import 'server-only';

import { SecureDocumentError } from '@/lib/repositories/secure-document-repository';
import {
  submitPassportUpdate,
  type SubmitPassportUpdateResult,
} from '@/lib/services/pilgrim/passport-update-submit-service';
import {
  siteCodeResponse,
  type SiteOnlyCode,
  siteValidationFailedWith,
} from '@/lib/services/sites/site-api-errors';
import { siteJson } from '@/lib/services/sites/site-json';
import {
  sitePassportInsufficientSchema,
  sitePassportSubmitResponseSchema,
} from '@/lib/validations/sites-v1-passport-update-response.schema';

import type { PassportUpdateErrorCode } from '@/lib/repositories/passport/passport-update-token-repository';
import type { RequestBookingErrors } from '@/lib/services/booking/request-booking-errors';
import type { SitePassportSubmission } from '@/lib/validations/sites-v1-passport-update.schema';
import type { NextResponse } from 'next/server';

// Saves through the service of our own page and answers its refusals with the codes of the site API.

type Refusal = Extract<SubmitPassportUpdateResult, { ok: false }>;

const LINK_CODES: Partial<Record<PassportUpdateErrorCode, SiteOnlyCode>> = {
  TOKEN_NOT_FOUND: 'NOT_FOUND',
  TOKEN_REVOKED: 'LINK_REPLACED',
  TOKEN_ALREADY_USED: 'LINK_USED',
  TOKEN_EXPIRED: 'LINK_EXPIRED',
};

const FIELD_OF_CODE: Partial<Record<PassportUpdateErrorCode, string>> = {
  PASSPORT_NUMBER_REQUIRED: 'passport_number',
  PASSPORT_EXPIRY_REQUIRED: 'passport_expiry_date',
};

function stillInsufficient({ failingTrips = [], newLinkSent = false }: Refusal): NextResponse {
  const extra = sitePassportInsufficientSchema.parse({
    trips: failingTrips.map((trip) => ({
      name: trip.trip_name,
      required_until: trip.required_until,
    })),
    new_link_sent: newLinkSent,
  });
  return siteCodeResponse('PASSPORT_STILL_INSUFFICIENT', { extra });
}

function refusalResponse(refusal: Refusal, errors: RequestBookingErrors): NextResponse {
  if (refusal.code === 'PASSPORT_STILL_INSUFFICIENT') {
    return stillInsufficient(refusal);
  }
  const linkCode = LINK_CODES[refusal.code];
  if (linkCode) {
    return siteCodeResponse(linkCode);
  }
  const field = FIELD_OF_CODE[refusal.code];
  if (field) {
    return siteValidationFailedWith(errors, [{ path: field, message: 'Required' }]);
  }
  return errors.codeResponse('INTERNAL', {
    error: refusal.code,
    context: 'sites/passport-update/submit',
  });
}

/** The storage reads the file itself: content that is not what its type says is refused there. */
function isRefusedFile(error: unknown): boolean {
  return error instanceof SecureDocumentError && error.code === 'validation';
}

export async function submitSitePassport(
  submission: SitePassportSubmission,
  errors: RequestBookingErrors,
): Promise<NextResponse> {
  try {
    const result = await submitPassportUpdate({
      token: submission.token,
      passportNumber: submission.passport_number,
      passportExpiryDate: submission.passport_expiry_date,
      file: submission.file,
    });
    return result.ok
      ? siteJson(sitePassportSubmitResponseSchema, { status: 'updated' })
      : refusalResponse(result, errors);
  } catch (error) {
    if (!isRefusedFile(error)) {
      throw error;
    }
    const details = [{ path: 'file', message: 'The file cannot be used' }];
    return siteValidationFailedWith(errors, details);
  }
}
