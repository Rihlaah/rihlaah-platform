import { hajjCallerOf, hajjJson } from '@/lib/helpers/hajj-dashboard-api';
import { getRequestTranslator } from '@/lib/i18n/server/translator';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { hajjSeasonErrorResponse } from '@/lib/services/hajj-seasons/hajj-season-http';
import { unpublishHajjSeason } from '@/lib/services/hajj-seasons/hajj-season-service';

import type { NextRequest } from 'next/server';

interface RouteContext {
  params: Promise<{ id: string }>;
}

async function handlePost(request: NextRequest, { params }: RouteContext) {
  const translate = await getRequestTranslator('hajj');
  try {
    const { id } = await params;
    const season = await unpublishHajjSeason({ ...hajjCallerOf(request), seasonId: id });
    return hajjJson({ season });
  } catch (error: unknown) {
    return hajjSeasonErrorResponse(error, translate);
  }
}

export const POST = withFailedRequestLog('/api/organizer/hajj/seasons/[id]/unpublish', handlePost);
