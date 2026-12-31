import 'server-only';

import { hasLoadTestBypass } from '@/lib/helpers/loadtest-bypass';
import { consumeSharedRateLimit } from '@/lib/helpers/shared-rate-limit';

import type { SiteRequestContext } from './site-request-context';
import type { NextRequest, NextResponse } from 'next/server';

// Card #756 (CONTRACT §4): per-site, per-visitor limits with the numbers of
// the matching public route. One Postgres counter per `sites:<siteId>:<name>`
// and visitor IP (or `site:<siteId>` when the site sent no visitor IP).

const WINDOW_MINUTES = 15;
const SECONDS_PER_MINUTE = 60;
export const SITE_RATE_LIMIT_WINDOW_SECONDS = WINDOW_MINUTES * SECONDS_PER_MINUTE;

export interface SiteRateLimitRule {
  name: string;
  limit: number;
}

export const SITE_RATE_LIMITS = {
  quote: { name: 'quote', limit: 120 },
  bookingCreate: { name: 'booking-create', limit: 20 },
  checkout: { name: 'checkout', limit: 10 },
  events: { name: 'events', limit: 600 },
  result: { name: 'result', limit: 120 },
  hajjDrafts: { name: 'hajj-drafts', limit: 20 },
  hajjUpload: { name: 'hajj-upload', limit: 60 },
  hajjRegistrations: { name: 'hajj-registrations', limit: 5 },
  hajjPotentials: { name: 'hajj-potentials', limit: 600 },
  hajjPotentialsNew: { name: 'hajj-potentials-new', limit: 20 },
  hajjProgressLink: { name: 'hajj-progress-link', limit: 5 },
  hajjPriceUpdates: { name: 'hajj-price-updates', limit: 5 },
  hajjPackageOpen: { name: 'hajj-package-open', limit: 60 },
  hajjPackageReport: { name: 'hajj-package-report', limit: 20 },
  hajjPackageSave: { name: 'hajj-package-save', limit: 20 },
  hajjPackageUpload: { name: 'hajj-package-upload', limit: 60 },
  hajjPackageNoPackage: { name: 'hajj-package-no-package', limit: 20 },
  messages: { name: 'messages', limit: 5 },
  completionOpen: { name: 'completion-open', limit: 60 },
  completionDraft: { name: 'completion-draft', limit: 120 },
  completionUpload: { name: 'completion-upload', limit: 60 },
  completionSubmit: { name: 'completion-submit', limit: 20 },
  passportOpen: { name: 'passport-open', limit: 60 },
  passportSubmit: { name: 'passport-submit', limit: 20 },
  hajjEvents: { name: 'hajj-events', limit: 3000 },
  accountForgot: { name: 'account-forgot', limit: 5 },
  accountResetValidate: { name: 'account-reset-validate', limit: 60 },
  accountReset: { name: 'account-reset', limit: 30 },
  accountActivationValidate: { name: 'account-activation-validate', limit: 60 },
  accountActivation: { name: 'account-activation', limit: 30 },
  accountActivationResend: { name: 'account-activation-resend', limit: 30 },
  accountEmailValidate: { name: 'account-email-validate', limit: 60 },
  accountEmailConfirm: { name: 'account-email-confirm', limit: 30 },
  accountEmailUndo: { name: 'account-email-undo', limit: 30 },
} as const satisfies Record<string, SiteRateLimitRule>;

export async function refuseWhenSiteRateLimited(
  req: NextRequest,
  context: SiteRequestContext,
  rule: SiteRateLimitRule,
): Promise<NextResponse | null> {
  if (hasLoadTestBypass(req.headers)) {
    return null;
  }
  const decision = await consumeSharedRateLimit({
    bucket: `sites:${context.site.siteId}:${rule.name}`,
    clientIp: context.visitorIdentity,
    limit: rule.limit,
    windowSeconds: SITE_RATE_LIMIT_WINDOW_SECONDS,
  });
  return decision.allowed ? null : context.errors.rateLimited(decision.retryAfterSeconds);
}
