import { resolveOrganizerCaller } from '@/lib/auth/organizer-caller';
import { canActAsOrganizer } from '@/lib/auth/platform-access';
import { sendAlert } from '@/lib/monitoring/alert';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { createSupabaseServerClient } from '@/lib/supabase/server';

import type { SupabaseClient } from '@supabase/supabase-js';

export interface UpdateStatusResult {
  success: boolean;
  message: string;
}

async function getRequestingUser(): Promise<{
  authUserId: string;
  userClient: SupabaseClient;
} | null> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return null;
  }
  return { authUserId: user.id, userClient: supabase };
}

async function fetchUserWithOrg(
  field: 'auth_user_id' | 'id',
  value: string,
): Promise<{ id: string; organization_id: string; role: string[] } | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('users')
    .select('id, organization_id, role')
    .eq(field, value)
    .single();

  if (error || !data) {
    return null;
  }
  return data as { id: string; organization_id: string; role: string[] };
}

type AuthorizedTarget = { id: string; organization_id: string; role: string[] };

async function authorizeStatusChange(
  targetUserId: string,
): Promise<AuthorizedTarget | UpdateStatusResult> {
  const requesting = await getRequestingUser();
  if (!requesting) {
    return { success: false, message: 'Niet geautoriseerd. Log opnieuw in.' };
  }

  const targetUser = await fetchUserWithOrg('id', targetUserId);
  const requestingUser = await resolveOrganizerCaller(
    requesting.userClient,
    requesting.authUserId,
    targetUser?.organization_id,
  );

  if (!requestingUser) {
    return { success: false, message: 'Je gebruikersprofiel kon niet worden gevonden.' };
  }

  if (!canActAsOrganizer(requestingUser.roles)) {
    return { success: false, message: 'Alleen organisatoren mogen accounts aanpassen.' };
  }

  if (!targetUser) {
    return { success: false, message: 'Gebruiker niet gevonden.' };
  }

  if (requestingUser.organizationId !== targetUser.organization_id) {
    return {
      success: false,
      message: 'Je hebt geen toegang om accounts van andere organisaties aan te passen.',
    };
  }

  return targetUser;
}

function isAuthorizationFailure(
  result: AuthorizedTarget | UpdateStatusResult,
): result is UpdateStatusResult {
  return 'success' in result;
}

async function applyStatusUpdate(
  targetUserId: string,
  status: 'active' | 'inactive' | 'pending',
): Promise<UpdateStatusResult> {
  const { error } = await getSupabaseAdmin()
    .from('users')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', targetUserId);

  if (error) {
    void sendAlert({
      severity: 'P3',
      eventKey: 'actions.update-pilgrim-user-status.unhandled',
      title: 'Unhandled error updating a pilgrim user status',
      context: { userId: targetUserId, reason: 'db_error' },
    });
    return {
      success: false,
      message: 'Er is een fout opgetreden bij het bijwerken van de status.',
    };
  }

  return { success: true, message: 'Status succesvol bijgewerkt.' };
}

export async function updatePilgrimUserStatus(
  targetUserId: string,
  status: 'active' | 'inactive' | 'pending',
): Promise<UpdateStatusResult> {
  try {
    const authorization = await authorizeStatusChange(targetUserId);
    if (isAuthorizationFailure(authorization)) {
      return authorization;
    }

    return await applyStatusUpdate(targetUserId, status);
  } catch (error) {
    void sendAlert({
      severity: 'P3',
      eventKey: 'actions.update-pilgrim-user-status.unhandled',
      title: 'Unhandled error updating a pilgrim user status',
      context: { userId: targetUserId, reason: 'exception' },
    });
    throw error;
  }
}
