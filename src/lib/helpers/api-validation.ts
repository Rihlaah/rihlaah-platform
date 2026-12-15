import { NextResponse } from 'next/server';

import { translatePilgrimMessage } from '@/lib/i18n/pilgrim-messages';
import { localizePilgrimActionMessage } from '@/lib/i18n/server/pilgrim-action-messages';
import { serverMessage } from '@/lib/i18n/server/server-messages';
import { getRequestTranslator } from '@/lib/i18n/server/translator';

import type { z } from 'zod';

type ValidationSuccess<T> = { success: true; data: T };
type ValidationFailure = { success: false; response: NextResponse };
type ValidationResult<T> = ValidationSuccess<T> | ValidationFailure;

export function validateBody<T extends z.ZodType>(
  schema: T,
  body: unknown,
): ValidationResult<z.infer<T>> {
  const result = schema.safeParse(body);

  if (!result.success) {
    const fieldErrors = result.error.flatten().fieldErrors;

    return {
      success: false,
      response: NextResponse.json(
        { error: 'Invalid request data', details: fieldErrors },
        { status: 400 },
      ),
    };
  }

  return { success: true, data: result.data };
}

export function validateQueryParams<T extends z.ZodType>(
  schema: T,
  params: unknown,
): ValidationResult<z.infer<T>> {
  return validateBody(schema, params);
}

/**
 * validateBody for the dashboard routes: the refusal is in the language of the
 * request (Dutch without a language signal). A field message that is one of the
 * known pilgrim messages is translated as well; the validation rules are the same.
 */
export async function validateBodyInRequestLanguage<T extends z.ZodType>(
  schema: T,
  body: unknown,
): Promise<ValidationResult<z.infer<T>>> {
  const result = schema.safeParse(body);
  if (result.success) {
    return { success: true, data: result.data };
  }
  const translateMessage = await getRequestTranslator('pilgrims.messages');
  const details: Record<string, string[]> = {};
  for (const [field, messages] of Object.entries(result.error.flatten().fieldErrors)) {
    details[field] = await Promise.all(
      (messages as string[]).map((message) =>
        localizePilgrimActionMessage(translatePilgrimMessage(message, translateMessage)),
      ),
    );
  }
  return {
    success: false,
    response: NextResponse.json(
      { error: await serverMessage('errors.invalidRequestData'), details },
      { status: 400 },
    ),
  };
}
