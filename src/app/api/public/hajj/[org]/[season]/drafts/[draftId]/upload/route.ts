import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { parseHajjDraftUpload, storeHajjDraftUpload } from '@/lib/services/hajj-registration/draft-upload-request';
import { hajjApiLanguage } from '@/lib/services/hajj-registration/hajj-api-language';
import {
  hajjApiError,
  hajjInternalError,
  refuseWhenHajjRateLimited,
} from '@/lib/services/hajj-registration/hajj-api-responses';
import { loadPublishedHajjSeason } from '@/lib/services/hajj-registration/public-season-gate';

import type { NextRequest } from 'next/server';

const UPLOADS_PER_WINDOW = 60;

interface RouteContext {
  params: Promise<{ org: string; season: string; draftId: string }>;
}

// Card #683: one Nusuk-ready photo of the main booker into the caller's own draft (form field
// draft_token, or the header x-draft-token).
async function handlePost(req: NextRequest, { params }: RouteContext) {
  const { org, season, draftId } = await params;
  const language = hajjApiLanguage(req, org);
  try {
    const rateLimited = await refuseWhenHajjRateLimited(req, language, {
      bucket: 'hajj-upload',
      limit: UPLOADS_PER_WINDOW,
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
    const input = await parseHajjDraftUpload(req, draftId, gate);
    return input ? await storeHajjDraftUpload(gate, input, language) : hajjApiError('INVALID', language);
  } catch (error) {
    return hajjInternalError('draft upload', error, language);
  }
}

export const POST = withFailedRequestLog('/api/public/hajj/[org]/[season]/drafts/[draftId]/upload', handlePost);
