import { NextResponse } from 'next/server';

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
