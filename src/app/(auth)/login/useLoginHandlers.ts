'use client';

import { useRouter } from 'next/navigation';

import {
  ADMIN_ORG_PICKER_PATH,
  MARKETER_HOME_PATH,
  MARKETER_ROLE,
  resolvePlatformAccess,
} from '@/lib/auth/platform-access';
import { resolveSafeNextPath, WEB_ACCESS_DENIED_MESSAGE } from '@/lib/auth/session-guard';
import { updateLastLogin } from '@/lib/auth-utils';
import { userService } from '@/lib/database';
import { filterWebAccessibleRoles } from '@/lib/helpers/role-utils';
import {
  ACCOUNT_INACTIVE_MESSAGE,
  MFA_REQUIRED_CODE,
  signInThroughGateway,
} from '@/lib/services/auth/flows/sign-in-client';
import { syncLocaleAfterSignIn } from '@/lib/services/locale/locale-preference-client';
import { setCurrentOrganizationId } from '@/lib/storage/organization-storage';
import { setCurrentRole } from '@/lib/storage/role-storage';
import { supabase } from '@/lib/supabase/client';

import { startSecondFactor } from './secondFactorState';
import { type SecondFactorHandlers, useSecondFactorStep } from './useSecondFactorStep';

import type { LoginState } from './loginTypes';
import type { CaptchaChallenge } from '@/hooks/useCaptchaChallenge';

type StateUpdater = (updater: (prev: LoginState) => LoginState) => void;
type CompleteLoginFn = (role?: string) => Promise<void>;

const GENERIC_ERROR = 'Er is een fout opgetreden. Probeer het opnieuw.';

function extractUserRoles(userRows: { role: string | string[] }[] | null): Set<string> {
  const rolesSet = new Set<string>();
  if (!userRows) {
    return rolesSet;
  }
  for (const row of userRows) {
    if (row?.role == null) {
      continue;
    }
    const roleArray = Array.isArray(row.role) ? row.role : [row.role];
    roleArray.forEach((roleItem) => rolesSet.add(roleItem));
  }
  return rolesSet;
}

interface WebAccessResult {
  allowed: boolean;
  error?: string;
  /** An admin has no org rows -- route it to the org picker, not the modals. */
  isAdmin?: boolean;
}

async function validateWebAccess(userId: string): Promise<WebAccessResult> {
  const { data: userRows } = await supabase.from('users').select('role').eq('auth_user_id', userId);
  const roles = extractUserRoles(userRows);

  const platformAccess = resolvePlatformAccess([...roles]);
  if (!platformAccess.allowed) {
    await supabase.auth.signOut();
    return { allowed: false };
  }

  if (roles.has('admin')) {
    return { allowed: true, isAdmin: true };
  }

  if (!roles.has('organizer') && !roles.has(MARKETER_ROLE)) {
    await supabase.auth.signOut();
    return { allowed: false, error: WEB_ACCESS_DENIED_MESSAGE };
  }

  return { allowed: true };
}

function setRlsOrganization(): void {
  Promise.race([
    supabase.rpc('set_current_organization').then(({ error: _rpcError }) => {}),
    new Promise((resolve) => setTimeout(resolve, 2000)),
  ]).catch((_rpcException) => {});
}

async function fetchUserForOrganization(
  authUserId: string,
  organizationId: string,
): Promise<{ user: { status: string; role: string | string[] } | null; error?: string }> {
  const dbUser = await userService.getUserByAuthIdAndOrganization(authUserId, organizationId);
  if (!dbUser) {
    return {
      user: null,
      error: 'Gebruiker niet gevonden in het systeem. Neem contact op met de beheerder.',
    };
  }
  if (dbUser.status !== 'active') {
    return { user: null, error: ACCOUNT_INACTIVE_MESSAGE };
  }
  return { user: dbUser };
}

function checkUserRoles(dbUserRole: string | string[]): {
  shouldShowRoleModal: boolean;
  roleToUse: string | undefined;
  webRoles: string[];
} {
  const roles = Array.isArray(dbUserRole) ? dbUserRole : [dbUserRole];
  const webRoles = filterWebAccessibleRoles(roles);
  if (webRoles.length > 1) {
    return { shouldShowRoleModal: true, roleToUse: undefined, webRoles };
  }
  return { shouldShowRoleModal: false, roleToUse: webRoles[0], webRoles };
}

