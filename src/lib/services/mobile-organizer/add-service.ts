import 'server-only';

import { throwIfAppDisabled } from '@/lib/auth/app-disabled';
import { provisionAccount } from '@/lib/auth/provision-account';
import { sendBrandedGuideActivationEmail } from '@/lib/email';
import { APP_ORGANIZER_ROLE, hasAnyRole } from '@/lib/helpers/role-utils';
import { sendAlert } from '@/lib/monitoring/alert';
import { issueActivationLinkForAuthUser } from '@/lib/services/auth/account-activation-service';
import { isUniqueViolation, withLoginRollback } from '@/lib/services/auth/provisioned-login';
import { getOrganizationBranding } from '@/lib/services/branding/branding-service';
import { createdLoginInUse } from '@/lib/services/guide/guide-profile-creator';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { MobileOrganizerError } from './errors';
import { type AddressRow, companyRowsOfAddress } from './platform-staff';

import type { AuthenticatedUser } from '@/lib/services/trip/trip-auth-guard';
import type { AddMobileOrganizerInput } from '@/lib/validations/account.schema';

/** Roles of the platform, which never go together with the app organizer role. */
const PLATFORM_STAFF_ROLES = ['organizer', 'marketer', 'admin'];
const ROLE_MIX_CODE = '23514';
const ROLE_MIX_DETAIL = 'role_mix';

interface RowCommand {
  input: AddMobileOrganizerInput;
  authUserId: string;
  createdBy: string | null;
}

interface UserRow extends AddressRow {
  id: string;
}

interface WriteError {
  code?: string;
  message: string;
  details?: string | null;
}

function refuseWrite(error: WriteError): never {
  throwIfAppDisabled(error);
  if (error.code === ROLE_MIX_CODE && error.details?.includes(ROLE_MIX_DETAIL)) {
    throw new MobileOrganizerError('alreadyOrganizer');
  }
  if (isUniqueViolation(error)) {
    throw new MobileOrganizerError('duplicate');
  }
  throw new Error(`Failed to store the app organizer row: ${error.message}`);
}

async function findRowOfLogin({ input, authUserId }: RowCommand): Promise<UserRow | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('users')
    .select('id, role, status')
    .eq('auth_user_id', authUserId)
    .eq('organization_id', input.organization_id)
    .maybeSingle();
  if (error) {
    throw new Error(`Failed to look up the users row: ${error.message}`);
  }
  return data as UserRow | null;
}

// Card #817: the new role gives app access, so on a row that is not active the
// organizer is asked first, as for a status change.
function refuseUnconfirmedRow(row: AddressRow, { confirm_shared_access }: AddMobileOrganizerInput) {
  const roles = row.role ?? [];
  if (row.status !== 'active' && !roles.includes(APP_ORGANIZER_ROLE) && !confirm_shared_access) {
    throw new MobileOrganizerError('sharedAccess');
  }
}

// The status is shared by every role of the row. A pilgrim-only row follows the
// trip window, which no longer applies, so it becomes active. A begeleider's
// status was set by hand and stays.
function statusPatch(roles: string[]): { status?: 'active' } {
  return roles.every((role) => role === 'pilgrim') ? { status: 'active' } : {};
}

async function addRoleToRow(row: UserRow, input: AddMobileOrganizerInput): Promise<void> {
  const roles = row.role ?? [];
  if (roles.includes(APP_ORGANIZER_ROLE)) {
    throw new MobileOrganizerError('alreadyMobileOrganizer');
  }
  if (hasAnyRole(roles, PLATFORM_STAFF_ROLES)) {
    throw new MobileOrganizerError('alreadyOrganizer');
  }
  refuseUnconfirmedRow(row, input);
  const { error } = await getSupabaseAdmin()
    .from('users')
    .update({
      role: [...roles, APP_ORGANIZER_ROLE],
      ...statusPatch(roles),
      updated_at: new Date().toISOString(),
    })
    .eq('id', row.id);
  if (error) {
    refuseWrite(error);
  }
}

async function insertRow({ input, authUserId, createdBy }: RowCommand): Promise<void> {
  const { error } = await getSupabaseAdmin()
    .from('users')
    .insert({
      auth_user_id: authUserId,
      organization_id: input.organization_id,
      email: input.email,
      first_name: input.first_name,
      last_name: input.last_name,
      role: [APP_ORGANIZER_ROLE],
      status: 'active',
      created_by: createdBy,
    });
  if (error) {
    refuseWrite(error);
  }
}

async function storeRow(command: RowCommand): Promise<void> {
  const row = await findRowOfLogin(command);
  await (row ? addRoleToRow(row, command.input) : insertRow(command));
}

function alertActivationFailure(organizationId: string): void {
  void sendAlert({
    severity: 'P3',
    eventKey: 'api.mobile-organizers.add.activation-mail-failed',
    title: 'Mobile organizer added but the activation mail failed',
    organizationId,
  });
}

export interface AddMobileOrganizerResult {
  /** Card #819: the own app has no account pages, so no activation mail went out. */
  accountPagesMissing?: true;
}

/** The activation of the app, in the company's style. The add itself stays done. */
async function sendActivation({
  input,
  authUserId,
}: RowCommand): Promise<AddMobileOrganizerResult> {
  const organizationId = input.organization_id;
  try {
    const activation = await issueActivationLinkForAuthUser(authUserId, organizationId);
    if (activation.kind !== 'issued') {
      return activation.kind === 'account_pages_missing' ? { accountPagesMissing: true } : {};
    }
    const { branding } = await getOrganizationBranding(organizationId);
    const result = await sendBrandedGuideActivationEmail({
      to: input.email,
      firstName: input.first_name,
      activationLink: activation.link,
      branding,
      organizationId,
      isOrganizer: false,
      ...(activation.app ? { app: activation.app } : {}),
      ...(activation.platformLogin ? { platformLogin: true } : {}),
    });
    if (!result.success) {
      alertActivationFailure(organizationId);
    }
  } catch (error) {
    console.error('[mobile-organizers] activation mail failed:', error);
    alertActivationFailure(organizationId);
  }
  return {};
}

/** Adds a mobile organizer to the actor's company. Throws on refusal or failure. */
export async function addMobileOrganizer(
  input: AddMobileOrganizerInput,
  actor: AuthenticatedUser,
): Promise<AddMobileOrganizerResult> {
  const rows = await companyRowsOfAddress(input.organization_id, input.email);
  const roles = rows.flatMap((row) => row.role ?? []);
  if (hasAnyRole(roles, PLATFORM_STAFF_ROLES)) {
    throw new MobileOrganizerError('alreadyOrganizer');
  }
  // Asked before provisioning, which would already mail an "added" notice.
  rows.forEach((row) => refuseUnconfirmedRow(row, input));
  const account = await provisionAccount({
    email: input.email,
    organizationId: input.organization_id,
    role: APP_ORGANIZER_ROLE,
    actorAuthUserId: actor.authUserId,
  });
  const command = { input, authUserId: account.authUserId, createdBy: actor.actorId };
  await withLoginRollback(
    account,
    () => storeRow(command),
    () => createdLoginInUse({ authUserId: account.authUserId, ownUserRowId: null }),
  );
  return account.neverSignedIn ? sendActivation(command) : {};
}
