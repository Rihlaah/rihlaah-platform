import 'server-only';

import { NextResponse } from 'next/server';

import { serverMessage } from '@/lib/i18n/server/server-messages';

const HTTP_CONFLICT = 409;

/** What staff read when they add a person to a company whose app is disabled (card #819). */
export async function appDisabledResponse(): Promise<NextResponse> {
  const error = await serverMessage('errors.appDisabled');
  return NextResponse.json({ code: 'APP_DISABLED', error }, { status: HTTP_CONFLICT });
}
