import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import { serverMessage } from '@/lib/i18n/server/server-messages';
import { getRequestTranslator } from '@/lib/i18n/server/translator';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import {
  isOrganizerOfOrganization,
  sendOrganizerActivation,
} from '@/lib/services/auth/organizer-activation-service';
import { assertOrganizerSession, OrgAccessError } from '@/lib/services/trip/trip-auth-guard';

import type { NextRequest } from 'next/server';

const HTTP_BAD_GATEWAY = 502;

async function handlePost(request: NextRequest) {
  try {
    const caller = await assertOrganizerSession();

    const translate = await getRequestTranslator('auth.organizerActivation');
    const { email, firstName } = await request.json();

    if (!email) {
      return NextResponse.json({ error: await serverMessage('required.email') }, { status: 400 });
    }

    if (!(await isOrganizerOfOrganization(email, caller.organizationId))) {
      return NextResponse.json(
        { code: 'FORBIDDEN', error: translate('forbidden') },
        { status: 403 },
      );
    }

    const result = await sendOrganizerActivation(email, firstName, caller.organizationId);

    if (!result.success) {
      console.error('[send-organizer-activation] failed:', result.error);
      return NextResponse.json(
        { code: 'ACTIVATION_MAIL_FAILED', error: translate('mailFailed') },
        { status: HTTP_BAD_GATEWAY },
      );
    }

    return NextResponse.json({
      success: true,
      message: await serverMessage('messages.activationEmailSent'),
    });
  } catch (error) {
    if (error instanceof OrgAccessError) {
      return NextResponse.json({ error: error.publicMessage }, { status: error.status });
    }
    return apiError(await serverMessage('errors.internal'), 500, {
      error: error,
      context: 'send-organizer-activation',
    });
  }
}

export const POST = withFailedRequestLog('/api/auth/send-organizer-activation', handlePost);
