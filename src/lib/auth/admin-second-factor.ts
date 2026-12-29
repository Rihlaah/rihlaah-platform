import { dutchText } from '@/lib/i18n/dutch-text';
import { supabase } from '@/lib/supabase/client';

// Card #691: with admin 2FA enforcement on, the database refuses every admin
// right to a session that is not aal2. The platform only names the cause.

// Card #703: the text lives in the catalog (namespace `auth`); screens translate
// `adminGapKey`, the Dutch constants are for plain callers.
export const ADMIN_SETUP_MESSAGE = dutchText('auth')('adminSecondFactor.setup');
export const ADMIN_VERIFY_MESSAGE = dutchText('auth')('adminSecondFactor.verify');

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

/** Catalog key (namespace `auth`) of the line that names the gap. */
export function adminGapKey(gap: AdminSecondFactorGap): string {
  return `adminSecondFactor.${gap}`;
}

export function messageForGap(gap: AdminSecondFactorGap): string {
  return gap === 'setup' ? ADMIN_SETUP_MESSAGE : ADMIN_VERIFY_MESSAGE;
}
