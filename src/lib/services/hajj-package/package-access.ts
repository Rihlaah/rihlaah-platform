import 'server-only';

import { CONVERTED_REFUSAL, NOT_FOUND_REFUSAL, refused } from './package-outcome';
import { readRegistrationByToken } from './package-repository';

import type { HajjPackageOutcome } from './package-outcome';
import type { HajjPackageRpcOpen, HajjPackageRpcState } from './package-types';

// Card #768: which registration a token opens for this caller.

/** A client site only gets the registrations of the organization of its key. */
export interface HajjPackageScope {
  organizationId?: string;
}

export async function findPackageRegistration(
  token: string,
  scope: HajjPackageScope,
): Promise<HajjPackageOutcome<HajjPackageRpcState>> {
  const found = await readRegistrationByToken(token);
  const isForeign =
    found.ok &&
    scope.organizationId !== undefined &&
    found.value.organization_id !== scope.organizationId;
  return isForeign ? refused(NOT_FOUND_REFUSAL) : found;
}

/** The same, refusing a registration that is converted: it may no longer be changed. */
export async function findOpenPackageRegistration(
  token: string,
  scope: HajjPackageScope,
): Promise<HajjPackageOutcome<HajjPackageRpcOpen>> {
  const found = await findPackageRegistration(token, scope);
  if (!found.ok) {
    return found;
  }
  return found.value.state === 'converted'
    ? refused(CONVERTED_REFUSAL)
    : { ok: true, value: found.value };
}
