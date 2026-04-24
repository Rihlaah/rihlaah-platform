import { hasRole } from '@/lib/helpers/role-utils';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { createSupabaseServerClient } from '@/lib/supabase/server';

import { createAuthUser, findAuthUserByEmail } from './auth-user-finder';
import { sendGuideEmail } from './guide-email-handler';
import { upsertGuideRecord, upsertUserRecord } from './guide-profile-creator';

export interface CreateGuideResult {
  success: boolean;
  message: string;
  guideId?: string;
}

interface GuideFormData {
  email: string;
  voornaam: string;
  achternaam: string;
  [key: string]: unknown;
}

async function verifyCallerAuthorization(
  organisatieId: string,
): Promise<{ userId: string } | CreateGuideResult> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return { success: false, message: 'Niet geautoriseerd. Log opnieuw in.' };
  }

  const admin = getSupabaseAdmin();
  const { data: dbUser, error: dbError } = await admin
    .from('users')
    .select('id, role, organisatie_id')
    .eq('auth_user_id', user.id)
    .single();

  if (dbError || !dbUser) {
    return { success: false, message: 'Je gebruikersprofiel kon niet worden gevonden.' };
  }

  if (!hasRole(dbUser.role, 'organisator') && !hasRole(dbUser.role, 'admin')) {
    return { success: false, message: 'Alleen organisatoren kunnen begeleiders toevoegen.' };
  }

  if (!hasRole(dbUser.role, 'admin') && dbUser.organisatie_id !== organisatieId) {
    return {
      success: false,
      message: 'Je kunt alleen begeleiders toevoegen voor je eigen organisatie.',
    };
  }

  return { userId: dbUser.id };
}

async function resolveAuthUserId(
  email: string,
): Promise<{ authUserId: string; shouldSendActivation: boolean }> {
  const searchResult = await findAuthUserByEmail(email);

  if (searchResult.isNewUser) {
    const authUserId = await createAuthUser(email);
    return { authUserId, shouldSendActivation: true };
  }

  return {
    authUserId: searchResult.authUserId!,
    shouldSendActivation: searchResult.shouldSendActivation,
  };
}

export async function createGuide(
  organisatieId: string,
  formData: GuideFormData,
): Promise<CreateGuideResult> {
  try {
    const authResult = await verifyCallerAuthorization(organisatieId);
    if ('success' in authResult) {
      return authResult;
    }

    const { authUserId, shouldSendActivation } = await resolveAuthUserId(formData.email);

    await upsertUserRecord({
      authUserId,
      organisatieId,
      formData,
      createdByUserId: authResult.userId,
    });

    const guideId = await upsertGuideRecord({
      authUserId,
      organisatieId,
      formData,
      createdByUserId: authResult.userId,
    });

    const message = await sendGuideEmail({
      organisatieId,
      email: formData.email,
      firstName: formData.voornaam,
      shouldSendActivation,
    });

    return { success: true, message, guideId };
  } catch (error: unknown) {
    console.error('[guide-creation] Unexpected error:', error);
    const message =
      error instanceof Error ? error.message : 'Er is een onverwachte fout opgetreden.';
    return { success: false, message };
  }
}
