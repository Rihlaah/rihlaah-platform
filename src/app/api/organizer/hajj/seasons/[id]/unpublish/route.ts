import { hajjCallerOf, hajjJson } from '@/lib/helpers/hajj-dashboard-api';
import { hajjSeasonErrorResponse } from '@/lib/services/hajj-seasons/hajj-season-http';
import { unpublishHajjSeason } from '@/lib/services/hajj-seasons/hajj-season-service';

import type { NextRequest } from 'next/server';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(request: NextRequest, { params }: RouteContext) {
  try {
    const { id } = await params;
    const season = await unpublishHajjSeason({ ...hajjCallerOf(request), seasonId: id });
    return hajjJson({ season });
  } catch (error: unknown) {
    return hajjSeasonErrorResponse(error);
  }
}
