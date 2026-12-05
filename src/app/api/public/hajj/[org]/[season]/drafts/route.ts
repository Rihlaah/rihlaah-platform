import { NextResponse } from 'next/server';

import { createHajjDraft } from '@/lib/services/hajj-registration/draft-service';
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
export async function POST(req: NextRequest, { params }: RouteContext) {
  try {
    const rateLimited = await refuseWhenHajjRateLimited(req, 'hajj-drafts', DRAFTS_PER_WINDOW);
    if (rateLimited) {
      return rateLimited;
    }
    const { org, season } = await params;
    const gate = await loadPublishedHajjSeason(org, season);
    if (!gate) {
      return hajjApiError('NOT_FOUND');
    }
    if (gate.registrationState !== 'open') {
      return hajjApiError('CLOSED');
    }
    const draft = await createHajjDraft(gate.season.id);
    return draft ? NextResponse.json(draft, { status: HTTP_CREATED }) : hajjApiError('INTERNAL');
  } catch (error) {
    return hajjInternalError('create draft', error);
  }
}
