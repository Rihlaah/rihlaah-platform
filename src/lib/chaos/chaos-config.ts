// Card #684: the chaos fault hook is only ever on for non-production projects.
import { isNonProductionDatabase } from '@/lib/supabase/non-production-database';

export type ChaosEnv = Readonly<Record<string, string | undefined>>;

export function isChaosEnabled(env: ChaosEnv = process.env): boolean {
  if (env.CHAOS_FAULTS_ENABLED !== 'true' || env.VERCEL_ENV === 'production') {
    return false;
  }
  return isNonProductionDatabase(env.NEXT_PUBLIC_SUPABASE_URL);
}
