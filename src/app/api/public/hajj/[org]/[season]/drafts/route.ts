import { NextResponse } from 'next/server';

import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { createHajjDraft } from '@/lib/services/hajj-registration/draft-service';
import { hajjApiLanguage } from '@/lib/services/hajj-registration/hajj-api-language';
import {
  hajjApiError,
  hajjInternalError,
  refuseWhenHajjRateLimited,
} from '@/lib/services/hajj-registration/hajj-api-responses';
import { loadPublishedHajjSeason } from '@/lib/services/hajj-registration/public-season-gate';

import type { NextRequest } from 'next/server';

const DRAFTS_PER_WINDOW = 20;
const HTTP_CREATED = 201;

interface RouteContext {
  params: Promise<{ org: string; season: string }>;
}

// Card #683: a registration draft (the place the registration form's photos go). The body is `{}`.
async function handlePost(req: NextRequest, { params }: RouteContext) {
  const { org, season } = await params;
  const language = hajjApiLanguage(req, org);
  try {
    const rateLimited = await refuseWhenHajjRateLimited(req, language, {
      bucket: 'hajj-drafts',
      limit: DRAFTS_PER_WINDOW,
    });
    if (rateLimited) {
      return rateLimited;
    }
    const gate = await loadPublishedHajjSeason(org, season);
    if (!gate) {
      return hajjApiError('NOT_FOUND', language);
    }
    if (gate.registrationState !== 'open') {
      return hajjApiError('CLOSED', language);
    }
    const draft = await createHajjDraft(gate.season.id);
    return draft ? NextResponse.json(draft, { status: HTTP_CREATED }) : hajjApiError('INTERNAL', language);
  } catch (error) {
    return hajjInternalError('create draft', error, language);
  }
}

export const POST = withFailedRequestLog('/api/public/hajj/[org]/[season]/drafts', handlePost);
