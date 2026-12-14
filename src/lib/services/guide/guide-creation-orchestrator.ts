import { resolveOrganizerCaller } from '@/lib/auth/organizer-caller';
import { canActAsOrganizer } from '@/lib/auth/platform-access';
import { provisionAccount, ProvisionAccountError } from '@/lib/auth/provision-account';
import { sendAlert } from '@/lib/monitoring/alert';
import { createSupabaseServerClient } from '@/lib/supabase/server';

import { sendGuideEmail } from './guide-email-handler';
import { GUIDE_MESSAGES } from './guide-messages';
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

const ACCOUNT_FAILED_MESSAGE = GUIDE_MESSAGES.accountFailed;

async function verifyCallerAuthorization(
  organizationId: string,
): Promise<AuthorizedCaller | CreateGuideResult> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return { success: false, message: GUIDE_MESSAGES.notAuthorized };
  }

  const caller = await resolveOrganizerCaller(supabase, user.id);
  if (!caller) {
    return { success: false, message: GUIDE_MESSAGES.profileNotFound };
  }

  if (!canActAsOrganizer(caller.roles)) {
    return { success: false, message: GUIDE_MESSAGES.onlyOrganizers };
  }

  if (caller.organizationId !== organizationId) {
    return {
      success: false,
      message: GUIDE_MESSAGES.ownOrganization,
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
  return error instanceof Error ? error.message : GUIDE_MESSAGES.unexpected;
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
