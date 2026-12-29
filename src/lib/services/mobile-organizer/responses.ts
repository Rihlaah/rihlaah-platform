import { NextResponse } from 'next/server';

import { isAppDisabled } from '@/lib/auth/app-disabled';
import { apiError } from '@/lib/helpers/api-error';
import { serverMessage } from '@/lib/i18n/server/server-messages';
import { getRequestTranslator } from '@/lib/i18n/server/translator';
import { OrgAccessError } from '@/lib/services/trip/trip-auth-guard';

import { MobileOrganizerError, type MobileOrganizerRefusal } from './errors';

const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;
const HTTP_INTERNAL_SERVER_ERROR = 500;

const REFUSAL_CODES: Record<MobileOrganizerRefusal, string> = {
  alreadyOrganizer: 'ALREADY_ORGANIZER',
  alreadyMobileOrganizer: 'ALREADY_MOBILE_ORGANIZER',
  duplicate: 'DUPLICATE_IN_ORGANIZATION',
  sharedAccess: 'SHARED_ACCESS',
  notFound: 'NOT_FOUND',
  appDisabled: 'APP_DISABLED',
  conflict: 'CONFLICT',
};

async function refusalResponse(refusal: MobileOrganizerRefusal): Promise<NextResponse> {
  const translate = await getRequestTranslator('organizerUsers.mobileOrganizers.errors');
  const status = refusal === 'notFound' ? HTTP_NOT_FOUND : HTTP_CONFLICT;
  return NextResponse.json({ code: REFUSAL_CODES[refusal], error: translate(refusal) }, { status });
}

/** Maps a thrown refusal or failure to a response; unknown errors are logged only. */
export async function mobileOrganizerErrorResponse(
  error: unknown,
  context: string,
): Promise<NextResponse> {
  if (error instanceof OrgAccessError) {
    return NextResponse.json({ error: error.publicMessage }, { status: error.status });
  }
  if (error instanceof MobileOrganizerError) {
    return refusalResponse(error.refusal);
  }
  if (isAppDisabled(error)) {
    return refusalResponse('appDisabled');
  }
  return apiError(await serverMessage('errors.internal'), HTTP_INTERNAL_SERVER_ERROR, {
    error,
    context,
  });
}

export async function invalidRequestResponse(): Promise<NextResponse> {
  const translate = await getRequestTranslator('organizerUsers.mobileOrganizers.errors');
  return NextResponse.json({ error: translate('invalidRequest') }, { status: 400 });
}
