import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import {
  parseHajjDraftUpload,
  storeHajjDraftUpload,
} from '@/lib/services/hajj-registration/draft-upload-request';
import {
  hajjApiError,
  hajjInternalError,
} from '@/lib/services/hajj-registration/hajj-api-responses';
import { loadPublishedHajjSeasonOfOrganization } from '@/lib/services/hajj-registration/public-season-gate';
import { isDraftOfSeason } from '@/lib/services/sites/site-hajj-draft';
import { siteHajjLanguage } from '@/lib/services/sites/site-hajj-language';
import { refuseWhenSiteRateLimited, SITE_RATE_LIMITS } from '@/lib/services/sites/site-rate-limit';
import { withSiteAuth } from '@/lib/services/sites/with-site-auth';

// Card #756: POST /api/sites/v1/hajj/seasons/{seasonSlug}/drafts/{draftId}/upload — one photo
// of the main booker into a draft of this season (multipart, form field
// draft_token or header x-draft-token), with the
// public route's validation, size cap and encrypted storage.
export const POST = withFailedRequestLog(
  '/api/sites/v1/hajj/seasons/[seasonSlug]/drafts/[draftId]/upload',
  withSiteAuth<{ seasonSlug: string; draftId: string }>(
    async (req, context, { seasonSlug, draftId }) => {
      const language = siteHajjLanguage(context.errors.locale);
      const limited = await refuseWhenSiteRateLimited(req, context, SITE_RATE_LIMITS.hajjUpload);
      if (limited) {
        return limited;
      }
      try {
        const gate = await loadPublishedHajjSeasonOfOrganization(
          context.site.organizationId,
          seasonSlug,
        );
        if (!gate || !(await isDraftOfSeason({ draftId, seasonId: gate.season.id }))) {
          return await hajjApiError('NOT_FOUND', language);
        }
        if (gate.registrationState !== 'open') {
          return await hajjApiError('CLOSED', language);
        }
        const input = await parseHajjDraftUpload(req, draftId, gate);
        return input
          ? await storeHajjDraftUpload(gate, input, language)
          : await hajjApiError('INVALID', language);
      } catch (error) {
        return hajjInternalError('site draft upload', error, language);
      }
    },
  ),
);
