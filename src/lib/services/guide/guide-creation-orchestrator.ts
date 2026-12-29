import { isAppDisabled } from '@/lib/auth/app-disabled';
import { resolveOrganizerCaller } from '@/lib/auth/organizer-caller';
import { canActAsOrganizer } from '@/lib/auth/platform-access';
import {
  provisionAccount,
  ProvisionAccountError,
  type ProvisionedAccount,
} from '@/lib/auth/provision-account';
import { sendAlert } from '@/lib/monitoring/alert';
import { withLoginRollback } from '@/lib/services/auth/provisioned-login';
import { createSupabaseServerClient } from '@/lib/supabase/server';

import { sendGuideEmail } from './guide-email-handler';
import { GUIDE_MESSAGES } from './guide-messages';
import {
  createdLoginInUse,
  upsertGuideRecord,
  type UpsertUserInput,
  upsertUserRecord,
} from './guide-profile-creator';

export interface CreateGuideResult {
  success: boolean;
  message: string;
  guideId?: string;
  /** Card #819: added, but the app has no account pages, so no activation mail went out. */
  accountPagesMissing?: true;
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

  const caller = await resolveOrganizerCaller(supabase, user.id, organizationId);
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
function provisionGuideLogin(
  email: string,
  organizationId: string,
  actorAuthUserId: string,
): Promise<ProvisionedAccount> {
  return provisionAccount({
    email,
    organizationId,
    role: 'guide',
    actorAuthUserId,
    notifyExistingOwner: false,
  });
}

// A begeleider that cannot be stored must not leave a login behind that this very
// request made. Card #817: in a company with its own app this happens when the
// address is still a begeleider on the Rihlaah login.
function storeGuide(account: ProvisionedAccount, input: UpsertUserInput): Promise<string> {
  let ownUserRowId: string | null = null;
  return withLoginRollback(
    account,
    async () => {
      const user = await upsertUserRecord(input);
      ownUserRowId = user.inserted ? user.userId : null;
      return upsertGuideRecord(input);
    },
    () => createdLoginInUse({ authUserId: input.authUserId, ownUserRowId }),
  );
}

function describeUnexpectedError(error: unknown): string {
  if (isAppDisabled(error)) {
    return GUIDE_MESSAGES.appDisabled;
  }
  if (error instanceof ProvisionAccountError) {
    return ACCOUNT_FAILED_MESSAGE;
  }
  return error instanceof Error ? error.message : GUIDE_MESSAGES.unexpected;
}

function addedGuide(message: string, guideId: string): CreateGuideResult {
  const noMail = message === GUIDE_MESSAGES.addedWithoutAccountPages;
  return { success: true, message, guideId, ...(noMail ? { accountPagesMissing: true } : {}) };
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

    const account = await provisionGuideLogin(
      formData.email,
      organizationId,
      authResult.authUserId,
    );

    const guideId = await storeGuide(account, {
      authUserId: account.authUserId,
      organizationId,
      formData,
      createdByUserId: authResult.actorId,
    });

    const message = await sendGuideEmail({
      organizationId,
      authUserId: account.authUserId,
      email: formData.email,
      firstName: formData.first_name,
      shouldSendActivation: account.neverSignedIn,
      appId: account.appId,
    });

    return addedGuide(message, guideId);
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