interface ResolveOrganizationOptions {
  userId: string;
  organizationId: string;
  setState: StateUpdater;
  completeLogin: CompleteLoginFn;
}

async function resolveUserForOrganization({
  userId,
  organizationId,
  setState,
  completeLogin,
}: ResolveOrganizationOptions) {
  setCurrentOrganizationId(organizationId);
  const result = await fetchUserForOrganization(userId, organizationId);

  if (!result.user) {
    setState((prev) => ({ ...prev, error: result.error || '' }));
    await supabase.auth.signOut();
    return;
  }

  const roleCheck = checkUserRoles(result.user.role);
  if (roleCheck.shouldShowRoleModal) {
    setState((prev) => ({
      ...prev,
      authUserId: userId,
      selectedOrganizationId: organizationId,
      userRoles: roleCheck.webRoles,
      showRoleModal: true,
      loading: false,
    }));
    return;
  }

  await completeLogin(roleCheck.roleToUse);
}

async function resolveNoOrganizationUser(
  userId: string,
  setState: StateUpdater,
  completeLogin: CompleteLoginFn,
) {
  try {
    const dbUser = await userService.getById(userId);
    if (!dbUser || dbUser.status !== 'active') {
      const message = !dbUser
        ? 'Gebruiker niet gevonden in het systeem. Neem contact op met de beheerder.'
        : ACCOUNT_INACTIVE_MESSAGE;
      setState((prev) => ({ ...prev, error: message }));
      await supabase.auth.signOut();
      return;
    }
    await completeLogin();
  } catch (getByIdError: unknown) {
    const isMultiRow =
      getByIdError instanceof Error &&
      (getByIdError.message.includes('multiple') ||
        getByIdError.message.includes('JSON object requested'));
    if (!isMultiRow) {
      throw getByIdError;
    }
  }
}

async function processUserOrganizations(
  userId: string,
  setState: StateUpdater,
  completeLogin: CompleteLoginFn,
) {
  const organizations = await userService.getUserOrganizations(userId);

  if (organizations.length === 0) {
    await resolveNoOrganizationUser(userId, setState, completeLogin);
    return;
  }

  if (organizations.length > 1) {
    setState((prev) => ({
      ...prev,
      authUserId: userId,
      userOrganizations: organizations,
      showOrganizationModal: true,
      loading: false,
    }));
    return;
  }

  await resolveUserForOrganization({
    userId,
    organizationId: organizations[0].organization_id,
    setState,
    completeLogin,
  });
}

async function applyOrganizationSelection(options: ResolveOrganizationOptions) {
  const { userId, organizationId, setState, completeLogin } = options;
  const result = await fetchUserForOrganization(userId, organizationId);
  if (!result.user) {
    setState((prev) => ({ ...prev, error: result.error || '' }));
    await supabase.auth.signOut();
    return;
  }
  const roleCheck = checkUserRoles(result.user.role);
  if (roleCheck.shouldShowRoleModal) {
    setState((prev) => ({
      ...prev,
      selectedOrganizationId: organizationId,
      userRoles: roleCheck.webRoles,
      showRoleModal: true,
      loading: false,
    }));
    return;
  }
  setCurrentOrganizationId(organizationId);
  await completeLogin(roleCheck.roleToUse);
}

export interface LoginHandlers extends SecondFactorHandlers {
  handleLogin: (event: React.FormEvent) => Promise<void>;
  handleOrganizationSelect: (organizationId: string) => Promise<void>;
  handleRoleSelect: (role: string) => Promise<void>;
  handleOrganizationClose: () => void;
  handleRoleClose: () => void;
}

function readPostLoginPath(): string {
  return resolveSafeNextPath(new URLSearchParams(window.location.search).get('next'));
}

// A marketer only has the analytics page (card #186), whatever `next` says.
function resolveLandingPath(roleToUse?: string): string {
  return roleToUse === MARKETER_ROLE ? MARKETER_HOME_PATH : readPostLoginPath();
}

