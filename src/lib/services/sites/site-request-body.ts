import { siteValidationFailed, siteValidationFailedWith } from './site-api-errors';

import type { RequestBookingErrors } from '@/lib/services/booking/request-booking-errors';
import type { NextRequest, NextResponse } from 'next/server';
import type { z, ZodError } from 'zod';

// Card #756: a site route body is JSON that fits the endpoint's strict schema,
// or the route answers 400 VALIDATION_FAILED with the fields that are wrong.

export type ParsedBody<Data> =
  { ok: true; data: Data } | { ok: false; response: NextResponse; error?: ZodError };

async function readJson(req: NextRequest): Promise<{ ok: true; body: unknown } | { ok: false }> {
  try {
    return { ok: true, body: await req.json() };
  } catch {
    return { ok: false };
  }
}

export async function parseSiteBody<Schema extends z.ZodType>(
  req: NextRequest,
  schema: Schema,
  errors: RequestBookingErrors,
): Promise<ParsedBody<z.output<Schema>>> {
  const json = await readJson(req);
  if (!json.ok) {
    const details = [{ path: '', message: 'The body must be a JSON object' }];
    return { ok: false, response: siteValidationFailedWith(errors, details) };
  }
  return checkSiteInput(schema, json.body, errors);
}

/** The same refusal for input that did not arrive as JSON (the fields of a multipart form). */
export function checkSiteInput<Schema extends z.ZodType>(
  schema: Schema,
  input: unknown,
  errors: RequestBookingErrors,
): ParsedBody<z.output<Schema>> {
  const parsed = schema.safeParse(input);
  return parsed.success
    ? { ok: true, data: parsed.data }
    : { ok: false, response: siteValidationFailed(errors, parsed.error), error: parsed.error };
}
