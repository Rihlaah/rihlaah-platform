import { NextResponse } from 'next/server';

import { z } from 'zod';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { validateBodyInRequestLanguage } from '@/lib/helpers/api-validation';
import { getRequestTranslator } from '@/lib/i18n/server/translator';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { submitPassportUpdate } from '@/lib/services/pilgrim/passport-update-submit-service';
import { hasPassportCopySize, hasPassportCopyType } from '@/lib/validations/passport-copy-file';

import type { Translate } from '@/lib/i18n/translate';
import type { PassportUpdateErrorCode } from '@/lib/repositories/passport/passport-update-token-repository';
import type { SubmitPassportUpdateResult } from '@/lib/services/pilgrim/passport-update-submit-service';
import type { NextRequest } from 'next/server';

/**
 * Public, session-less endpoint behind the tokenized
 * `/pelgrim/update-passport` page (card #250). The 48-hex token in the body is
 * the only credential; everything else is validated before the service runs.
 */

const TOKEN_PATTERN = /^[0-9a-f]{48}$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MAX_PASSPORT_NUMBER_LENGTH = 50;

const HTTP_BAD_REQUEST = 400;
const HTTP_INTERNAL = 500;

const STATUS_BY_CODE: Record<PassportUpdateErrorCode, number> = {
  PASSPORT_STILL_INSUFFICIENT: 422,
  TOKEN_NOT_FOUND: 404,
  TOKEN_REVOKED: 410,
  TOKEN_ALREADY_USED: 410,
  TOKEN_EXPIRED: 410,
  PASSPORT_NUMBER_REQUIRED: HTTP_BAD_REQUEST,
  PASSPORT_EXPIRY_REQUIRED: HTTP_BAD_REQUEST,
  UNKNOWN: HTTP_INTERNAL,
};

// Card #703: the refusal sentences come from the catalog, so the schema is built
// per request with the request translator (Dutch = the sentences of before).
function createPassportFileSchema(translate: Translate) {
  return z
    .instanceof(File, { message: translate('public.passportUpdate.api.fileRequired') })
    .refine(hasPassportCopySize, translate('pilgrims.messages.documentTooLarge'))
    .refine(hasPassportCopyType, translate('public.completeProfile.api.fileTypeNotAllowed'));
}

function createPassportUpdateSchema(translate: Translate) {
  return z.object({
    token: z.string().regex(TOKEN_PATTERN, translate('public.passportUpdate.api.invalidLink')),
    passport_number: z
      .string()
      .trim()
      .min(1, translate('public.passportUpdate.api.numberRequired'))
      .max(MAX_PASSPORT_NUMBER_LENGTH, translate('public.passportUpdate.api.numberTooLong')),
    passport_expiry_date: z
      .string()
      .regex(DATE_PATTERN, translate('public.passportUpdate.api.invalidDate')),
    file: createPassportFileSchema(translate),
  });
}

type SubmitFailure = Extract<SubmitPassportUpdateResult, { ok: false }>;

async function readFormData(req: NextRequest): Promise<FormData | null> {
  try {
    return await req.formData();
  } catch {
    return null;
  }
}

function toPayload(formData: FormData): Record<string, unknown> {
  return {
    token: formData.get('token'),
    passport_number: formData.get('passport_number'),
    passport_expiry_date: formData.get('passport_expiry_date'),
    file: formData.get('file'),
  };
}

function toFailureResponse(result: SubmitFailure): NextResponse {
  const status = STATUS_BY_CODE[result.code];

  if (status === HTTP_INTERNAL) {
    return apiError(API_ERRORS.INTERNAL, HTTP_INTERNAL, {
      error: result.code,
      context: 'passport-update',
    });
  }

  if (result.code === 'PASSPORT_STILL_INSUFFICIENT') {
    return NextResponse.json(
      {
        error: result.code,
        failingTrips: result.failingTrips ?? [],
        newLinkSent: result.newLinkSent ?? false,
      },
      { status },
    );
  }

  return NextResponse.json({ error: result.code }, { status });
}

async function handlePost(req: NextRequest) {
  const formData = await readFormData(req);
  if (!formData) {
    return apiError(API_ERRORS.VALIDATION, HTTP_BAD_REQUEST);
  }

  // Card #703: the refusal of a body is in the language of the request.
  const validation = await validateBodyInRequestLanguage(
    createPassportUpdateSchema(await getRequestTranslator()),
    toPayload(formData),
  );
  if (!validation.success) {
    return validation.response;
  }

  try {
    const result = await submitPassportUpdate({
      token: validation.data.token,
      passportNumber: validation.data.passport_number,
      passportExpiryDate: validation.data.passport_expiry_date,
      file: validation.data.file,
    });

    return result.ok ? NextResponse.json({ ok: true }) : toFailureResponse(result);
  } catch (error) {
    return apiError(API_ERRORS.INTERNAL, HTTP_INTERNAL, { error, context: 'passport-update' });
  }
}

export const POST = withFailedRequestLog('/api/public/passport-update', handlePost);
