import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { createHajjDraft } from '@/lib/services/hajj-registration/draft-service';
import {
  hajjApiError,
  hajjInternalError,
} from '@/lib/services/hajj-registration/hajj-api-responses';
import { loadPublishedHajjSeasonOfOrganization } from '@/lib/services/hajj-registration/public-season-gate';
import { siteHajjLanguage } from '@/lib/services/sites/site-hajj-language';
import { siteJson } from '@/lib/services/sites/site-json';
import { refuseWhenSiteRateLimited, SITE_RATE_LIMITS } from '@/lib/services/sites/site-rate-limit';
import { withSiteAuth } from '@/lib/services/sites/with-site-auth';
import { siteHajjDraftResponseSchema } from '@/lib/validations/sites-v1-hajj-response.schema';

const HTTP_CREATED = 201;

// Card #756: POST /api/sites/v1/hajj/seasons/{seasonSlug}/drafts — a registration draft for the
// photos of one form session, as the public route. The body is ignored.
export const POST = withFailedRequestLog(
  '/api/sites/v1/hajj/seasons/[seasonSlug]/drafts',
  withSiteAuth<{ seasonSlug: string }>(async (req, context, { seasonSlug }) => {
    const language = siteHajjLanguage(context.errors.locale);
    const limited = await refuseWhenSiteRateLimited(req, context, SITE_RATE_LIMITS.hajjDrafts);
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
      if (gate.registrationState !== 'open') {
        return await hajjApiError('CLOSED', language);
      }
      const draft = await createHajjDraft(gate.season.id);
      return draft
        ? siteJson(siteHajjDraftResponseSchema, draft, HTTP_CREATED)
        : await hajjApiError('INTERNAL', language);
    } catch (error) {
      return hajjInternalError('site create draft', error, language);
    }
  }),
);
