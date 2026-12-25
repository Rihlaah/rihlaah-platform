import { hajjCallerOf, hajjJson } from '@/lib/helpers/hajj-dashboard-api';
import { getRequestTranslator } from '@/lib/i18n/server/translator';
import {
  countPackageRecipients,
  sendPackageBatch,
} from '@/lib/services/hajj-package-request/send-bulk';
import {
  hajjActionErrorResponse,
  readJsonBody,
} from '@/lib/services/hajj-registration-actions/responses';

import type { NextRequest } from 'next/server';

// One request sends one batch of mails, one after the other.
export const maxDuration = 60;

/** Card #769: how many registrations "Vraag om pakketgegevens" would mail. */
export async function GET(request: NextRequest) {
  try {
    const season = request.nextUrl.searchParams.get('season');
    const count = await countPackageRecipients({ ...hajjCallerOf(request), season });
    return hajjJson({ count });
  } catch (error: unknown) {
    return hajjActionErrorResponse(error, await getRequestTranslator('hajj'));
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await readJsonBody(request);
    return hajjJson(await sendPackageBatch({ ...hajjCallerOf(request), body }));
  } catch (error: unknown) {
    return hajjActionErrorResponse(error, await getRequestTranslator('hajj'));
  }
}
