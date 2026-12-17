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
import { resolveSiteHajjPage, siteHajjMailLinks } from '@/lib/services/sites/site-hajj-page';
import { refuseWhenSiteRateLimited, SITE_RATE_LIMITS } from '@/lib/services/sites/site-rate-limit';
import { withSiteAuth } from '@/lib/services/sites/with-site-auth';
import { siteHajjBaseUrlSchema } from '@/lib/validations/sites-v1-hajj.schema';

import type { SiteRequestContext } from '@/lib/services/sites/site-request-context';
import type { NextResponse } from 'next/server';

const BASE_URL_REFUSED = [
  {
    path: 'base_url',
    message: 'Must be an https URL of this site (base_urls) without query or fragment',
  },
];

function splitBaseUrl(body: unknown): { baseUrl: unknown; registration: unknown } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { baseUrl: undefined, registration: body };
  }
  const { base_url: baseUrl, ...registration } = body as Record<string, unknown>;
  return { baseUrl, registration };
}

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
  body: unknown,
): Promise<NextResponse> {
  const language = siteHajjLanguage(context.errors.locale);
  const { baseUrl, registration } = splitBaseUrl(body);
  const rawBaseUrl = siteHajjBaseUrlSchema.safeParse(baseUrl);
  const page = rawBaseUrl.success
    ? resolveSiteHajjPage({
        rawBaseUrl: rawBaseUrl.data,
        baseUrls: context.site.baseUrls,
        seasonSlug: gate.season.slug,
      })
    : null;
  if (!page) {
    return siteValidationFailedWith(context.errors, BASE_URL_REFUSED);
  }
  if (await isForeignDraft(gate, registration)) {
    return hajjApiError('NOT_FOUND', language);
  }
  const linksFor = (registrationId: string) => siteHajjMailLinks(page, gate, registrationId);
  return answerHajjRegistration({ gate, body: registration, language, linksFor });
}

// Card #756: POST /api/sites/v1/hajj/seasons/{seasonSlug}/registrations — the public Hajj
// pre-registration (same body, honeypot `website` included) plus an optional `base_url`: the
// season page on the client site that the confirmation mail links to.
export const POST = withSiteAuth<{ seasonSlug: string }>(async (req, context, { seasonSlug }) => {
  const language = siteHajjLanguage(context.errors.locale);
  const limited = await refuseWhenSiteRateLimited(req, context, SITE_RATE_LIMITS.hajjRegistrations);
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
    return await registerForSite(context, gate, await readJsonBody(req));
  } catch (error) {
    return hajjInternalError('site create registration', error, language);
  }
});
