import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { loadCompletionForm } from '@/lib/services/sites/complete-profile/site-completion-form';
import { completionRoute } from '@/lib/services/sites/complete-profile/site-completion-route';
import { completionViewOf } from '@/lib/services/sites/complete-profile/site-completion-view';
import { siteJson } from '@/lib/services/sites/site-json';
import { SITE_RATE_LIMITS } from '@/lib/services/sites/site-rate-limit';
import { parseSiteBody } from '@/lib/services/sites/site-request-body';
import { siteCompletionOpenSchema } from '@/lib/validations/sites-v1-complete-profile.schema';
import { siteCompletionViewSchema } from '@/lib/validations/sites-v1-complete-profile-response.schema';

// POST /api/sites/v1/complete-profile/open — the form behind the link of a mail. A POST although it
// only reads: the token is a secret and stays out of the address.
export const POST = withFailedRequestLog(
  '/api/sites/v1/complete-profile/open',
  completionRoute({
    name: 'open',
    rateLimit: SITE_RATE_LIMITS.completionOpen,
    parse: (req, { errors }) => parseSiteBody(req, siteCompletionOpenSchema, errors),
    handle: async ({ token }, { errors }) =>
      siteJson(siteCompletionViewSchema, completionViewOf(await loadCompletionForm(token), errors)),
  }),
);
