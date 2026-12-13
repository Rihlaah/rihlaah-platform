import { supabase } from '@/lib/supabase/client';

// Card #691: with admin 2FA enforcement on, the database refuses every admin
// right to a session that is not aal2. The platform only names the cause.

export const ADMIN_SETUP_MESSAGE =
  'Voor beheerders is tweestapsverificatie verplicht. Stel het in via de beheer-app en log daarna hier opnieuw in.';
export const ADMIN_VERIFY_MESSAGE =
  'Je sessie is niet bevestigd met een 2FA-code. Log opnieuw in met je 2FA-code.';

/** `setup`: no factor yet. `verify`: a factor exists but this session lacks the code. */
export type AdminSecondFactorGap = 'setup' | 'verify';

export async function detectAdminSecondFactorGap(): Promise<AdminSecondFactorGap | null> {
  try {
    const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (error || !data || data.currentLevel === 'aal2') {
      return null;
    }
    return data.nextLevel === 'aal2' ? 'verify' : 'setup';
  } catch {
    return null;
  }
}

export function messageForGap(gap: AdminSecondFactorGap): string {
  return gap === 'setup' ? ADMIN_SETUP_MESSAGE : ADMIN_VERIFY_MESSAGE;
}
