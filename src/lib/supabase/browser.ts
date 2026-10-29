import { createBrowserClient } from '@supabase/ssr';

export function createSupabaseBrowserClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    // Explicit: a silently expiring access token is what ends organizer sessions mid-form.
    { auth: { autoRefreshToken: true, persistSession: true } },
  );
}
