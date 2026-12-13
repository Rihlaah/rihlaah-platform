import { supabase } from '@/lib/supabase/client';

import {
  callAuthActionWithSession,
  callAuthFunctionWithSession,
  failure,
} from './auth-function-call';
import { REAUTH_CODE_FAILED_MESSAGE } from './reauth-proof';
import { MFA_CODE_INVALID_MESSAGE } from './sign-in-client';

import type { FlowResult } from './auth-function-call';

// Card #691: an organizer's own 2FA (TOTP). Enrolling and verifying go to
// GoTrue with the user's session; recovery codes and turning off go through the
// backend functions. Nothing GoTrue says is ever shown: Dutch lines only.

const RECOVERY_CODE_COUNT = 10;
const FRIENDLY_NAME = 'Rihlaah platform';

export const RECOVERY_NEEDS_SIGN_IN_MESSAGE =
  'Log opnieuw in met je 2FA-code om nieuwe herstelcodes te maken.';
export const DISABLE_FORBIDDEN_MESSAGE =
  'Tweestapsverificatie is verplicht voor beheerders en kan niet worden uitgezet.';

export interface TwoFactorStatus {
  enabled: boolean;
  factorId: string | null;
}

export interface Enrollment {
  factorId: string;
  /** An SVG data URI from GoTrue, safe to use as an image source. */
  qrCode: string;
  /** The manual key, for apps that cannot scan. */
  secret: string;
}

export type DisableProof = { password: string } | { mfaCode: string };

interface FactorRow {
  id: string;
  factor_type: string;
  status: string;
}

async function listTotpFactors(): Promise<FactorRow[] | null> {
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error || !data) {
    return null;
  }
  return (data.all as FactorRow[]).filter((factor) => factor.factor_type === 'totp');
}

/** `null` when it cannot be read: callers then show nothing wrong. */
export async function getTwoFactorStatus(): Promise<TwoFactorStatus | null> {
  const factors = await listTotpFactors();
  if (!factors) {
    return null;
  }
  const verified = factors.find((factor) => factor.status === 'verified');
  return { enabled: Boolean(verified), factorId: verified?.id ?? null };
}

async function removePendingFactors(): Promise<void> {
  const factors = (await listTotpFactors()) ?? [];
  const pending = factors.filter((factor) => factor.status !== 'verified');
  await Promise.all(pending.map((factor) => supabase.auth.mfa.unenroll({ factorId: factor.id })));
}

export async function startEnrollment(): Promise<FlowResult<Enrollment>> {
  try {
    await removePendingFactors();
    const { data, error } = await supabase.auth.mfa.enroll({
      factorType: 'totp',
      friendlyName: FRIENDLY_NAME,
    });
    if (error || !data?.totp) {
      return failure('internal_error');
    }
    return {
      ok: true,
      data: { factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret },
    };
  } catch {
    return failure('internal_error');
  }
}

/** Verifies the first code; the session then becomes aal2. */
export async function verifyEnrollment(factorId: string, code: string): Promise<FlowResult> {
  try {
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
    if (error) {
      return failure('mfa_code_invalid', { mfa_code_invalid: MFA_CODE_INVALID_MESSAGE });
    }
    return { ok: true, data: undefined };
  } catch {
    return failure('internal_error');
  }
}

export async function cancelEnrollment(factorId: string): Promise<void> {
  try {
    await supabase.auth.mfa.unenroll({ factorId });
  } catch {
    // A pending factor left behind is removed by the next enrollment.
  }
}

/** Ten new codes, shown once; a new set replaces the old one. Needs an aal2 session. */
export async function generateRecoveryCodes(): Promise<FlowResult<string[]>> {
  const answer = await callAuthFunctionWithSession({
    name: 'mfa-recovery-codes',
    body: {},
    messages: { forbidden: RECOVERY_NEEDS_SIGN_IN_MESSAGE },
  });
  if (!answer.ok) {
    return answer;
  }
  const codes = answer.data.recovery_codes;
  const valid =
    Array.isArray(codes) &&
    codes.length === RECOVERY_CODE_COUNT &&
    codes.every((code) => typeof code === 'string');
  return valid ? { ok: true, data: codes as string[] } : failure('internal_error');
}

function disableBody(proof: DisableProof): Record<string, string> {
  return 'mfaCode' in proof ? { mfa_code: proof.mfaCode } : { password: proof.password };
}

function disableMessages(proof: DisableProof): Record<string, string> {
  return {
    forbidden: DISABLE_FORBIDDEN_MESSAGE,
    ...('mfaCode' in proof ? { reauth_failed: REAUTH_CODE_FAILED_MESSAGE } : {}),
  };
}

/** Removes every factor and recovery code. Needs the current password or code. */
export function disableTwoFactor(proof: DisableProof): Promise<FlowResult> {
  return callAuthActionWithSession({
    name: 'mfa-disable',
    body: disableBody(proof),
    messages: disableMessages(proof),
  });
}
