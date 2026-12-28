import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { CAPTCHA_CODES } from '@/lib/services/sites/account/account-answers';
import { accountRoute } from '@/lib/services/sites/account/account-route';
import { siteCodeResponse } from '@/lib/services/sites/site-api-errors';
import { siteJson } from '@/lib/services/sites/site-json';
import { SITE_RATE_LIMITS } from '@/lib/services/sites/site-rate-limit';
import { siteAccountForgotSchema } from '@/lib/validations/sites-v1-account.schema';
import { siteAccountStatusSchema } from '@/lib/validations/sites-v1-account-response.schema';

// POST /api/sites/v1/account/forgot-password. The same answer whatever happened to the address,
// never faster than the floor of the function. Only the captcha and the limits show.

const NEUTRAL_FLOOR_MS = 1000;

async function waitForFloor(startedAt: number): Promise<void> {
  const remaining = startedAt + NEUTRAL_FLOOR_MS - performance.now();
  if (remaining > 0) {
    await new Promise((resolve) => setTimeout(resolve, remaining));
  }
}

export const POST = withFailedRequestLog(
  '/api/sites/v1/account/forgot-password',
  accountRoute({
    rateLimit: SITE_RATE_LIMITS.accountForgot,
    sendsMail: true,
    schema: siteAccountForgotSchema,
    handle: async ({ email, captcha_token }, { send }) => {
      const startedAt = performance.now();
      const answer = await send('forgot-password', { email, captcha_token });
      const captchaCode = String(answer.body.error_code ?? '');
      if (Object.hasOwn(CAPTCHA_CODES, captchaCode)) {
        return siteCodeResponse(CAPTCHA_CODES[captchaCode]);
      }
      if (answer.status !== 200) {
        console.error('[sites/account] forgot-password failed', { status: answer.status });
      }
      await waitForFloor(startedAt);
      return siteJson(siteAccountStatusSchema, { status: 'accepted' });
    },
  }),
);
