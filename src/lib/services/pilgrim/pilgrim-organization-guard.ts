import { assertOrgMembership, OrgAccessError } from '@/lib/services/trip/trip-auth-guard';

export type PilgrimAccessCode = 'SESSION_EXPIRED' | 'FORBIDDEN';

export interface PilgrimAccessRefusal {
  success: false;
  code: PilgrimAccessCode;
  message: string;
}

const SESSION_EXPIRED_REFUSAL: PilgrimAccessRefusal = {
  success: false,
  code: 'SESSION_EXPIRED',
  message: 'Je sessie is verlopen. Log opnieuw in om verder te gaan.',
};

const FORBIDDEN_REFUSAL: PilgrimAccessRefusal = {
  success: false,
  code: 'FORBIDDEN',
  message: 'Geen toegang.',
};

const HTTP_UNAUTHORIZED = 401;

/**
 * Requires a signed-in organizer of `organizationId` (or an admin acting for
 * it). Returns a refusal to hand back to the caller, or null when allowed.
 */
export async function refusePilgrimAccess(
  organizationId: string,
): Promise<PilgrimAccessRefusal | null> {
  try {
    await assertOrgMembership(organizationId);
    return null;
  } catch (error) {
    if (!(error instanceof OrgAccessError)) {
      throw error;
    }
    return error.status === HTTP_UNAUTHORIZED ? SESSION_EXPIRED_REFUSAL : FORBIDDEN_REFUSAL;
  }
}
