'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

import { updateLastLogin } from '@/lib/auth-utils';
import { userService } from '@/lib/database';
import { setCurrentOrganisatieId } from '@/lib/storage/organisation-storage';
import { setCurrentRole } from '@/lib/storage/role-storage';
import { supabase } from '@/lib/supabase/client';
import Logo from '@/components/layout/Logo';
import OrganisationSelectModal from '@/components/modals/OrganisationSelectModal';
import RoleSelectModal from '@/components/modals/RoleSelectModal';

import type { UserOrganisation } from '@/lib/types';

interface LoginState {
  email: string;
  password: string;
  loading: boolean;
  error: string;
  showOrganisationModal: boolean;
  showRoleModal: boolean;
  userOrganisations: UserOrganisation[];
  userRoles: string[];
  selectedOrganisatieId: string | null;
  authUserId: string | null;
}

const INITIAL_STATE: LoginState = {
  email: '',
  password: '',
  loading: false,
  error: '',
  showOrganisationModal: false,
  showRoleModal: false,
  userOrganisations: [],
  userRoles: [],
  selectedOrganisatieId: null,
  authUserId: null,
};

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

interface RoleCheckResult {
  shouldShowRoleModal: boolean;
  roleToUse: string | undefined;
  nonAdminRoles: string[];
}

