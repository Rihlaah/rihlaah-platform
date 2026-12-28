import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { accountRoute, actOnLink } from '@/lib/services/sites/account/account-route';
import { siteJson } from '@/lib/services/sites/site-json';
import { SITE_RATE_LIMITS } from '@/lib/services/sites/site-rate-limit';
import { siteAccountTokenSchema } from '@/lib/validations/sites-v1-account.schema';
import { siteAccountStatusSchema } from '@/lib/validations/sites-v1-account-response.schema';

// POST /api/sites/v1/account/email-change/confirm: the new address confirms the change.

export const POST = withFailedRequestLog(
  '/api/sites/v1/account/email-change/confirm',
  accountRoute({
    rateLimit: SITE_RATE_LIMITS.accountEmailConfirm,
    sendsMail: true,
    schema: siteAccountTokenSchema,
    handle: ({ token }, call) =>
      actOnLink(call, {
        functionName: 'confirm-email-change',
        payload: { token },
        unusableCode: 'CHANGE_NOT_POSSIBLE',
        done: () => siteJson(siteAccountStatusSchema, { status: 'confirmed' }),
      }),
  }),
);
