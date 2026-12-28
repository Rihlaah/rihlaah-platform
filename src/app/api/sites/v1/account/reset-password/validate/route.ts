import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { accountRoute, checkLink } from '@/lib/services/sites/account/account-route';
import { SITE_RATE_LIMITS } from '@/lib/services/sites/site-rate-limit';
import { siteAccountTokenSchema } from '@/lib/validations/sites-v1-account.schema';

// POST /api/sites/v1/account/reset-password/validate. Never uses the link up.

export const POST = withFailedRequestLog(
  '/api/sites/v1/account/reset-password/validate',
  accountRoute({
    rateLimit: SITE_RATE_LIMITS.accountResetValidate,
    schema: siteAccountTokenSchema,
    handle: ({ token }, call) => checkLink(call, 'validate-reset-token', { token }),
  }),
);
