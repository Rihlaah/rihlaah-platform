import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { appLinksOf } from '@/lib/services/sites/account/account-app';
import { accountRoute, actOnLink } from '@/lib/services/sites/account/account-route';
import { siteJson } from '@/lib/services/sites/site-json';
import { SITE_RATE_LIMITS } from '@/lib/services/sites/site-rate-limit';
import { siteAccountPasswordSchema } from '@/lib/validations/sites-v1-account.schema';
import { siteAccountDoneSchema } from '@/lib/validations/sites-v1-account-response.schema';

// POST /api/sites/v1/account/activation: sets the first password of an account.

export const POST = withFailedRequestLog(
  '/api/sites/v1/account/activation',
  accountRoute({
    rateLimit: SITE_RATE_LIMITS.accountActivation,
    schema: siteAccountPasswordSchema,
    handle: ({ token, password }, call) =>
      actOnLink(call, {
        functionName: 'activate-account',
        payload: { token, password },
        done: () =>
          siteJson(siteAccountDoneSchema, { status: 'activated', app: appLinksOf(call.app) }),
      }),
  }),
);
