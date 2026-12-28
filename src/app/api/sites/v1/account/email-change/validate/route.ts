import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { accountRoute, checkLink } from '@/lib/services/sites/account/account-route';
import { SITE_RATE_LIMITS } from '@/lib/services/sites/site-rate-limit';
import { siteAccountEmailChangeSchema } from '@/lib/validations/sites-v1-account.schema';

// POST /api/sites/v1/account/email-change/validate. Never uses the link up.

const PURPOSES = { confirm: 'email_change', undo: 'email_change_cancel' } as const;

export const POST = withFailedRequestLog(
  '/api/sites/v1/account/email-change/validate',
  accountRoute({
    rateLimit: SITE_RATE_LIMITS.accountEmailValidate,
    schema: siteAccountEmailChangeSchema,
    handle: ({ token, purpose }, call) =>
      checkLink(call, 'validate-email-change-token', { token, purpose: PURPOSES[purpose] }),
  }),
);
