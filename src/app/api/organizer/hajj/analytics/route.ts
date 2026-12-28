import { NextResponse } from 'next/server';

import { hajjCallerOf, hajjErrorResponse, hajjJson } from '@/lib/helpers/hajj-dashboard-api';
import { getRequestTranslator } from '@/lib/i18n/server/translator';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { isRangeAcceptable } from '@/lib/services/hajj-analytics-dashboard/analytics-range';
import { getHajjAnalytics } from '@/lib/services/hajj-analytics-dashboard/hajj-analytics-service';

import type { Translate } from '@/lib/i18n/translate';
import type { NextRequest } from 'next/server';

// Card #687: the organiser's Hajj analytics. `from` and `to` are ISO moments (half-open range, at
// most 800 days); when left out the season's creation and "now" are used.

const HTTP_BAD_REQUEST = 400;

type ParsedMoment = { ok: true; value: Date | null } | { ok: false };

function parseMoment(raw: string | null): ParsedMoment {
  if (raw === null || raw === '') {
    return { ok: true, value: null };
  }
  const value = new Date(raw);
  return Number.isNaN(value.getTime()) ? { ok: false } : { ok: true, value };
}

function invalidPeriod(translate: Translate): NextResponse {
  return NextResponse.json(
    { error: translate('api.invalidPeriod') },
    { status: HTTP_BAD_REQUEST, headers: { 'Cache-Control': 'no-store' } },
  );
}

async function handleGet(request: NextRequest) {
  const translate = await getRequestTranslator('hajj');
  const params = request.nextUrl.searchParams;
  const from = parseMoment(params.get('from'));
  const to = parseMoment(params.get('to'));
  if (!from.ok || !to.ok || (from.value && to.value && !isRangeAcceptable(from.value, to.value))) {
    return invalidPeriod(translate);
  }
  try {
    const view = await getHajjAnalytics({
      ...hajjCallerOf(request),
      seasonSlug: params.get('season') || null,
      from: from.value,
      to: to.value,
    });
    return hajjJson(view);
  } catch (error: unknown) {
    return hajjErrorResponse(error, translate);
  }
}

export const GET = withFailedRequestLog('/api/organizer/hajj/analytics', handleGet);
