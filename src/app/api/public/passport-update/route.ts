import { NextResponse } from 'next/server';

import { z } from 'zod';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { validateBody } from '@/lib/helpers/api-validation';
import { submitPassportUpdate } from '@/lib/services/pilgrim/passport-update-submit-service';
import { dateStringSchema } from '@/lib/validations/common.schema';

import type { PassportUpdateErrorCode } from '@/lib/repositories/passport/passport-update-token-repository';
import type { SubmitPassportUpdateResult } from '@/lib/services/pilgrim/passport-update-submit-service';
import type { NextRequest } from 'next/server';

/**
 * Public, session-less endpoint behind the tokenized
 * `/pelgrim/update-passport` page (card #250). The 48-hex token in the body is
 * the only credential; everything else is validated before the service runs.
 */

const TOKEN_PATTERN = /^[0-9a-f]{48}$/;
const MAX_PASSPORT_NUMBER_LENGTH = 50;
const ALLOWED_FILE_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
];
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;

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

const passportFileSchema = z
  .instanceof(File, { message: 'Kopie paspoort is verplicht' })
  .refine(
    (file) => file.size > 0 && file.size <= MAX_FILE_SIZE_BYTES,
    'Bestand is te groot. Maximum grootte is 10MB',
  )
  .refine(
    (file) => ALLOWED_FILE_TYPES.includes(file.type),
    'Alleen PDF en afbeeldingen zijn toegestaan',
  );

const passportUpdateSchema = z.object({
  token: z.string().regex(TOKEN_PATTERN, 'Ongeldige link'),
  passport_number: z
    .string()
    .trim()
    .min(1, 'Paspoortnummer is verplicht')
    .max(MAX_PASSPORT_NUMBER_LENGTH, 'Paspoortnummer is te lang'),
  passport_expiry_date: dateStringSchema,
  file: passportFileSchema,
});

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

export async function POST(req: NextRequest) {
  const formData = await readFormData(req);
  if (!formData) {
    return apiError(API_ERRORS.VALIDATION, HTTP_BAD_REQUEST);
  }

  const validation = validateBody(passportUpdateSchema, toPayload(formData));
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
