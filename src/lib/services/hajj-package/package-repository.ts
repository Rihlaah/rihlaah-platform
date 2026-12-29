import 'server-only';

import {
  findHajjOrganizationById,
  type HajjOrganizationRow,
} from '@/lib/repositories/hajj-season-repository';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { accepted, databaseRefusal, refused } from './package-outcome';

import type { HajjPackageOutcome } from './package-outcome';
import type {
  HajjPackageOrganizationView,
  HajjPackageRpcOpen,
  HajjPackageRpcState,
  HajjPackageSeasonView,
} from './package-types';

// Card #768: the service-role calls of the package page. The token is a parameter of those calls and
// appears nowhere else: an unexpected database error is logged without anything that looks like it.

const TOKEN_LIKE = /[0-9a-f]{32,}/gi;

async function callRpc<Value>(
  name: string,
  params: Record<string, unknown>,
): Promise<HajjPackageOutcome<Value>> {
  const { data, error } = await getSupabaseAdmin().rpc(name, params);
  if (!error) {
    return accepted(data as Value);
  }
  const refusal = databaseRefusal(error.message, error.details);
  if (refusal) {
    return refused(refusal);
  }
  const message = error.message.replace(TOKEN_LIKE, '[redacted]');
  console.error(`[hajj-package] ${name} failed`, { code: error.code, message });
  throw new Error(`${name} failed`);
}

export function readRegistrationByToken(token: string) {
  return callRpc<HajjPackageRpcState>('rpc_get_hajj_registration_by_token', { p_token: token });
}

/** Card #830: step 1, answered with yes. */
export function reportPackage(token: string, packageId: string, personCount: number) {
  return callRpc<HajjPackageRpcOpen>('rpc_report_hajj_package', {
    p_token: token,
    p_package_id: packageId,
    p_person_count: personCount,
  });
}

/** Card #830: step 2. */
export function submitDetails(token: string, payload: object) {
  return callRpc<HajjPackageRpcOpen>('rpc_submit_hajj_details', {
    p_token: token,
    p_payload: payload,
  });
}

/** Both steps at once, for a client site that is not updated yet (card #830: then remove it). */
export function submitPackage(token: string, payload: object) {
  return callRpc<HajjPackageRpcOpen>('rpc_submit_hajj_package', {
    p_token: token,
    p_payload: payload,
  });
}

export function reportNoPackage(token: string) {
  return callRpc<HajjPackageRpcOpen>('rpc_report_hajj_no_package', { p_token: token });
}

/** The draft folder of the registration's files, made when it has none yet. */
export function ensureUploadDraft(registrationId: string, organizationId: string) {
  return callRpc<string>('rpc_ensure_hajj_registration_draft', {
    p_registration_id: registrationId,
    p_organization_id: organizationId,
  });
}

async function readSeason(
  organizationId: string,
  seasonId: string,
): Promise<HajjPackageSeasonView | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('hajj_seasons')
    .select('slug, label, expected_start_date, max_persons')
    .eq('id', seasonId)
    .eq('organization_id', organizationId)
    .maybeSingle<HajjPackageSeasonView>();
  return error ? null : data;
}

export interface HajjPackageContext {
  season: HajjPackageSeasonView;
  organization: HajjPackageOrganizationView;
}

/** The season and the organization of a registration, whatever the season's status. */
export async function readPackageContext(
  organizationId: string,
  seasonId: string,
): Promise<HajjPackageContext | null> {
  const [organization, season] = await Promise.all([
    findHajjOrganizationById(organizationId),
    readSeason(organizationId, seasonId),
  ]);
  if (!organization || !season) {
    return null;
  }
  const { slug, label, expected_start_date, max_persons } = season;
  return {
    season: { slug, label, expected_start_date, max_persons },
    organization: {
      name: organization.company_name ?? organization.slug,
      email: organization.email,
      phone: organization.phone,
    },
  };
}

const PAGE_ORGANIZATION_COLUMNS =
  'id, slug, company_name, email, phone, hajj_enabled, address, postal_code, city, coc_number, vat_number';

/** An active organization, whether its Hajj module is on or not: the page frame of a mailed link. */
export async function findActivePackageOrganization(
  organizationSlug: string,
): Promise<HajjOrganizationRow | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('organizations')
    .select(PAGE_ORGANIZATION_COLUMNS)
    .eq('slug', organizationSlug)
    .eq('status', 'active')
    .maybeSingle<HajjOrganizationRow>();
  return error ? null : data;
}
