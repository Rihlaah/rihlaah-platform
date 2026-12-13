import { resolveOrganizerCaller } from '@/lib/auth/organizer-caller';
import { canActAsOrganizer } from '@/lib/auth/platform-access';
import { provisionAccount, ProvisionAccountError } from '@/lib/auth/provision-account';
import { sendAlert } from '@/lib/monitoring/alert';
import { createSupabaseServerClient } from '@/lib/supabase/server';

import { sendGuideEmail } from './guide-email-handler';
import { upsertGuideRecord, upsertUserRecord } from './guide-profile-creator';

export interface CreateGuideResult {
  success: boolean;
  message: string;
  guideId?: string;
}

interface GuideFormData {
  email: string;
  first_name: string;
  last_name: string;
  [key: string]: unknown;
}

interface AuthorizedCaller {
  actorId: string | null;
  authUserId: string;
}

const ACCOUNT_FAILED_MESSAGE =
  'Het account van de begeleider kon niet worden aangemaakt. Probeer het later opnieuw.';

async function verifyCallerAuthorization(
  organizationId: string,
): Promise<AuthorizedCaller | CreateGuideResult> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return { success: false, message: 'Niet geautoriseerd. Log opnieuw in.' };
  }

  const caller = await resolveOrganizerCaller(supabase, user.id);
  if (!caller) {
    return { success: false, message: 'Je gebruikersprofiel kon niet worden gevonden.' };
  }

  if (!canActAsOrganizer(caller.roles)) {
    return { success: false, message: 'Alleen organisatoren kunnen begeleiders toevoegen.' };
  }

  if (caller.organizationId !== organizationId) {
    return {
      success: false,
      message: 'Je kunt alleen begeleiders toevoegen voor je eigen organisatie.',
    };
  }

  return { actorId: caller.actorId, authUserId: user.id };
}

// The guide flow mails the owner itself (activation or guide-added mail), so
// the backend's "added to an organization" notice would be a second mail.
async function resolveAuthUserId(
  email: string,
  organizationId: string,
  actorAuthUserId: string,
): Promise<{ authUserId: string; shouldSendActivation: boolean }> {
  const account = await provisionAccount({
    email,
    organizationId,
    role: 'guide',
    actorAuthUserId,
    notifyExistingOwner: false,
  });
  return { authUserId: account.authUserId, shouldSendActivation: account.neverSignedIn };
}

function describeUnexpectedError(error: unknown): string {
  if (error instanceof ProvisionAccountError) {
    return ACCOUNT_FAILED_MESSAGE;
  }
  return error instanceof Error ? error.message : 'Er is een onverwachte fout opgetreden.';
}

export async function createGuide(
  organizationId: string,
  formData: GuideFormData,
): Promise<CreateGuideResult> {
  try {
    const authResult = await verifyCallerAuthorization(organizationId);
    if ('success' in authResult) {
      return authResult;
    }

    const { authUserId, shouldSendActivation } = await resolveAuthUserId(
      formData.email,
      organizationId,
      authResult.authUserId,
    );

    await upsertUserRecord({
      authUserId,
      organizationId,
      formData,
      createdByUserId: authResult.actorId,
    });

    const guideId = await upsertGuideRecord({
      authUserId,
      organizationId,
      formData,
      createdByUserId: authResult.actorId,
    });

    const message = await sendGuideEmail({
      organizationId,
      authUserId,
      email: formData.email,
      firstName: formData.first_name,
      shouldSendActivation,
    });

    return { success: true, message, guideId };
  } catch (error: unknown) {
    void sendAlert({
      severity: 'P3',
      eventKey: 'actions.create-guide.unhandled',
      title: 'Unhandled error creating a guide',
      organizationId,
    });
    return { success: false, message: describeUnexpectedError(error) };
  }
}
