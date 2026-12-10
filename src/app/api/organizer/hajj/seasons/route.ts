import { NextResponse } from 'next/server';

import { hajjCallerOf, hajjJson } from '@/lib/helpers/hajj-dashboard-api';
import {
  hajjSeasonErrorResponse,
  readJsonBody,
} from '@/lib/services/hajj-seasons/hajj-season-http';
import { createHajjSeason, listHajjSeasons } from '@/lib/services/hajj-seasons/hajj-season-service';

import type { NextRequest } from 'next/server';

// Card #683: the seasons of the organisation of the session. The organisation is never read from
// the body or the URL.

const HTTP_CREATED = 201;

export async function GET(request: NextRequest) {
  try {
    return hajjJson({ seasons: await listHajjSeasons(hajjCallerOf(request)) });
  } catch (error: unknown) {
    return hajjSeasonErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const season = await createHajjSeason({
      ...hajjCallerOf(request),
      input: await readJsonBody(request),
    });
    return NextResponse.json(
      { season },
      { status: HTTP_CREATED, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error: unknown) {
    return hajjSeasonErrorResponse(error);
  }
}
