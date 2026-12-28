import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { ensureBookingDomainsLoaded } from '@/lib/services/booking/booking-domain-loader';
import { hajjApiLanguage } from '@/lib/services/hajj-registration/hajj-api-language';
import {
  hajjApiError,
  hajjInternalError,
  readJsonBody,
  refuseWhenHajjRateLimited,
} from '@/lib/services/hajj-registration/hajj-api-responses';
import { buildHajjMailLinks } from '@/lib/services/hajj-registration/public-links';
import { loadPublishedHajjSeason } from '@/lib/services/hajj-registration/public-season-gate';
import { answerHajjRegistration } from '@/lib/services/hajj-registration/registration-request';

import type { NextRequest } from 'next/server';

const REGISTRATIONS_PER_WINDOW = 5;

interface RouteContext {
  params: Promise<{ org: string; season: string }>;
}

// Card #683: the short public Hajj pre-registration (guide step 1). 201 {registration_number} |
// 409 {code:'DUPLICATE'} | 422 {code:'CLOSED'|'INVALID'|'DRAFT_EXPIRED', fields?}.
async function handlePost(req: NextRequest, { params }: RouteContext) {
  const { org, season } = await params;
  const language = hajjApiLanguage(req, org);
  try {
    const rateLimited = await refuseWhenHajjRateLimited(req, language, {
      bucket: 'hajj-registrations',
      limit: REGISTRATIONS_PER_WINDOW,
    });
    if (rateLimited) {
      return rateLimited;
    }
    const gate = await loadPublishedHajjSeason(org, season);
    if (!gate) {
      return hajjApiError('NOT_FOUND', language);
    }
    const body = await readJsonBody(req);
    await ensureBookingDomainsLoaded();
    const linksFor = (registrationId: string) =>
      buildHajjMailLinks({
        headers: req.headers,
        orgSlug: gate.organization.slug,
        seasonSlug: gate.season.slug,
        registrationId,
      });
    const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host');
    return await answerHajjRegistration({ gate, body, language, host, linksFor });
  } catch (error) {
    return hajjInternalError('create registration', error, language);
  }
}

export const POST = withFailedRequestLog('/api/public/hajj/[org]/[season]/registrations', handlePost);
