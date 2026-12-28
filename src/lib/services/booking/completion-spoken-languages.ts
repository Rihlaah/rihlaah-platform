import { effectiveSpokenLanguages, SPOKEN_LANGUAGE_CODES } from '@/lib/spoken-languages';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

/**
 * Card #735: the spoken languages the booker may pick from, as the completion
 * view answers them (the trip's effective list). A view without the field
 * (older backend) or a failed call offers the whole master list: the server
 * still validates every submitted code.
 */
export async function fetchCompletionSpokenLanguages(token: string): Promise<string[]> {
  const { data, error } = await getSupabaseAdmin().rpc('rpc_booking_completion_view', {
    p_token: token,
  });
  const view = (Array.isArray(data) ? data[0] : data) as { spoken_languages?: unknown } | null;
  if (error || !Array.isArray(view?.spoken_languages)) {
    return [...SPOKEN_LANGUAGE_CODES];
  }
  return effectiveSpokenLanguages(view.spoken_languages, null);
}
