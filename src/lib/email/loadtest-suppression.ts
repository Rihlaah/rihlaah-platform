// Staging/dev load tests (Trello #268) book as `delivered+lt-<run>-<vu>-<iteration>@resend.dev`
// and every paid checkout used to send a real confirmation mail, exhausting the Resend
// daily quota (daily_quota_exceeded -> webhook-stripe 500). The use-case test fixture users
// (Trello #297) are addressed as `lt-<run_id>-<role>-<nnnn>@loadtest.rihlaah.test`; mail to
// them (re-invite, password reset, organizer activation) only bounces and burns the same quota.
// Mail addressed ONLY to those synthetic recipients is skipped on non-production deployments.
// Production never skips.
const PRODUCTION_VERCEL_ENV = 'production';
const LOADTEST_RECIPIENT_PATTERNS = [
  /^delivered\+lt-[a-z0-9._-]+@resend\.dev$/i,
  /^lt-[a-z0-9-]+@loadtest\.rihlaah\.test$/i,
];

function isNonProductionDeployment(): boolean {
  return process.env.VERCEL_ENV !== PRODUCTION_VERCEL_ENV;
}

function toRecipientList(recipients: string | string[] | undefined): string[] {
  if (!recipients) {
    return [];
  }
  return Array.isArray(recipients) ? recipients : [recipients];
}

function isLoadTestRecipient(recipient: string): boolean {
  const address = extractAddress(recipient);
  return LOADTEST_RECIPIENT_PATTERNS.some((pattern) => pattern.test(address));
}

function extractAddress(recipient: string): string {
  const angleMatch = /<([^>]+)>/.exec(recipient);
  return (angleMatch ? angleMatch[1] : recipient).trim();
}

export function shouldSuppressEmail(recipients: string | string[] | undefined): boolean {
  if (!isNonProductionDeployment()) {
    return false;
  }
  const list = toRecipientList(recipients);
  return list.length > 0 && list.every(isLoadTestRecipient);
}
