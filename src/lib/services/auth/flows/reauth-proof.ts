// Card #691: wherever #587 asks for the own password, the backend now also
// accepts a current 2FA code (`mfa_code`). Never both in one request.

export type ReauthProof = { password: string } | { mfaCode: string };

/** A bare string is the password, so older call sites keep working. */
export type ReauthProofInput = string | ReauthProof;

/** Catalog key (namespace `auth`) of the line for a wrong 2FA code. */
export const REAUTH_CODE_FAILED_KEY = 'flowErrors.reauthCodeFailed';

function normalize(proof: ReauthProofInput): ReauthProof {
  return typeof proof === 'string' ? { password: proof } : proof;
}

export function proofBody(proof: ReauthProofInput): Record<string, string> {
  const normalized = normalize(proof);
  return 'mfaCode' in normalized
    ? { mfa_code: normalized.mfaCode }
    : { password: normalized.password };
}

/** Per proof kind, the catalog key of the line for a failed re-check (a wrong code is not a wrong password). */
export function proofMessages(proof: ReauthProofInput): Record<string, string> | undefined {
  return 'mfaCode' in normalize(proof) ? { reauth_failed: REAUTH_CODE_FAILED_KEY } : undefined;
}
