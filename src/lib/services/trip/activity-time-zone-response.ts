import { NextResponse } from 'next/server';

import { INVALID_TIME_ZONE } from './activity-time-zone';

const HTTP_BAD_REQUEST = 400;

export function isInvalidTimeZoneError(error: unknown): boolean {
  return error instanceof Error && error.message === INVALID_TIME_ZONE;
}

/** 400 with the Dutch message the schedule forms show. */
export function invalidTimeZoneResponse(): NextResponse {
  return NextResponse.json(
    { error: 'Onbekende tijdzone.', code: INVALID_TIME_ZONE },
    { status: HTTP_BAD_REQUEST },
  );
}
