import 'server-only';

import { provisionAccount } from '@/lib/auth/provision-account';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import {
  AccountRowConflictError,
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
  if (isUniqueViolation(error)) {
    throw new AccountRowConflictError(DUPLICATE_PILGRIM_MESSAGE);
  }
  throw new Error(`Failed to insert the ${what}: ${error.message}`);
}

async function insertPilgrimUserRow(command: PilgrimRowsCommand): Promise<string> {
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
      status: input.status,
      created_by: createdBy,
    })
    .select('id')
    .single();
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

async function removeUserRow(userId: string | null): Promise<void> {
  if (userId) {
    await getSupabaseAdmin().from('users').delete().eq('id', userId);
  }
}

async function insertPilgrimWithUser(command: PilgrimRowsCommand): Promise<string> {
  const existing = await findOrganizationUserRow(command.authUserId, command.input.organization_id);
  const createdUserId = existing ? null : await insertPilgrimUserRow(command);
  try {
    return await insertPilgrimRow(command);
  } catch (error) {
    await removeUserRow(createdUserId);
    throw error;
  }
}

/** Adds a pilgrim to the actor's organization and returns the new pilgrims.id. */
export async function addPilgrim(input: AddPilgrimInput, actor: AuthenticatedUser) {
  const account = await provisionAccount({
    email: input.pilgrim.email,
    organizationId: input.organization_id,
    role: 'pilgrim',
    actorAuthUserId: actor.authUserId,
  });
  const command = { input, authUserId: account.authUserId, createdBy: actor.actorId };
  return withLoginRollback(account, () => insertPilgrimWithUser(command));
}
