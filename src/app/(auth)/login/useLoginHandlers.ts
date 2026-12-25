'use client';

import { useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { isPlatformLoginRow } from '@/lib/auth/login-app';
import {
  ADMIN_ORG_PICKER_PATH,
  MARKETER_HOME_PATH,
  MARKETER_ROLE,
  resolvePlatformAccess,
} from '@/lib/auth/platform-access';
import { resolveSafeNextPath, WEB_ACCESS_DENIED_KEY } from '@/lib/auth/session-guard';
import { updateLastLogin } from '@/lib/auth-utils';
import { userService } from '@/lib/database';
import { filterWebAccessibleRoles } from '@/lib/helpers/role-utils';
import { flowFailureText } from '@/lib/services/auth/flows/flow-failure-text';
import { MFA_REQUIRED_CODE, signInThroughGateway } from '@/lib/services/auth/flows/sign-in-client';
import {
  type LocaleChoice,
  syncLocaleAfterSignIn,
} from '@/lib/services/locale/locale-preference-client';
import { languageChanged, openPageInNewLanguage } from '@/lib/services/locale/sign-in-navigation';
import { setCurrentOrganizationId } from '@/lib/storage/organization-storage';
import { setCurrentRole } from '@/lib/storage/role-storage';
import { supabase } from '@/lib/supabase/client';
import { useAppLocale } from '@/hooks/useAppLocale';

import { startSecondFactor, stopSigningIn } from './secondFactorState';
import { type SecondFactorHandlers, useSecondFactorStep } from './useSecondFactorStep';

import type { LoginState } from './loginTypes';
import type { CaptchaChallenge } from '@/hooks/useCaptchaChallenge';
import type { Translate } from '@/lib/i18n/translate';

type StateUpdater = (updater: (prev: LoginState) => LoginState) => void;
type CompleteLoginFn = (role?: string) => Promise<void>;

/** Where the page after sign-in opens; see `useSignInNavigation`. */
interface SignInNavigation {
  rememberLanguage: (choice: LocaleChoice | null | undefined) => void;
  goTo: (path: string) => void;
}

/** What every step after the password needs: the language, the state and the finish. */
interface SignInContext {
  translate: Translate;
  setState: StateUpdater;
  completeLogin: CompleteLoginFn;
}

const GENERIC_ERROR_KEY = 'login.genericError';
const USER_NOT_FOUND_KEY = 'login.userNotFound';
const ACCOUNT_INACTIVE_KEY = 'flowErrors.accountInactive';

/** The text of a refusal key; an absent key shows no text. */
function errorTextOf(translate: Translate, errorKey: string | undefined): string {
  return errorKey ? translate(errorKey) : '';
}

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
  /** Catalog key (namespace `auth`) of the refusal to show. */
  errorKey?: string;
  /** An admin has no org rows -- route it to the org picker, not the modals. */
  isAdmin?: boolean;
}

