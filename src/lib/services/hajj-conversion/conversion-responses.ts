import { NextResponse } from 'next/server';

import { hajjActionErrorResponse } from '@/lib/services/hajj-registration-actions/responses';

import { HajjConversionIncompleteError } from './conversion-errors';

import type { Translate } from '@/lib/i18n/translate';

/** Card #772: like the other organiser actions, plus the list of what is missing. */
export async function hajjConversionErrorResponse(
  error: unknown,
  translate: Translate,
): Promise<NextResponse> {
  const response = await hajjActionErrorResponse(error, translate);
  if (!(error instanceof HajjConversionIncompleteError)) {
    return response;
  }
  const body = (await response.json()) as object;
  return NextResponse.json(
    { ...body, missing: error.missing },
    { status: response.status, headers: response.headers },
  );
}
