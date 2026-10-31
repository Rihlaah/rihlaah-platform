import { mollieFetch } from '@/lib/services/payments/mollie/client';
import { isMollieTestMode } from '@/lib/services/payments/mollie/mollie-mode';
import { MollieValidationError } from '@/lib/services/payments/types';

import type { MollieProfile } from './mollie-profile-selection';
import type { MollieMethod } from '@/lib/services/payments/mollie/method-map';
import type { MollieOnboardingStatus } from '@/lib/types';

// Reads (and the one write) the connect flow makes on the organization's own
// Mollie account, with that organization's OAuth access token.

export const PILOT_MOLLIE_METHODS: MollieMethod[] = ['ideal', 'bancontact', 'creditcard'];
const INACTIVE_METHOD_STATUS = 'inactive';

export interface MollieAccountApiDeps {
  fetchImpl?: typeof fetch;
}

export interface MollieOrganizationInfo {
  id: string;
  name: string;
}

export interface MollieOnboarding {
  status: MollieOnboardingStatus;
  canReceivePayments: boolean;
  dashboardUrl: string | null;
}

export type MollieMethodStatuses = Record<MollieMethod, string>;

interface OnboardingResponse {
  status: MollieOnboardingStatus;
  canReceivePayments: boolean;
  _links?: { dashboard?: { href?: string } };
}

interface MethodsResponse {
  _embedded?: { methods?: Array<{ id: string; status: string | null }> };
}

export async function fetchMollieOrganization(
  token: string,
  deps: MollieAccountApiDeps = {},
): Promise<MollieOrganizationInfo> {
  const body = await mollieFetch<MollieOrganizationInfo>('/v2/organizations/me', {
    token,
    fetchImpl: deps.fetchImpl,
  });
  return { id: body.id, name: body.name };
}

export async function fetchMollieProfiles(
  token: string,
  deps: MollieAccountApiDeps = {},
): Promise<MollieProfile[]> {
  const body = await mollieFetch<{ _embedded?: { profiles?: MollieProfile[] } }>('/v2/profiles', {
    token,
    fetchImpl: deps.fetchImpl,
  });
  return body._embedded?.profiles ?? [];
}

export interface MollieProfileDraft {
  name: string;
  website: string;
  email: string;
  phone: string;
}

// A brand-new Mollie account has no website profile yet; payments need one.
export async function createMollieProfile(
  token: string,
  draft: MollieProfileDraft,
  deps: MollieAccountApiDeps = {},
): Promise<MollieProfile> {
  return mollieFetch<MollieProfile>('/v2/profiles', {
    token,
    method: 'POST',
    body: draft,
    fetchImpl: deps.fetchImpl,
  });
}

export async function fetchMollieOnboarding(
  token: string,
  deps: MollieAccountApiDeps = {},
): Promise<MollieOnboarding> {
  const body = await mollieFetch<OnboardingResponse>('/v2/onboarding/me', {
    token,
    fetchImpl: deps.fetchImpl,
  });
  return {
    status: body.status,
    canReceivePayments: body.canReceivePayments === true,
    dashboardUrl: body._links?.dashboard?.href ?? null,
  };
}

// Every pilot method gets a status; one Mollie does not list (or lists with
// status null) is 'inactive', so checkout never offers it.
export async function fetchMollieMethodStatuses(
  token: string,
  profileId: string,
  deps: MollieAccountApiDeps = {},
): Promise<MollieMethodStatuses> {
  const body = await mollieFetch<MethodsResponse>(
    `/v2/methods/all?profileId=${encodeURIComponent(profileId)}`,
    {
      token,
      testmode: isMollieTestMode(),
      fetchImpl: deps.fetchImpl,
    },
  );
  const listed = new Map(
    (body._embedded?.methods ?? []).map((method) => [method.id, method.status]),
  );
  return Object.fromEntries(
    PILOT_MOLLIE_METHODS.map((method) => [method, listed.get(method) ?? INACTIVE_METHOD_STATUS]),
  ) as MollieMethodStatuses;
}

// The enable-method endpoint takes no body and no testmode parameter (Mollie
// rejects one with 422); the OAuth token's profile decides the mode.
// Mollie answers 422 for a method that is already enabled (or cannot be
// enabled on this profile yet); the refreshed status shows the outcome.
export interface MollieMethodTarget {
  token: string;
  profileId: string;
  method: MollieMethod;
}

export async function enableMollieMethod(
  target: MollieMethodTarget,
  deps: MollieAccountApiDeps = {},
): Promise<void> {
  try {
    await mollieFetch(`/v2/profiles/${target.profileId}/methods/${target.method}`, {
      token: target.token,
      method: 'POST',
      fetchImpl: deps.fetchImpl,
    });
  } catch (error) {
    if (!(error instanceof MollieValidationError)) {
      throw error;
    }
    console.warn(`[mollie-connect] enabling ${target.method} was refused: ${error.detail}`);
  }
}
