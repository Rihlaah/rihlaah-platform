// The databases QA hooks may touch (rate-limit bypass, chaos faults, kept mail). An allow-list, not a
// check for production: `hotfix/*` previews have VERCEL_ENV 'preview' but use the production database,
// and an unknown or missing address must count as production.
const NON_PRODUCTION_HOSTS = new Set([
  'xrbciziqiuxjadendhdg.supabase.co', // develop
  'wuvoglhagtozifrocfwy.supabase.co', // staging
  'kong', // local stack, from inside Docker
  '127.0.0.1',
  'localhost',
]);

export function isNonProductionDatabase(supabaseUrl: string | undefined): boolean {
  try {
    return NON_PRODUCTION_HOSTS.has(new URL(supabaseUrl ?? '').hostname);
  } catch {
    return false;
  }
}
