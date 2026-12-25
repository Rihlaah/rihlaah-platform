import 'server-only';

import { hasLoadTestBypass } from '@/lib/helpers/loadtest-bypass';
import { consumeSharedRateLimit } from '@/lib/helpers/shared-rate-limit';
import { sendAlert } from '@/lib/monitoring/alert';
import {
  SITE_RATE_LIMIT_WINDOW_SECONDS,
  type SiteRateLimitRule,
} from '@/lib/services/sites/site-rate-limit';

import type { SiteRequestContext } from '@/lib/services/sites/site-request-context';
import type { NextRequest, NextResponse } from 'next/server';

// Card #819: the site names the visitor's address, so whoever holds its key can name a new one for
// every call and never meet a limit per visitor. These limits count the site as a whole, far above
// what a real website needs. Reaching one is a sign of a leaked key or a hacked website: staff get
// an alert (monitoring_events). The hits live in Postgres, shared by every server instance.
// They count per key, so a site that replaces a leaked key starts with fresh counters.

const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_HOUR = 3600;
const HOURS_PER_DAY = 24;
const SECONDS_PER_DAY = HOURS_PER_DAY * SECONDS_PER_HOUR;
const ALL_VISITORS = 'all-visitors';
const ALERT_EVENT_KEY = 'api.sites.account.site-limit';

const ACCOUNT_CALLS_PER_WINDOW = 1500;
const MAIL_CALLS_PER_WINDOW = 100;
const MAIL_CALLS_PER_DAY = 1000;

interface SiteTotalLimit {
  name: string;
  limit: number;
  windowSeconds: number;
}

function siteTotalsOf(rule: SiteRateLimitRule, sendsMail: boolean): SiteTotalLimit[] {
  const allCalls = {
    name: 'account-total',
    limit: ACCOUNT_CALLS_PER_WINDOW,
    windowSeconds: SITE_RATE_LIMIT_WINDOW_SECONDS,
  };
  if (!sendsMail) {
    return [allCalls];
  }
  return [
    allCalls,
    {
      name: `${rule.name}-total`,
      limit: MAIL_CALLS_PER_WINDOW,
      windowSeconds: SITE_RATE_LIMIT_WINDOW_SECONDS,
    },
    { name: `${rule.name}-total-day`, limit: MAIL_CALLS_PER_DAY, windowSeconds: SECONDS_PER_DAY },
  ];
}

/** Whose calls are counted: one key of one site. */
type SiteCaller = Pick<SiteRequestContext, 'site' | 'keyId'>;

const consumeForSite = (
  { site, keyId }: SiteCaller,
  { name, limit, windowSeconds }: SiteTotalLimit,
) =>
  consumeSharedRateLimit({
    bucket: `sites:${site.siteId}:${keyId}:${name}`,
    clientIp: ALL_VISITORS,
    limit,
    windowSeconds,
  });

/** One alert per site and limit in an hour: a refused call must not cost a request each. */
async function reportReachedLimit(caller: SiteCaller, reached: SiteTotalLimit): Promise<void> {
  const { site, keyId } = caller;
  const firstThisHour = await consumeForSite(caller, {
    name: `${reached.name}-alert`,
    limit: 1,
    windowSeconds: SECONDS_PER_HOUR,
  });
  if (!firstThisHour.allowed) {
    return;
  }
  const context = { siteId: site.siteId, keyId, limitName: reached.name, limit: reached.limit };
  console.warn('[sites/account] site limit reached', context);
  await sendAlert({
    severity: 'P2',
    eventKey: ALERT_EVENT_KEY,
    title: `Site ${site.siteName} reached the limit of its account endpoints`,
    message:
      'Calls are refused until the window passes. Check whether the site key leaked and revoke it if so.',
    context: { ...context, windowMinutes: reached.windowSeconds / SECONDS_PER_MINUTE },
    organizationId: site.organizationId,
    dedupKey: `${ALERT_EVENT_KEY}:${site.siteId}:${keyId}:${reached.name}`,
    dedupWindowMinutes: SECONDS_PER_HOUR / SECONDS_PER_MINUTE,
  });
}

/** 429 once the site as a whole made too many calls, whatever visitors it named. */
export async function refuseWhenSiteTotalReached(
  req: NextRequest,
  context: SiteRequestContext,
  { rule, sendsMail }: { rule: SiteRateLimitRule; sendsMail: boolean },
): Promise<NextResponse | null> {
  if (hasLoadTestBypass(req.headers)) {
    return null;
  }
  for (const total of siteTotalsOf(rule, sendsMail)) {
    const decision = await consumeForSite(context, total);
    if (!decision.allowed) {
      await reportReachedLimit(context, total);
      return context.errors.rateLimited(decision.retryAfterSeconds);
    }
  }
  return null;
}
