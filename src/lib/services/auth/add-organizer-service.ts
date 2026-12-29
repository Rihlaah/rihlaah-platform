import 'server-only';

import { provisionAccount } from '@/lib/auth/provision-account';
import { APP_ORGANIZER_ROLE } from '@/lib/helpers/role-utils';
import { sendAlert } from '@/lib/monitoring/alert';
import { sendOrganizerActivationToUser } from '@/lib/services/auth/organizer-activation-service';
import { companyRolesOfAddress } from '@/lib/services/mobile-organizer/platform-staff';
import { assertOrganizerLimitNotReached } from '@/lib/services/organization/organizer-manage-service';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import {
  AccountRowConflictError,
  type ExistingUserRow,
  findOrganizationUserRow,
  isUniqueViolation,
  withLoginRollback,
} from './provisioned-login';

import type { AuthenticatedUser } from '@/lib/services/trip/trip-auth-guard';
import type { AddOrganizerInput } from '@/lib/validations/account.schema';

/**
 * Card #587: "add organizer" on Mijn organisatie, server side. The route has
 * authorized the actor for `input.organization_id`. The login comes from
 * provision-account, the users row is written with the service client, and
 * the outcome never tells the caller whether the address had a login.
 */

const MOBILE_ORGANIZER_MESSAGE =
  'Deze persoon is al mobiele organisator van je organisatie. Verwijder eerst die rol en voeg de persoon daarna toe als organisator.';

const DUPLICATE_ORGANIZER_MESSAGE =
  'Er bestaat al een organisator met dit e-mailadres. Update het profiel van de huidige organisator, of gebruik een nieuw e-mailadres.';

interface OrganizerRowCommand {
  input: AddOrganizerInput;
  authUserId: string;
  createdBy: string | null;
}

function organizerProfileFields(input: AddOrganizerInput) {
  return {
    first_name: input.first_name,
    last_name: input.last_name,
    mobile: input.mobile,
    status: input.status,
    updated_at: new Date().toISOString(),
  };
}

async function addOrganizerRole(row: ExistingUserRow, input: AddOrganizerInput): Promise<string> {
  const roles = row.role ?? [];
  const nextRoles = roles.includes('organizer') ? roles : [...roles, 'organizer'];
  const { error } = await getSupabaseAdmin()
    .from('users')
    .update({ ...organizerProfileFields(input), role: nextRoles })
    .eq('id', row.id);
  if (error) {
    throw new Error(`Failed to add the organizer role: ${error.message}`);
  }
  return row.id;
}

async function insertOrganizerRow(command: OrganizerRowCommand): Promise<string> {
  const { input, authUserId, createdBy } = command;
  const { data, error } = await getSupabaseAdmin()
    .from('users')
    .insert({
      ...organizerProfileFields(input),
      auth_user_id: authUserId,
      email: input.email,
      role: ['organizer'],
      organization_id: input.organization_id,
      created_by: createdBy,
    })
    .select('id')
    .single();
  if (error) {
    if (isUniqueViolation(error)) {
      throw new AccountRowConflictError(DUPLICATE_ORGANIZER_MESSAGE);
    }
    throw new Error(`Failed to insert the organizer row: ${error.message}`);
  }
  return (data as { id: string }).id;
}

async function upsertOrganizerRow(command: OrganizerRowCommand): Promise<string> {
  const existing = await findOrganizationUserRow(command.authUserId, command.input.organization_id);
  return existing ? addOrganizerRole(existing, command.input) : insertOrganizerRow(command);
}

async function sendActivationQuietly(userId: string, input: AddOrganizerInput): Promise<void> {
  const result = await sendOrganizerActivationToUser({
    userId,
    email: input.email,
    firstName: input.first_name,
    organizationId: input.organization_id,
  });
  if (!result.success) {
    void sendAlert({
      severity: 'P3',
      eventKey: 'api.organisatoren.add.activation-mail-failed',
      title: 'Organizer added but the activation mail failed',
      organizationId: input.organization_id,
    });
  }
}

// Card #817: the two roles never go together in one company. The app organizer
// row may be on another login, so the rows are matched by address.
async function assertNotMobileOrganizer(input: AddOrganizerInput): Promise<void> {
  const roles = await companyRolesOfAddress(input.organization_id, input.email);
  if (roles.includes(APP_ORGANIZER_ROLE)) {
    throw new AccountRowConflictError(MOBILE_ORGANIZER_MESSAGE);
  }
}

/** Adds an organizer to the actor's organization. Throws on refusal or failure. */
export async function addOrganizer(input: AddOrganizerInput, actor: AuthenticatedUser) {
  await assertOrganizerLimitNotReached(input.organization_id);
  await assertNotMobileOrganizer(input);
  const account = await provisionAccount({
    email: input.email,
    organizationId: input.organization_id,
    role: 'organizer',
    actorAuthUserId: actor.authUserId,
  });
  const command = { input, authUserId: account.authUserId, createdBy: actor.actorId };
  const userId = await withLoginRollback(account, () => upsertOrganizerRow(command));
  if (account.neverSignedIn) {
    await sendActivationQuietly(userId, input);
  }
}
