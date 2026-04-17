'use client';

import { useRouter } from 'next/navigation';

import { updateLastLogin } from '@/lib/auth-utils';
import { userService } from '@/lib/database';
import { setCurrentOrganisatieId } from '@/lib/storage/organisation-storage';
import { setCurrentRole } from '@/lib/storage/role-storage';
import { supabase } from '@/lib/supabase/client';

import type { LoginState } from './loginTypes';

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

async function validateWebAccess(userId: string): Promise<{ allowed: boolean; error?: string }> {
  const { data: userRows } = await supabase.from('users').select('role').eq('auth_user_id', userId);
  const roles = extractUserRoles(userRows);

  if (!roles.has('admin') && !roles.has('organisator')) {
    await supabase.auth.signOut();
    return {
      allowed: false,
      error:
        'U kunt niet inloggen in de web-applicatie. Log in via de mobiele app om toegang te krijgen tot uw account.',
    };
  }

  return { allowed: true };
}

function setRlsOrganisatie(): void {
  Promise.race([
    supabase.rpc('set_current_organisatie').then(({ error: rpcError }) => {
      if (rpcError) {
        console.error('Error setting current organisatie:', rpcError);
      }
    }),
    new Promise((resolve) => setTimeout(resolve, 2000)),
  ]).catch((rpcException) => {
    console.error('RPC execution failed or timed out:', rpcException);
  });
}

async function fetchUserForOrganisation(
  authUserId: string,
  organisatieId: string,
): Promise<{ user: { status: string; role: string | string[] } | null; error?: string }> {
  const dbUser = await userService.getUserByAuthIdAndOrganisatie(authUserId, organisatieId);
  if (!dbUser) {
    return {
      user: null,
      error: 'Gebruiker niet gevonden in het systeem. Neem contact op met de beheerder.',
    };
  }
  if (dbUser.status !== 'actief') {
    return { user: null, error: 'Uw account is niet actief. Neem contact op met de beheerder.' };
  }
  return { user: dbUser };
}

function checkUserRoles(dbUserRole: string | string[]): {
  shouldShowRoleModal: boolean;
  roleToUse: string | undefined;
  nonAdminRoles: string[];
} {
  const roles = Array.isArray(dbUserRole) ? dbUserRole : [dbUserRole];
  const nonAdminRoles = roles.filter((role) => role !== 'admin');
  if (nonAdminRoles.length > 1) {
    return { shouldShowRoleModal: true, roleToUse: undefined, nonAdminRoles };
  }
  const roleToUse = roles.includes('admin') ? 'admin' : nonAdminRoles[0];
  return { shouldShowRoleModal: false, roleToUse, nonAdminRoles };
}

interface ResolveOrganisationOptions {
  userId: string;
  organisatieId: string;
  setState: StateUpdater;
  completeLogin: CompleteLoginFn;
}

async function resolveUserForOrganisation({
  userId,
  organisatieId,
  setState,
  completeLogin,
}: ResolveOrganisationOptions) {
  setCurrentOrganisatieId(organisatieId);
  const result = await fetchUserForOrganisation(userId, organisatieId);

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
      selectedOrganisatieId: organisatieId,
      userRoles: roleCheck.nonAdminRoles,
      showRoleModal: true,
      loading: false,
    }));
    return;
  }

  await completeLogin(roleCheck.roleToUse);
}

