import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import {
  hajjApiError,
  hajjInternalError,
  readJsonBody,
} from '@/lib/services/hajj-registration/hajj-api-responses';
import { isHoneypotFilled } from '@/lib/services/hajj-registration/honeypot';
import {
  loadPublishedHajjSeasonOfOrganization,
  type PublicHajjApiSeason,
} from '@/lib/services/hajj-registration/public-season-gate';
import { answerHajjRegistration } from '@/lib/services/hajj-registration/registration-request';
import { siteValidationFailedWith } from '@/lib/services/sites/site-api-errors';
import { draftIdOfBody, isDraftOfSeason } from '@/lib/services/sites/site-hajj-draft';
import { siteHajjLanguage } from '@/lib/services/sites/site-hajj-language';
import {
  SITE_BASE_URL_REFUSED,
  siteHajjMailLinks,
  siteHajjPageOfBody,
} from '@/lib/services/sites/site-hajj-page';
import { refuseWhenSiteRateLimited, SITE_RATE_LIMITS } from '@/lib/services/sites/site-rate-limit';
import { withSiteAuth } from '@/lib/services/sites/with-site-auth';

import type { SiteRequestContext } from '@/lib/services/sites/site-request-context';
import type { NextResponse } from 'next/server';

// A draft of another season (or organization) reads as unknown. A bot that filled the honeypot
// still gets the public route's fake success, whatever draft it sent.
async function isForeignDraft(gate: PublicHajjApiSeason, registration: unknown): Promise<boolean> {
  const draftId = draftIdOfBody(registration);
  if (draftId === undefined || draftId === null || isHoneypotFilled(registration)) {
    return false;
  }
  return !(await isDraftOfSeason({ draftId, seasonId: gate.season.id }));
}

async function registerForSite(
  context: SiteRequestContext,
  gate: PublicHajjApiSeason,
  { body, host }: { body: unknown; host: string | null },
): Promise<NextResponse> {
  const language = siteHajjLanguage(context.errors.locale);
  const { page, rest: registration } = siteHajjPageOfBody({
    body,
    baseUrls: context.site.baseUrls,
    seasonSlug: gate.season.slug,
  });
  if (!page) {
    return siteValidationFailedWith(context.errors, SITE_BASE_URL_REFUSED);
  }
  if (await isForeignDraft(gate, registration)) {
    return hajjApiError('NOT_FOUND', language);
  }
  const linksFor = (registrationId: string) => siteHajjMailLinks(page, gate, registrationId);
  return answerHajjRegistration({ gate, body: registration, language, host, linksFor });
}

// Card #756: POST /api/sites/v1/hajj/seasons/{seasonSlug}/registrations — the public Hajj
// pre-registration (same body, honeypot `website` included) plus an optional `base_url`: the
// season page on the client site that the confirmation mail links to.
export const POST = withFailedRequestLog(
  '/api/sites/v1/hajj/seasons/[seasonSlug]/registrations',
  withSiteAuth<{ seasonSlug: string }>(async (req, context, { seasonSlug }) => {
    const language = siteHajjLanguage(context.errors.locale);
    const limited = await refuseWhenSiteRateLimited(
      req,
      context,
      SITE_RATE_LIMITS.hajjRegistrations,
    );
    if (limited) {
      return limited;
    }
    try {
      const gate = await loadPublishedHajjSeasonOfOrganization(
        context.site.organizationId,
        seasonSlug,
      );
      if (!gate) {
        return await hajjApiError('NOT_FOUND', language);
      }
      const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host');
      return await registerForSite(context, gate, { body: await readJsonBody(req), host });
    } catch (error) {
      return hajjInternalError('site create registration', error, language);
    }
  }),
);
