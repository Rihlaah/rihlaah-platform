import 'server-only';

import { type NextRequest, NextResponse } from 'next/server';

import { translateNusukMessage } from '@/lib/hajj-photo/nusuk-messages';
import { alertWhenSiteRouteFailed } from '@/lib/services/sites/site-alert';
import { siteCodeResponse, siteValidationFailedWith } from '@/lib/services/sites/site-api-errors';
import { siteHajjLanguage } from '@/lib/services/sites/site-hajj-language';
import { siteJson } from '@/lib/services/sites/site-json';
import {
  refuseWhenSiteRateLimited,
  type SiteRateLimitRule,
} from '@/lib/services/sites/site-rate-limit';
import { withSiteAuth } from '@/lib/services/sites/with-site-auth';

import type { HajjPackageScope } from './package-access';
import type { HajjPackageOutcome, HajjPackageRefusal } from './package-outcome';
import type { ParsedBody } from '@/lib/services/sites/site-request-body';
import type { SiteRequestContext } from '@/lib/services/sites/site-request-context';
import type { z } from 'zod';

// Card #768: the steps of every /api/sites/v1/hajj/package route: site key, rate limit, body,
// service (scoped to the key's organization), answer. The token is in the body, never in an
// address, and the request is never logged.

const HTTP_CONFLICT = 409;

async function refusalMessage(
  refusal: HajjPackageRefusal,
  context: SiteRequestContext,
): Promise<string> {
  const translate = await siteHajjLanguage(context.errors.locale).translator();
  return refusal.nusukMessage
    ? translateNusukMessage(refusal.nusukMessage, translate)
    : translate(`package.api.${refusal.reason}`);
}

async function refusalAnswer(
  refusal: HajjPackageRefusal,
  context: SiteRequestContext,
): Promise<NextResponse> {
  if (refusal.code === 'NOT_FOUND') {
    return siteCodeResponse('NOT_FOUND');
  }
  if (refusal.code === 'INTERNAL') {
    return context.errors.codeResponse('INTERNAL');
  }
  const message = await refusalMessage(refusal, context);
  const details = [{ path: refusal.field ?? '', message }];
  if (refusal.code === 'INVALID') {
    return siteValidationFailedWith(context.errors, details);
  }
  return NextResponse.json(
    { code: refusal.code, error: message, ...(refusal.field ? { details } : {}) },
    { status: HTTP_CONFLICT },
  );
}

interface SitePackageRoute<Data, Schema extends z.ZodType> {
  name: 'open' | 'report' | 'save' | 'no-package' | 'upload';
  rateLimit: SiteRateLimitRule;
  parse: (req: NextRequest, context: SiteRequestContext) => Promise<ParsedBody<Data>>;
  run: (data: Data, scope: HajjPackageScope) => Promise<HajjPackageOutcome<z.input<Schema>>>;
  response: Schema;
}

async function answer<Data, Schema extends z.ZodType>(
  route: SitePackageRoute<Data, Schema>,
  data: Data,
  context: SiteRequestContext,
): Promise<NextResponse> {
  try {
    const outcome = await route.run(data, { organizationId: context.site.organizationId });
    return outcome.ok
      ? siteJson(route.response, outcome.value)
      : await refusalAnswer(outcome.refusal, context);
  } catch (error) {
    return context.errors.mapError(error, `sites/hajj-package/${route.name}`);
  }
}

export function sitePackageRoute<Data, Schema extends z.ZodType>(
  route: SitePackageRoute<Data, Schema>,
) {
  return withSiteAuth(async (req, context) => {
    const limited = await refuseWhenSiteRateLimited(req, context, route.rateLimit);
    if (limited) {
      return limited;
    }
    const body = await route.parse(req, context);
    if (!body.ok) {
      return body.response;
    }
    return alertWhenSiteRouteFailed(await answer(route, body.data, context), {
      eventKey: `api.sites.hajj-package.${route.name}.unhandled`,
      title: `Unhandled error in hajj/package/${route.name} of the site API`,
      siteId: context.site.siteId,
    });
  });
}
