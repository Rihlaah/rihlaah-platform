import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { loadCompletionForm } from '@/lib/services/sites/complete-profile/site-completion-form';
import { completionRoute } from '@/lib/services/sites/complete-profile/site-completion-route';
import { submissionProblems } from '@/lib/services/sites/complete-profile/site-completion-rules';
import { submitSiteCompletion } from '@/lib/services/sites/complete-profile/site-completion-save';
import { siteValidationFailedWith } from '@/lib/services/sites/site-api-errors';
import { siteJson } from '@/lib/services/sites/site-json';
import { SITE_RATE_LIMITS } from '@/lib/services/sites/site-rate-limit';
import { parseSiteBody } from '@/lib/services/sites/site-request-body';
import { siteCompletionSubmitSchema } from '@/lib/validations/sites-v1-complete-profile.schema';
import { siteCompletionSubmitResponseSchema } from '@/lib/validations/sites-v1-complete-profile-response.schema';

// POST /api/sites/v1/complete-profile/submit — everybody's details and who gets which extra. After
// this the link is used and the travellers get their app login.
export const POST = withFailedRequestLog(
  '/api/sites/v1/complete-profile/submit',
  completionRoute({
    name: 'submit',
    rateLimit: SITE_RATE_LIMITS.completionSubmit,
    parse: (req, { errors }) => parseSiteBody(req, siteCompletionSubmitSchema, errors),
    handle: async (submission, { errors }) => {
      const form = await loadCompletionForm(submission.token);
      const problems = submissionProblems(form, submission);
      if (problems.length > 0) {
        return siteValidationFailedWith(errors, problems);
      }
      await submitSiteCompletion(form, submission);
      return siteJson(siteCompletionSubmitResponseSchema, {
        status: 'completed',
        booking_number: form.booking.booking_number,
      });
    },
  }),
);