function useCompleteLogin(): CompleteLoginFn {
  const router = useRouter();
  return async (roleToUse?: string) => {
    if (roleToUse) {
      setCurrentRole(roleToUse);
    }
    await updateLastLogin();
    router.push(resolveLandingPath(roleToUse));
  };
}

function useModalHandlers(
  state: LoginState,
  setState: StateUpdater,
  completeLogin: CompleteLoginFn,
) {
  const handleOrganizationSelect = async (organizationId: string) => {
    if (!state.authUserId) {
      return;
    }
    setState((prev) => ({ ...prev, showOrganizationModal: false, loading: true }));
    try {
      await applyOrganizationSelection({
        userId: state.authUserId,
        organizationId,
        setState,
        completeLogin,
      });
    } catch {
      setState((prev) => ({ ...prev, error: GENERIC_ERROR, showOrganizationModal: true }));
    } finally {
      setState((prev) => ({ ...prev, loading: false }));
    }
  };

  const handleRoleSelect = async (role: string) => {
    if (!state.authUserId || !state.selectedOrganizationId) {
      return;
    }
    setState((prev) => ({ ...prev, showRoleModal: false, loading: true }));
    try {
      await completeLogin(role);
    } catch {
      setState((prev) => ({ ...prev, error: GENERIC_ERROR, showRoleModal: true }));
    } finally {
      setState((prev) => ({ ...prev, loading: false }));
    }
  };

  const handleOrganizationClose = () => {
    setState((prev) => ({ ...prev, showOrganizationModal: false }));
    supabase.auth.signOut();
  };

  const handleRoleClose = () => {
    const showOrg = state.userOrganizations.length > 1;
    setState((prev) => ({ ...prev, showRoleModal: false, showOrganizationModal: showOrg }));
    if (!showOrg) {
      supabase.auth.signOut();
    }
  };

  return { handleOrganizationSelect, handleRoleSelect, handleOrganizationClose, handleRoleClose };
}

// Everything after a signed-in session: used by the password form and by the
// second factor step (card #691).
function useFinishSignIn(setState: StateUpdater, completeLogin: CompleteLoginFn) {
  const router = useRouter();
  return async (userId: string) => {
    const accessResult = await validateWebAccess(userId);
    if (!accessResult.allowed) {
      setState((prev) => ({ ...prev, error: accessResult.error || '' }));
      return;
    }
    // Card #703: the language cookie follows the profile before the next page.
    await syncLocaleAfterSignIn(supabase, navigator.languages);
    if (accessResult.isAdmin) {
      router.push(ADMIN_ORG_PICKER_PATH);
      return;
    }
    setRlsOrganization();
    await processUserOrganizations(userId, setState, completeLogin);
  };
}

export function useLoginHandlers(
  state: LoginState,
  setState: StateUpdater,
  captcha: CaptchaChallenge,
): LoginHandlers {
  const completeLogin = useCompleteLogin();
  const finishSignIn = useFinishSignIn(setState, completeLogin);

  const handleLogin = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!captcha.canSubmit) {
      return;
    }
    const sentToken = captcha.token;
    setState((prev) => ({ ...prev, loading: true, error: '' }));
    try {
      const signedIn = await signInThroughGateway({
        email: state.email,
        password: state.password,
        captchaToken: sentToken,
      });
      if (!signedIn.ok) {
        // The widget shows its own neutral line; without a widget the same
        // neutral line from the sign-in client goes in the error box. A spent
        // token is cleared here too, so the code step asks for a new one.
        const shownByWidget = captcha.settle(signedIn, sentToken) && captcha.enabled;
        if (signedIn.errorCode === MFA_REQUIRED_CODE) {
          setState((prev) => startSecondFactor(prev));
          return;
        }
        setState((prev) => ({ ...prev, error: shownByWidget ? '' : signedIn.message }));
        return;
      }
      await finishSignIn(signedIn.data.id);
    } catch {
      setState((prev) => ({ ...prev, error: GENERIC_ERROR }));
    } finally {
      setState((prev) => ({ ...prev, loading: false }));
    }
  };

  const modalHandlers = useModalHandlers(state, setState, completeLogin);
  const secondFactorHandlers = useSecondFactorStep(state, setState, { finishSignIn, captcha });

  return { handleLogin, ...modalHandlers, ...secondFactorHandlers };
}
