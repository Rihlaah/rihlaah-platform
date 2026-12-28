import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { accountRoute, actOnLink } from '@/lib/services/sites/account/account-route';
import { siteJson } from '@/lib/services/sites/site-json';
import { SITE_RATE_LIMITS } from '@/lib/services/sites/site-rate-limit';
import { siteAccountResendSchema } from '@/lib/validations/sites-v1-account.schema';
import { siteAccountResendResultSchema } from '@/lib/validations/sites-v1-account-response.schema';

// POST /api/sites/v1/account/activation/resend: a new link for an expired one.

export const POST = withFailedRequestLog(
  '/api/sites/v1/account/activation/resend',
  accountRoute({
    rateLimit: SITE_RATE_LIMITS.accountActivationResend,
    sendsMail: true,
    schema: siteAccountResendSchema,
    handle: ({ token, captcha_token }, call) =>
      actOnLink(call, {
        functionName: 'resend-activation',
        payload: { token, captcha_token },
        done: ({ expires_at }) =>
          siteJson(siteAccountResendResultSchema, {
            status: 'sent',
            expires_at: typeof expires_at === 'string' ? expires_at : null,
          }),
      }),
  }),
);