function checkUserRoles(dbUserRole: string | string[]): RoleCheckResult {
  const roles = Array.isArray(dbUserRole) ? dbUserRole : [dbUserRole];
  const nonAdminRoles = roles.filter((role) => role !== 'admin');

  if (nonAdminRoles.length > 1) {
    return { shouldShowRoleModal: true, roleToUse: undefined, nonAdminRoles };
  }

  const roleToUse = roles.includes('admin') ? 'admin' : nonAdminRoles[0];
  return { shouldShowRoleModal: false, roleToUse, nonAdminRoles };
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

export default function LoginPage() {
  const [state, setState] = useState<LoginState>(INITIAL_STATE);
  const router = useRouter();

  const setError = (error: string) => setState((prev) => ({ ...prev, error }));
  const setLoading = (loading: boolean) => setState((prev) => ({ ...prev, loading }));

  const completeLogin = async (roleToUse?: string) => {
    if (roleToUse) {
      setCurrentRole(roleToUse);
    }
    await updateLastLogin();
    router.push('/dashboard');
  };

  const handleSingleOrganisation = async (userId: string, org: UserOrganisation) => {
    setCurrentOrganisatieId(org.organisatie_id);
    const result = await fetchUserForOrganisation(userId, org.organisatie_id);

    if (!result.user) {
      setError(result.error || '');
      await supabase.auth.signOut();
      return;
    }

    const roleCheck = checkUserRoles(result.user.role);
    if (roleCheck.shouldShowRoleModal) {
      setState((prev) => ({
        ...prev,
        authUserId: userId,
        selectedOrganisatieId: org.organisatie_id,
        userRoles: roleCheck.nonAdminRoles,
        showRoleModal: true,
        loading: false,
      }));
      return;
    }

    await completeLogin(roleCheck.roleToUse);
  };

  const handleNoOrganisations = async (userId: string) => {
    try {
      const dbUser = await userService.getById(userId);
      if (!dbUser || dbUser.status !== 'actief') {
        setError(
          !dbUser
            ? 'Gebruiker niet gevonden in het systeem. Neem contact op met de beheerder.'
            : 'Uw account is niet actief. Neem contact op met de beheerder.',
        );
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
  };

  const processOrganisations = async (userId: string) => {
    const organisations = await userService.getUserOrganisations(userId);

    if (organisations.length === 0) {
      await handleNoOrganisations(userId);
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

    await handleSingleOrganisation(userId, organisations[0]);
  };

  const handleLogin = async (event: React.FormEvent) => {
    event.preventDefault();
    setState((prev) => ({ ...prev, loading: true, error: '' }));

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: state.email,
        password: state.password,
      });

      if (error || !data.user) {
        setError('Ongeldig e-mailadres of wachtwoord. Probeer het opnieuw.');
        return;
      }

      const accessResult = await validateWebAccess(data.user.id);
      if (!accessResult.allowed) {
        setError(accessResult.error || '');
        return;
      }

      setRlsOrganisatie();
      await processOrganisations(data.user.id);
    } catch (_err) {
      setError('Er is een fout opgetreden. Probeer het opnieuw.');
    } finally {
      setLoading(false);
    }
  };

  const handleOrganisationSelect = async (organisatieId: string) => {
    if (!state.authUserId) {
      return;
    }
    setState((prev) => ({ ...prev, showOrganisationModal: false, loading: true }));

    try {
      setCurrentOrganisatieId(organisatieId);
      const result = await fetchUserForOrganisation(state.authUserId, organisatieId);

      if (!result.user) {
        setError(result.error || '');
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

      await completeLogin(roleCheck.roleToUse);
    } catch (_error) {
      setError('Er is een fout opgetreden. Probeer het opnieuw.');
      setState((prev) => ({ ...prev, showOrganisationModal: true }));
    } finally {
      setLoading(false);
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
      setError('Er is een fout opgetreden. Probeer het opnieuw.');
      setState((prev) => ({ ...prev, showRoleModal: true }));
    } finally {
      setLoading(false);
    }
  };

  const handleOrganisationClose = () => {
    setState((prev) => ({ ...prev, showOrganisationModal: false }));
    supabase.auth.signOut();
  };

  const handleRoleClose = () => {
    setState((prev) => ({ ...prev, showRoleModal: false }));
    if (state.userOrganisations.length > 1) {
      setState((prev) => ({ ...prev, showOrganisationModal: true }));
    } else {
      supabase.auth.signOut();
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-100 px-4">
      <div className="w-full max-w-md">
        <div className="mb-12 text-center">
          <Logo size="2xl" showTagline={true} />
        </div>

        <form onSubmit={handleLogin} className="space-y-6">
          {state.error && (
            <div className="text-lg-custom rounded-md border border-red-200 bg-red-50 px-4 py-3 text-red-600">
              {state.error}
            </div>
          )}

          <div>
            <input
              type="email"
              value={state.email}
              onChange={(event) => setState((prev) => ({ ...prev, email: event.target.value }))}
              placeholder="E-mailadres"
              required
              className="w-full rounded-md border border-gray-300 bg-white px-4 py-3 text-gray-800 placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-yellow-400 focus:outline-none"
            />
          </div>

          <div>
            <input
              type="password"
              value={state.password}
              onChange={(event) => setState((prev) => ({ ...prev, password: event.target.value }))}
              placeholder="Wachtwoord"
              required
              className="w-full rounded-md border border-gray-300 bg-white px-4 py-3 text-gray-800 placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-yellow-400 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={state.loading}
            className="w-full rounded-md bg-yellow-400 px-4 py-3 font-bold text-white transition-colors hover:bg-yellow-500 focus:ring-2 focus:ring-yellow-400 focus:ring-offset-2 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
          >
            {state.loading ? 'Inloggen...' : 'Inloggen'}
          </button>

          <div className="text-center">
            <Link
              href="/forgot-password"
              className="text-lg-custom text-gray-500 transition-colors hover:text-gray-700"
            >
              Wachtwoord vergeten?
            </Link>
          </div>
        </form>
      </div>

      <OrganisationSelectModal
        isOpen={state.showOrganisationModal}
        organisations={state.userOrganisations}
        onSelect={handleOrganisationSelect}
        onClose={handleOrganisationClose}
      />

      <RoleSelectModal
        isOpen={state.showRoleModal}
        roles={state.userRoles}
        onSelect={handleRoleSelect}
        onClose={handleRoleClose}
      />
    </div>
  );
}
