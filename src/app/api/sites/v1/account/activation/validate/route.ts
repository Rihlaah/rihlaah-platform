import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import {
  isFunctionSuccess,
  linkRefusal,
  refusalOf,
} from '@/lib/services/sites/account/account-answers';
import { appLinksOf } from '@/lib/services/sites/account/account-app';
import { accountRoute, answerContextOf } from '@/lib/services/sites/account/account-route';
import { siteCodeResponse } from '@/lib/services/sites/site-api-errors';
import { siteJson } from '@/lib/services/sites/site-json';
import { SITE_RATE_LIMITS } from '@/lib/services/sites/site-rate-limit';
import { siteAccountTokenSchema } from '@/lib/validations/sites-v1-account.schema';
import { siteAccountActivationSchema } from '@/lib/validations/sites-v1-account-response.schema';

// POST /api/sites/v1/account/activation/validate. Never uses the link up.

const FUNCTION_NAME = 'validate-activation-token';

export const POST = withFailedRequestLog(
  '/api/sites/v1/account/activation/validate',
  accountRoute({
    rateLimit: SITE_RATE_LIMITS.accountActivationValidate,
    schema: siteAccountTokenSchema,
    handle: async ({ token }, call) => {
      const answer = await call.send(FUNCTION_NAME, { token });
      if (!isFunctionSuccess(answer)) {
        return refusalOf(answer, answerContextOf(call, FUNCTION_NAME));
      }
      const { status, display_name, app_only } = answer.body;
      const app = appLinksOf(call.app);
      // An account that is active already: the page offers the app, as the platform page does.
      if (status === 'used') {
        const extra = { app_only: app_only === true, app };
        return siteCodeResponse('LINK_USED', { message: 'The link was used.', extra });
      }
      if (status !== 'valid') {
        return linkRefusal(status) ?? siteCodeResponse('INVALID_LINK');
      }
      return siteJson(siteAccountActivationSchema, {
        status,
        display_name: typeof display_name === 'string' ? display_name : null,
        app_only: app_only === true,
        app,
      });
    },
  }),
);
