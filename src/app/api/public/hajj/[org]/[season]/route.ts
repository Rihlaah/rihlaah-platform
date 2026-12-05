import { NextResponse } from 'next/server';

import { hajjApiError, hajjInternalError } from '@/lib/services/hajj-registration/hajj-api-responses';
import { toPublicSeasonConfig } from '@/lib/services/hajj-registration/public-season-config';
import { loadPublishedHajjSeason } from '@/lib/services/hajj-registration/public-season-gate';

import type { NextRequest } from 'next/server';

interface RouteContext {
  params: Promise<{ org: string; season: string }>;
}

// Card #683: the public configuration of a published Hajj season (no database ids).
export async function GET(_req: NextRequest, { params }: RouteContext) {
  try {
    const { org, season } = await params;
    const gate = await loadPublishedHajjSeason(org, season);
    if (!gate) {
      return hajjApiError('NOT_FOUND');
    }
    return NextResponse.json(toPublicSeasonConfig(gate), {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    return hajjInternalError('season config', error);
  }
}
