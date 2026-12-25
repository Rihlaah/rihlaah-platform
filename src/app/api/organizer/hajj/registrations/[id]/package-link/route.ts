import { hajjCallerOf, hajjJson } from '@/lib/helpers/hajj-dashboard-api';
import { getRequestTranslator } from '@/lib/i18n/server/translator';
import { sendHajjPackageLink } from '@/lib/services/hajj-package-request/send-one';
import { hajjActionErrorResponse } from '@/lib/services/hajj-registration-actions/responses';

import type { NextRequest } from 'next/server';

interface RouteContext {
  params: Promise<{ id: string }>;
}

/** Card #769: mails this registration its personal link (again). */
export async function POST(request: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  try {
    await sendHajjPackageLink({ ...hajjCallerOf(request), registrationId: id });
    return hajjJson({ ok: true });
  } catch (error: unknown) {
    return hajjActionErrorResponse(error, await getRequestTranslator('hajj'));
  }
}
