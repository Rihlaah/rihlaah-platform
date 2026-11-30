import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { GuideNotFoundError } from './guide-manage-service';

const HTTP_CONFLICT = 409;
const HTTP_INTERNAL_SERVER_ERROR = 500;
const AUTH_EMAIL_IN_USE_CODES = ['email_exists', 'user_already_exists'];

export class GuideLoginEmailError extends Error {
  readonly status: number;
  readonly publicMessage: string;

  constructor(publicMessage: string, status: number) {
    super(publicMessage);
    this.name = 'GuideLoginEmailError';
    this.publicMessage = publicMessage;
    this.status = status;
  }
}

interface GuideLoginTarget {
  organizationId: string | null;
  authUserId: string | null;
}

async function fetchGuideLoginTarget(guideId: string): Promise<GuideLoginTarget> {
  const { data } = await getSupabaseAdmin()
    .from('guides')
    .select('organization_id, auth_user_id')
    .eq('id', guideId)
    .maybeSingle();

  if (!data) {
    throw new GuideNotFoundError(guideId);
  }
  return { organizationId: data.organization_id, authUserId: data.auth_user_id };
}

/** Organization of a guide, so the route can authorize the caller before touching auth. */
export async function getGuideOrganizationId(guideId: string): Promise<string> {
  const { organizationId } = await fetchGuideLoginTarget(guideId);
  if (!organizationId) {
    throw new GuideNotFoundError(guideId);
  }
  return organizationId;
}

async function fetchCurrentLoginEmail(authUserId: string): Promise<string | undefined> {
  const { data } = await getSupabaseAdmin().auth.admin.getUserById(authUserId);
  return data.user?.email?.toLowerCase();
}

function toLoginEmailError(error: { code?: string; status?: number }): GuideLoginEmailError {
  if (error.code && AUTH_EMAIL_IN_USE_CODES.includes(error.code)) {
    return new GuideLoginEmailError(
      'Dit e-mailadres is al in gebruik door een ander account.',
      HTTP_CONFLICT,
    );
  }
  return new GuideLoginEmailError(
    'Het inlog-e-mailadres kon niet worden bijgewerkt.',
    HTTP_INTERNAL_SERVER_ERROR,
  );
}

/**
 * Sets the sign-in email (auth.users) of a guide. Compares against the real auth email, not
 * guides.email, so an account that already diverged is repaired by saving again.
 * Guides that never activated their account have no auth user; nothing to update then.
 */
export async function updateGuideLoginEmail(guideId: string, newEmail: string): Promise<void> {
  const { authUserId } = await fetchGuideLoginTarget(guideId);
  if (!authUserId) {
    return;
  }

  const email = newEmail.trim().toLowerCase();
  if ((await fetchCurrentLoginEmail(authUserId)) === email) {
    return;
  }

  const { error } = await getSupabaseAdmin().auth.admin.updateUserById(authUserId, {
    email,
    email_confirm: true,
  });
  if (error) {
    throw toLoginEmailError(error);
  }
}
