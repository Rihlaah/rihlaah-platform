// Allow-list for the staging/preview load-test harness to bypass the public
// booking API's per-IP rate limiter (see rate-limit.ts). The GitHub Actions
// load-test runner sends all of its traffic from a single IP, which the
// limiter would otherwise throttle within seconds. A request only bypasses
// the limiter when it carries the `x-loadtest-key` header matching the
// LOADTEST_BYPASS_KEY environment variable, AND the deployment is not
// production (VERCEL_ENV !== 'production'), AND it uses a develop, staging or
// local database. The last one is for `hotfix/*` previews, which run against
// the production database. Trello #268 (staging load testing) — this can never
// be active in a production deployment.
import { timingSafeEqual } from 'crypto';

import { isNonProductionDatabase } from '@/lib/supabase/non-production-database';

const LOADTEST_HEADER_NAME = 'x-loadtest-key';
const LOADTEST_BYPASS_ENV_VAR = 'LOADTEST_BYPASS_KEY';
const VERCEL_ENV_VAR = 'VERCEL_ENV';
const PRODUCTION_VERCEL_ENV = 'production';

function readBypassKey(): string | undefined {
  const key = process.env[LOADTEST_BYPASS_ENV_VAR];
  return key && key.length > 0 ? key : undefined;
}

function isNonProductionDeployment(): boolean {
  return (
    process.env[VERCEL_ENV_VAR] !== PRODUCTION_VERCEL_ENV &&
    isNonProductionDatabase(process.env.NEXT_PUBLIC_SUPABASE_URL)
  );
}

function timingSafeEqualStrings(providedValue: string, expectedValue: string): boolean {
  const bufferA = Buffer.from(providedValue);
  const bufferB = Buffer.from(expectedValue);
  if (bufferA.length !== bufferB.length) {
    return false;
  }
  return timingSafeEqual(bufferA, bufferB);
}

export function hasLoadTestBypass(headers: Headers): boolean {
  const bypassKey = readBypassKey();
  if (!bypassKey || !isNonProductionDeployment()) {
    return false;
  }

  const providedKey = headers.get(LOADTEST_HEADER_NAME);
  if (!providedKey) {
    return false;
  }

  return timingSafeEqualStrings(providedKey, bypassKey);
}
