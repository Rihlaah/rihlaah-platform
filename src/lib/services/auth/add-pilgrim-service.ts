import 'server-only';

import { throwIfAppDisabled } from '@/lib/auth/app-disabled';
import {
  provisionAccount,
  ProvisionAccountError,
  type ProvisionAccountInput,
  type ProvisionedAccount,
} from '@/lib/auth/provision-account';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import {
  AccountRowConflictError,
  type ExistingUserRow,
  findOrganizationUserRow,
  isUniqueViolation,
  withLoginRollback,
} from './provisioned-login';

import type { AuthenticatedUser } from '@/lib/services/trip/trip-auth-guard';
import type { AddPilgrimInput } from '@/lib/validations/account.schema';

/**
 * Card #587: "Nieuwe pelgrim" server side. The route has authorized the
 * actor for `input.organization_id`. The login comes from provision-account,
 * the users and pilgrims rows are written with the service client, and the
 * outcome never tells the caller whether the address had a login. Like the
 * old browser flow, no activation mail is sent here (that follows the trip
 * window, or the organizer's "Activatielink opnieuw versturen").
 */

const DUPLICATE_PILGRIM_MESSAGE =
  'Er bestaat al een pelgrim met dit e-mailadres. Update het profiel van de huidige pelgrim, of gebruik een nieuw e-mailadres.';

interface PilgrimRowsCommand {
  input: AddPilgrimInput;
  authUserId: string;
  createdBy: string | null;
}

function failOnInsert(error: { code?: string; message: string }, what: string): never {
  throwIfAppDisabled(error);
  if (isUniqueViolation(error)) {
    throw new AccountRowConflictError(DUPLICATE_PILGRIM_MESSAGE);
  }
  throw new Error(`Failed to insert the ${what}: ${error.message}`);
}

// null: a racing request inserted the users row of this login first; it is used as is.
async function insertPilgrimUserRow(command: PilgrimRowsCommand): Promise<string | null> {
  const { input, authUserId, createdBy } = command;
  const { data, error } = await getSupabaseAdmin()
    .from('users')
    .insert({
      auth_user_id: authUserId,
      email: input.pilgrim.email,
      first_name: input.pilgrim.first_name,
      last_name: input.pilgrim.last_name,
      role: ['pilgrim'],
      organization_id: input.organization_id,
      // Off until the access rule grants a trip (card #826), whatever the caller asked.
      status: 'inactive',
      deactivated_reason: 'no_app_access',
      created_by: createdBy,
    })
    .select('id')
    .single();
  if (error && isUniqueViolation(error)) {
    return null;
  }
  if (error) {
    failOnInsert(error, 'users row');
  }
  return (data as { id: string }).id;
}

async function insertPilgrimRow(command: PilgrimRowsCommand): Promise<string> {
  const now = new Date().toISOString();
  const { data, error } = await getSupabaseAdmin()
    .from('pilgrims')
    .insert({
      ...command.input.pilgrim,
      is_staff: command.input.is_staff,
      organization_id: command.input.organization_id,
      auth_user_id: command.authUserId,
      created_at: now,
      updated_at: now,
    })
    .select('id')
    .single();
  if (error) {
    failOnInsert(error, 'pilgrim row');
  }
  return (data as { id: string }).id;
}

async function writeRoles(userId: string, role: string[]): Promise<void> {
  const { error } = await getSupabaseAdmin().from('users').update({ role }).eq('id', userId);
  if (error) {
    throwIfAppDisabled(error);
    throw new Error(`Failed to update the roles: ${error.message}`);
  }
}

// Card #869: a guide or organizer who is added as a pilgrim keeps their roles. Without the
// pilgrim role the app would not show them the trip.
async function addPilgrimRole({
  id,
  role,
}: ExistingUserRow): Promise<(() => Promise<void>) | null> {
  const roles = role ?? [];
  if (roles.includes('pilgrim')) {
    return null;
  }
  await writeRoles(id, [...roles, 'pilgrim']);
  return () => writeRoles(id, roles);
}

/** Gives the login a users row with the pilgrim role; the answer undoes what this request did. */
async function ensurePilgrimUserRow(command: PilgrimRowsCommand) {
  const existing = await findOrganizationUserRow(command.authUserId, command.input.organization_id);
  if (existing) {
    return addPilgrimRole(existing);
  }
  const createdUserId = await insertPilgrimUserRow(command);
  return () => removeUserRow(createdUserId);
}

async function removeUserRow(userId: string | null): Promise<void> {
  if (userId) {
    await getSupabaseAdmin().from('users').delete().eq('id', userId);
  }
}

/** True when a pilgrims row of this login exists in the organization (stored by any request). */
async function pilgrimRowStored(command: PilgrimRowsCommand): Promise<boolean> {
  const { data } = await getSupabaseAdmin()
    .from('pilgrims')
    .select('id')
    .eq('auth_user_id', command.authUserId)
    .eq('organization_id', command.input.organization_id)
    .maybeSingle();
  return Boolean(data);
}

// A failed insert is a lost race when another request already stored the
// pilgrim of this address: answer the same conflict as a plain duplicate.
async function asLostRace(command: PilgrimRowsCommand, error: unknown): Promise<unknown> {
  if (error instanceof AccountRowConflictError || !(await pilgrimRowStored(command))) {
    return error;
  }
  return new AccountRowConflictError(DUPLICATE_PILGRIM_MESSAGE);
}

async function insertPilgrimWithUser(command: PilgrimRowsCommand): Promise<string> {
  const undoUserRow = await ensurePilgrimUserRow(command);
  try {
    return await insertPilgrimRow(command);
  } catch (error) {
    // The users row stays when a stored pilgrim (the racer's) relies on it.
    if (!(await pilgrimRowStored(command))) {
      await undoUserRow?.();
    }
    throw await asLostRace(command, error);
  }
}

const FIRST_RETRY_DELAY_MS = 150;
const SECOND_RETRY_DELAY_MS = 400;
const PROVISION_RETRY_DELAYS_MS = [FIRST_RETRY_DELAY_MS, SECOND_RETRY_DELAY_MS];
const HTTP_SERVER_ERROR = 500;

function isTransientProvisionFailure(error: unknown): boolean {
  return (
    error instanceof ProvisionAccountError &&
    (error.status >= HTTP_SERVER_ERROR || error.status === 0)
  );
}

// Find-or-create is idempotent, so a server error (two parallel creates of one
// address can make the loser's lookup miss for a moment) is retried briefly.
async function provisionWithRetry(input: ProvisionAccountInput): Promise<ProvisionedAccount> {
  for (const delayMs of PROVISION_RETRY_DELAYS_MS) {
    try {
      return await provisionAccount(input);
    } catch (error) {
      if (!isTransientProvisionFailure(error)) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  return provisionAccount(input);
}

/** Adds a pilgrim to the actor's organization and returns the new pilgrims.id. */
export async function addPilgrim(input: AddPilgrimInput, actor: AuthenticatedUser) {
  const account = await provisionWithRetry({
    email: input.pilgrim.email,
    organizationId: input.organization_id,
    role: 'pilgrim',
    actorAuthUserId: actor.authUserId,
  });
  const command = { input, authUserId: account.authUserId, createdBy: actor.actorId };
  return withLoginRollback(
    account,
    () => insertPilgrimWithUser(command),
    () => pilgrimRowStored(command),
  );
}
