import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { appLinksOf } from '@/lib/services/sites/account/account-app';
import { accountRoute, actOnLink } from '@/lib/services/sites/account/account-route';
import { siteJson } from '@/lib/services/sites/site-json';
import { SITE_RATE_LIMITS } from '@/lib/services/sites/site-rate-limit';
import { siteAccountPasswordSchema } from '@/lib/validations/sites-v1-account.schema';
import { siteAccountDoneSchema } from '@/lib/validations/sites-v1-account-response.schema';

// POST /api/sites/v1/account/reset-password: sets the password of a reset link.

export const POST = withFailedRequestLog(
  '/api/sites/v1/account/reset-password',
  accountRoute({
    rateLimit: SITE_RATE_LIMITS.accountReset,
    sendsMail: true,
    schema: siteAccountPasswordSchema,
    handle: ({ token, password }, call) =>
      actOnLink(call, {
        functionName: 'reset-password',
        payload: { token, password },
        done: () =>
          siteJson(siteAccountDoneSchema, { status: 'password_set', app: appLinksOf(call.app) }),
      }),
  }),
);
