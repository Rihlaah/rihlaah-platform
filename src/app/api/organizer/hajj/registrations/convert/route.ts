import { hajjCallerOf, hajjJson } from '@/lib/helpers/hajj-dashboard-api';
import { getRequestTranslator } from '@/lib/i18n/server/translator';
import { convertHajjRegistrations } from '@/lib/services/hajj-conversion/bulk-service';
import {
  hajjActionErrorResponse,
  readJsonBody,
} from '@/lib/services/hajj-registration-actions/responses';

import type { NextRequest } from 'next/server';

// The service stops starting conversions long before this.
export const maxDuration = 300;

/** Card #772: converts the registrations picked in the list. */
export async function POST(request: NextRequest) {
  const translate = await getRequestTranslator('hajj');
  try {
    const body = await readJsonBody(request);
    return hajjJson(await convertHajjRegistrations({ ...hajjCallerOf(request), body, translate }));
  } catch (error: unknown) {
    return hajjActionErrorResponse(error, translate);
  }
}