async function resolveNoOrganisationUser(
  userId: string,
  setState: StateUpdater,
  completeLogin: CompleteLoginFn,
) {
  try {
    const dbUser = await userService.getById(userId);
    if (!dbUser || dbUser.status !== 'actief') {
      const message = !dbUser
        ? 'Gebruiker niet gevonden in het systeem. Neem contact op met de beheerder.'
        : 'Uw account is niet actief. Neem contact op met de beheerder.';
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

async function processUserOrganisations(
  userId: string,
  setState: StateUpdater,
  completeLogin: CompleteLoginFn,
) {
  const organisations = await userService.getUserOrganisations(userId);

  if (organisations.length === 0) {
    await resolveNoOrganisationUser(userId, setState, completeLogin);
    return;
  }

  if (organisations.length > 1) {
    setState((prev) => ({
      ...prev,
      authUserId: userId,
      userOrganisations: organisations,
      showOrganisationModal: true,
      loading: false,
    }));
    return;
  }

  await resolveUserForOrganisation({
    userId,
    organisatieId: organisations[0].organisatie_id,
    setState,
    completeLogin,
  });
}

async function applyOrganisationSelection(options: ResolveOrganisationOptions) {
  const { userId, organisatieId, setState, completeLogin } = options;
  const result = await fetchUserForOrganisation(userId, organisatieId);
  if (!result.user) {
    setState((prev) => ({ ...prev, error: result.error || '' }));
    await supabase.auth.signOut();
    return;
  }
  const roleCheck = checkUserRoles(result.user.role);
  if (roleCheck.shouldShowRoleModal) {
    setState((prev) => ({
      ...prev,
      selectedOrganisatieId: organisatieId,
      userRoles: roleCheck.nonAdminRoles,
      showRoleModal: true,
      loading: false,
    }));
    return;
  }
  setCurrentOrganisatieId(organisatieId);
  await completeLogin(roleCheck.roleToUse);
}

export interface LoginHandlers {
  handleLogin: (event: React.FormEvent) => Promise<void>;
  handleOrganisationSelect: (organisatieId: string) => Promise<void>;
  handleRoleSelect: (role: string) => Promise<void>;
  handleOrganisationClose: () => void;
  handleRoleClose: () => void;
}

function useCompleteLogin(): CompleteLoginFn {
  const router = useRouter();
  return async (roleToUse?: string) => {
    if (roleToUse) {
      setCurrentRole(roleToUse);
    }
    await updateLastLogin();
    router.push('/dashboard');
  };
}

function useModalHandlers(
  state: LoginState,
  setState: StateUpdater,
  completeLogin: CompleteLoginFn,
) {
  const handleOrganisationSelect = async (organisatieId: string) => {
    if (!state.authUserId) {
      return;
    }
    setState((prev) => ({ ...prev, showOrganisationModal: false, loading: true }));
    try {
      await applyOrganisationSelection({
        userId: state.authUserId,
        organisatieId,
        setState,
        completeLogin,
      });
    } catch (_error) {
      setState((prev) => ({ ...prev, error: GENERIC_ERROR, showOrganisationModal: true }));
    } finally {
      setState((prev) => ({ ...prev, loading: false }));
    }
  };

  const handleRoleSelect = async (role: string) => {
    if (!state.authUserId || !state.selectedOrganisatieId) {
      return;
    }
    setState((prev) => ({ ...prev, showRoleModal: false, loading: true }));
    try {
      await completeLogin(role);
    } catch (_error) {
      setState((prev) => ({ ...prev, error: GENERIC_ERROR, showRoleModal: true }));
    } finally {
      setState((prev) => ({ ...prev, loading: false }));
    }
  };

  const handleOrganisationClose = () => {
    setState((prev) => ({ ...prev, showOrganisationModal: false }));
    supabase.auth.signOut();
  };

  const handleRoleClose = () => {
    const showOrg = state.userOrganisations.length > 1;
    setState((prev) => ({ ...prev, showRoleModal: false, showOrganisationModal: showOrg }));
    if (!showOrg) {
      supabase.auth.signOut();
    }
  };

  return { handleOrganisationSelect, handleRoleSelect, handleOrganisationClose, handleRoleClose };
}

export function useLoginHandlers(state: LoginState, setState: StateUpdater): LoginHandlers {
  const completeLogin = useCompleteLogin();

  const handleLogin = async (event: React.FormEvent) => {
    event.preventDefault();
    setState((prev) => ({ ...prev, loading: true, error: '' }));
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: state.email,
        password: state.password,
      });
      if (error || !data.user) {
        setState((prev) => ({
          ...prev,
          error: 'Ongeldig e-mailadres of wachtwoord. Probeer het opnieuw.',
        }));
        return;
      }
      const accessResult = await validateWebAccess(data.user.id);
      if (!accessResult.allowed) {
        setState((prev) => ({ ...prev, error: accessResult.error || '' }));
        return;
      }
      setRlsOrganisatie();
      await processUserOrganisations(data.user.id, setState, completeLogin);
    } catch (_err) {
      setState((prev) => ({ ...prev, error: GENERIC_ERROR }));
    } finally {
      setState((prev) => ({ ...prev, loading: false }));
    }
  };

  const modalHandlers = useModalHandlers(state, setState, completeLogin);

  return { handleLogin, ...modalHandlers };
}
