import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { MollieConnectError } from './mollie-connect-errors';

import type { MollieMethodStatuses } from './mollie-account-api';
import type { MollieOnboardingStatus } from '@/lib/types';

// The organization row the connect flow reads and the Mollie status columns
// it writes. Writes go through the service role: a trigger blocks organisers
// from changing payment_processor and mollie_* themselves.

const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;

const CONNECT_COLUMNS = [
  'id',
  'company_name',
  'slug',
  'payment_processor',
  'mollie_organization_id',
  'mollie_organization_name',
  'mollie_profile_id',
  'mollie_onboarding_status',
  'mollie_can_receive_payments',
  'mollie_methods',
  'mollie_connected_at',
  'mollie_disconnected_reason',
].join(', ');

export interface ConnectOrganization {
  id: string;
  company_name: string | null;
  slug: string | null;
  payment_processor: string | null;
  mollie_organization_id: string | null;
  mollie_organization_name: string | null;
  mollie_profile_id: string | null;
  mollie_onboarding_status: MollieOnboardingStatus | null;
  mollie_can_receive_payments: boolean | null;
  mollie_methods: Record<string, string> | null;
  mollie_connected_at: string | null;
  mollie_disconnected_reason: string | null;
}

export interface MollieAccountStatus {
  onboardingStatus: MollieOnboardingStatus;
  canReceivePayments: boolean;
  methods: MollieMethodStatuses;
}

export async function loadConnectOrganization(
  organizationId: string,
): Promise<ConnectOrganization> {
  const { data, error } = await getSupabaseAdmin()
    .from('organizations')
    .select(CONNECT_COLUMNS)
    .eq('id', organizationId)
    .maybeSingle<ConnectOrganization>();
  if (error) {
    throw new Error(`organizations select failed: ${error.message}`);
  }
  if (!data) {
    throw new MollieConnectError('Organisatie niet gevonden', HTTP_NOT_FOUND);
  }
  return data;
}

export function assertOrganizationUsesMollie(organization: ConnectOrganization): void {
  if (organization.payment_processor !== 'mollie') {
    throw new MollieConnectError('Mollie is niet actief voor deze organisatie', HTTP_FORBIDDEN);
  }
}

export async function loadMollieOrganization(organizationId: string): Promise<ConnectOrganization> {
  const organization = await loadConnectOrganization(organizationId);
  assertOrganizationUsesMollie(organization);
  return organization;
}

export function isMollieConnected(organization: ConnectOrganization): boolean {
  return Boolean(organization.mollie_organization_id && organization.mollie_profile_id);
}

async function updateOrganization(
  organizationId: string,
  values: Record<string, unknown>,
): Promise<void> {
  const { error } = await getSupabaseAdmin()
    .from('organizations')
    .update(values)
    .eq('id', organizationId);
  if (error) {
    throw new Error(`organizations update failed: ${error.message}`);
  }
}

export function persistMollieMethods(
  organizationId: string,
  methods: MollieMethodStatuses,
): Promise<void> {
  return updateOrganization(organizationId, { mollie_methods: methods });
}

export function persistMollieAccountStatus(
  organizationId: string,
  status: MollieAccountStatus,
): Promise<void> {
  return updateOrganization(organizationId, {
    mollie_onboarding_status: status.onboardingStatus,
    mollie_can_receive_payments: status.canReceivePayments,
    mollie_methods: status.methods,
  });
}

export interface MollieProfileContact {
  email: string | null;
  mobile: string | null;
}

// The organiser who started the connect flow: their email and mobile go on a
// Mollie website profile created for an account that has none.
export async function loadProfileContact(
  organizationId: string,
  authUserId: string,
): Promise<MollieProfileContact | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('users')
    .select('email, mobile')
    .eq('organization_id', organizationId)
    .eq('auth_user_id', authUserId)
    .maybeSingle<MollieProfileContact>();
  if (error) {
    throw new Error(`users select failed: ${error.message}`);
  }
  return data;
}
