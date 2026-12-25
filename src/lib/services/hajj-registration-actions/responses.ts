import { NextResponse } from 'next/server';

import { hajjErrorResponse } from '@/lib/helpers/hajj-dashboard-api';

import { HajjRegistrationActionError } from './action-error';
import { HAJJ_REFUSALS, type HajjRefusalCode } from './refusals';

import type { Translate } from '@/lib/i18n/translate';

// Card #770: the answers of the organiser actions. A refusal carries the database code, so the page
// can put the message at the right field, and a sentence in the language of the request
// (`translate` reads the root of `hajj`). Never cached.

export function refusalResponse(
  code: HajjRefusalCode,
  translate: Translate,
  fields?: string[],
): NextResponse {
  const refusal = HAJJ_REFUSALS[code];
  return NextResponse.json(
    { code, error: translate(`dashboard.api.${refusal.messageKey}`), fields },
    { status: refusal.status, headers: { 'Cache-Control': 'no-store' } },
  );
}

export async function hajjActionErrorResponse(
  error: unknown,
  translate: Translate,
): Promise<NextResponse> {
  if (error instanceof HajjRegistrationActionError) {
    return refusalResponse(error.code, translate, error.fields);
  }
  return hajjErrorResponse(error, translate);
}

/** The JSON body of a request; null when there is none or it is not JSON. */
export async function readJsonBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}