async function validateWebAccess(userId: string): Promise<WebAccessResult> {
  const { data: userRows } = await supabase
    .from('users')
    .select('role, login_app_id')
    .eq('auth_user_id', userId);
  const roles = extractUserRoles(userRows?.filter(isPlatformLoginRow) ?? null);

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
    return { allowed: false, errorKey: WEB_ACCESS_DENIED_KEY };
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
): Promise<{ user: { status: string; role: string | string[] } | null; errorKey?: string }> {
  const dbUser = await userService.getUserByAuthIdAndOrganization(authUserId, organizationId);
  if (!dbUser) {
    return { user: null, errorKey: USER_NOT_FOUND_KEY };
  }
  if (dbUser.status !== 'active') {
    return { user: null, errorKey: ACCOUNT_INACTIVE_KEY };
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

interface ResolveOrganizationOptions extends SignInContext {
  userId: string;
  organizationId: string;
}

async function resolveUserForOrganization({
  translate,
  userId,
  organizationId,
  setState,
  completeLogin,
}: ResolveOrganizationOptions) {
  setCurrentOrganizationId(organizationId);
  const result = await fetchUserForOrganization(userId, organizationId);

  if (!result.user) {
    setState((prev) => ({ ...prev, error: errorTextOf(translate, result.errorKey) }));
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

async function resolveNoOrganizationUser(userId: string, context: SignInContext) {
  const { translate, setState, completeLogin } = context;
  try {
    const dbUser = await userService.getById(userId);
    if (!dbUser || dbUser.status !== 'active') {
      const errorKey = !dbUser ? USER_NOT_FOUND_KEY : ACCOUNT_INACTIVE_KEY;
      setState((prev) => ({ ...prev, error: translate(errorKey) }));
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

async function processUserOrganizations(userId: string, context: SignInContext) {
  const { setState } = context;
  const organizations = await userService.getUserOrganizations(userId);

  if (organizations.length === 0) {
    await resolveNoOrganizationUser(userId, context);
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
    ...context,
    userId,
    organizationId: organizations[0].organization_id,
  });
}

async function applyOrganizationSelection(options: ResolveOrganizationOptions) {
  const { translate, userId, organizationId, setState, completeLogin } = options;
  const result = await fetchUserForOrganization(userId, organizationId);
  if (!result.user) {
    setState((prev) => ({ ...prev, error: errorTextOf(translate, result.errorKey) }));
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

// Card #703: a client navigation keeps the root layout and its messages, so
// when the sign-in changed the language the next page is loaded in full.
// Otherwise it is the same client navigation as before.
function useSignInNavigation(): SignInNavigation {
  const router = useRouter();
  const renderedLocale = useAppLocale();
  const languageIsNew = useRef(false);
  return {
    rememberLanguage: (choice) => {
      languageIsNew.current = languageChanged(renderedLocale, choice, navigator.languages);
    },
    goTo: (path) => (languageIsNew.current ? openPageInNewLanguage(path) : router.push(path)),
  };
}

function useCompleteLogin(navigation: SignInNavigation): CompleteLoginFn {
  return async (roleToUse?: string) => {
    if (roleToUse) {
      setCurrentRole(roleToUse);
    }
    await updateLastLogin();
    navigation.goTo(resolveLandingPath(roleToUse));
  };
}

// Closing a picker signs the user out, so the loader must give way to the form.
function useModalCloseHandlers(state: LoginState, setState: StateUpdater) {
  const handleOrganizationClose = () => {
    setState((prev) => ({ ...stopSigningIn(prev), showOrganizationModal: false }));
    supabase.auth.signOut();
  };

  const handleRoleClose = () => {
    const showOrg = state.userOrganizations.length > 1;
    setState((prev) => ({
      ...stopSigningIn(prev),
      showRoleModal: false,
      showOrganizationModal: showOrg,
    }));
    if (!showOrg) {
      supabase.auth.signOut();
    }
  };

  return { handleOrganizationClose, handleRoleClose };
}

function useModalHandlers(state: LoginState, context: SignInContext) {
  const { translate, setState, completeLogin } = context;
  const handleOrganizationSelect = async (organizationId: string) => {
    if (!state.authUserId) {
      return;
    }
    setState((prev) => ({ ...prev, showOrganizationModal: false, loading: true }));
    try {
      await applyOrganizationSelection({
        ...context,
        userId: state.authUserId,
        organizationId,
      });
    } catch {
      setState((prev) => ({
        ...prev,
        error: translate(GENERIC_ERROR_KEY),
        showOrganizationModal: true,
      }));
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
      setState((prev) => ({ ...prev, error: translate(GENERIC_ERROR_KEY), showRoleModal: true }));
    } finally {
      setState((prev) => ({ ...prev, loading: false }));
    }
  };

  return { handleOrganizationSelect, handleRoleSelect, ...useModalCloseHandlers(state, setState) };
}

// Everything after a signed-in session: used by the password form and by the
// second factor step (card #691).
function useFinishSignIn(context: SignInContext, navigation: SignInNavigation) {
  const { translate, setState } = context;
  return async (userId: string) => {
    const accessResult = await validateWebAccess(userId);
    if (!accessResult.allowed) {
      setState((prev) => ({ ...prev, error: errorTextOf(translate, accessResult.errorKey) }));
      return;
    }
    // Card #703: the language cookie follows the profile before the next page.
    navigation.rememberLanguage(await syncLocaleAfterSignIn(supabase, navigator.languages));
    if (accessResult.isAdmin) {
      navigation.goTo(ADMIN_ORG_PICKER_PATH);
      return;
    }
    setRlsOrganization();
    await processUserOrganizations(userId, context);
  };
}

export function useLoginHandlers(
  state: LoginState,
  setState: StateUpdater,
  captcha: CaptchaChallenge,
): LoginHandlers {
  const translate = useTranslations('auth');
  const navigation = useSignInNavigation();
  const completeLogin = useCompleteLogin(navigation);
  const context: SignInContext = { translate, setState, completeLogin };
  const finishSignIn = useFinishSignIn(context, navigation);

  const handleLogin = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!captcha.canSubmit) {
      return;
    }
    const sentToken = captcha.token;
    setState((prev) => ({ ...stopSigningIn(prev), loading: true, error: '' }));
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
        const text = shownByWidget ? '' : flowFailureText(translate, signedIn);
        setState((prev) => ({ ...prev, error: text }));
        return;
      }
      await finishSignIn(signedIn.data.id);
    } catch {
      setState((prev) => ({ ...prev, error: translate(GENERIC_ERROR_KEY) }));
    } finally {
      setState((prev) => ({ ...prev, loading: false }));
    }
  };

  const modalHandlers = useModalHandlers(state, context);
  const secondFactorHandlers = useSecondFactorStep(state, setState, {
    finishSignIn,
    captcha,
    translate,
  });

  return { handleLogin, ...modalHandlers, ...secondFactorHandlers };
}
