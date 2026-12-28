import 'server-only';

import { hasLoadTestBypass } from '@/lib/helpers/loadtest-bypass';
import { consumeSharedRateLimit } from '@/lib/helpers/shared-rate-limit';
import {
  getBookingErrorsInLocale,
  type RequestBookingErrors,
} from '@/lib/services/booking/request-booking-errors';

import { siteCodeResponse } from './site-api-errors';
import { withAppLinks } from './site-app-links';
import { authenticateSiteKey, recordSiteKeyUse, type SiteAuthOutcome } from './site-auth';
import { siteRequestLocale } from './site-request-locale';
import { visitorIdentityOf } from './site-visitor';

import type { SiteRequestContext } from './site-request-context';
import type { NextRequest, NextResponse } from 'next/server';

// Card #756 (CONTRACT §3-4): the ONLY way a site route gets its context. It
// answers 401 SITE_KEY_INVALID (rate-limited per caller IP), 403
// SITE_API_DISABLED, or runs the handler with the key's site. No cookie is
// read or set, and every answer is marked uncacheable.

export type SiteRouteHandler<Params> = (
  req: NextRequest,
  context: SiteRequestContext,
  params: Params,
) => Promise<NextResponse>;

interface RouteSegment<Params> {
  params: Promise<Params>;
}

const AUTH_FAIL_BUCKET = 'sites-auth-fail';
const AUTH_FAIL_LIMIT = 30;
const AUTH_FAIL_WINDOW_MINUTES = 15;
const SECONDS_PER_MINUTE = 60;
const AUTH_FAIL_WINDOW_SECONDS = AUTH_FAIL_WINDOW_MINUTES * SECONDS_PER_MINUTE;

function callerIpOf(req: NextRequest): string {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
}

function errorsForAcceptLanguage(req: NextRequest): Promise<RequestBookingErrors> {
  const acceptLanguage = req.headers.get('accept-language');
  return getBookingErrorsInLocale(siteRequestLocale({ acceptLanguage, organizationDefault: null }));
}

async function refuseInvalidKey(req: NextRequest): Promise<NextResponse> {
  if (!hasLoadTestBypass(req.headers)) {
    const decision = await consumeSharedRateLimit({
      bucket: AUTH_FAIL_BUCKET,
      clientIp: callerIpOf(req),
      limit: AUTH_FAIL_LIMIT,
      windowSeconds: AUTH_FAIL_WINDOW_SECONDS,
    });
    if (!decision.allowed) {
      return (await errorsForAcceptLanguage(req)).rateLimited(decision.retryAfterSeconds);
    }
  }
  return siteCodeResponse('SITE_KEY_INVALID');
}

async function refuse(
  req: NextRequest,
  outcome: Exclude<SiteAuthOutcome, { kind: 'ok' }>,
): Promise<NextResponse> {
  if (outcome.kind === 'invalid') {
    return refuseInvalidKey(req);
  }
  if (outcome.kind === 'disabled') {
    return siteCodeResponse('SITE_API_DISABLED');
  }
  return (await errorsForAcceptLanguage(req)).codeResponse('INTERNAL');
}

async function contextOf(
  req: NextRequest,
  outcome: Extract<SiteAuthOutcome, { kind: 'ok' }>,
): Promise<SiteRequestContext> {
  const locale = siteRequestLocale({
    acceptLanguage: req.headers.get('accept-language'),
    organizationDefault: outcome.organizationDefaultLocale,
  });
  return {
    site: outcome.site,
    keyId: outcome.keyId,
    errors: await getBookingErrorsInLocale(locale),
    visitorIdentity: visitorIdentityOf(req.headers, outcome.site.siteId),
  };
}

async function runAuthorized<Params>(
  req: NextRequest,
  segment: RouteSegment<Params>,
  handler: SiteRouteHandler<Params>,
): Promise<NextResponse> {
  const outcome = await authenticateSiteKey(req.headers.get('authorization'));
  if (outcome.kind !== 'ok') {
    return refuse(req, outcome);
  }
  await recordSiteKeyUse(outcome);
  const context = await contextOf(req, outcome);
  try {
    const response = await handler(req, context, await segment.params);
    return await withAppLinks(response, outcome.site.organizationId);
  } catch (error) {
    return context.errors.codeResponse('INTERNAL', { error, context: 'sites/v1' });
  }
}

async function runGuarded<Params>(
  req: NextRequest,
  segment: RouteSegment<Params>,
  handler: SiteRouteHandler<Params>,
): Promise<NextResponse> {
  try {
    return await runAuthorized(req, segment, handler);
  } catch (error) {
    return (await errorsForAcceptLanguage(req)).codeResponse('INTERNAL', {
      error,
      context: 'sites/v1/auth',
    });
  }
}

export function withSiteAuth<Params = Record<string, never>>(
  handler: SiteRouteHandler<Params>,
): (req: NextRequest, segment: RouteSegment<Params>) => Promise<NextResponse> {
  return async (req, segment) => {
    const response = await runGuarded(req, segment, handler);
    response.headers.set('Cache-Control', 'no-store');
    return response;
  };
}
