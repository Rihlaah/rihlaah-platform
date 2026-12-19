import { completionRoute } from '@/lib/services/sites/complete-profile/site-completion-route';
import { saveSiteCompletionDraft } from '@/lib/services/sites/complete-profile/site-completion-save';
import { siteJson } from '@/lib/services/sites/site-json';
import { SITE_RATE_LIMITS } from '@/lib/services/sites/site-rate-limit';
import { parseSiteBody } from '@/lib/services/sites/site-request-body';
import { siteCompletionDraftSchema } from '@/lib/validations/sites-v1-complete-profile.schema';
import { siteCompletionDraftResponseSchema } from '@/lib/validations/sites-v1-complete-profile-response.schema';

// POST /api/sites/v1/complete-profile/draft — "save and continue later". The link stays usable.
export const POST = completionRoute({
  name: 'draft',
  rateLimit: SITE_RATE_LIMITS.completionDraft,
  parse: (req, { errors }) => parseSiteBody(req, siteCompletionDraftSchema, errors),
  handle: async (draft) => {
    await saveSiteCompletionDraft(draft);
    return siteJson(siteCompletionDraftResponseSchema, { status: 'saved' });
  },
});
