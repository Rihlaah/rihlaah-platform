'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { fetchAdminGrant } from '@/lib/admin-org-session/client';
import { isSignedOutAuthEvent } from '@/lib/auth/dashboard-guard';
import { isPlatformLoginRow } from '@/lib/auth/login-app';
import {
  ADMIN_ORG_PICKER_PATH,
  MARKETER_HOME_PATH,
  MARKETER_ROLE,
  resolvePlatformAccess,
} from '@/lib/auth/platform-access';
import { fetchDefaultWebUser } from '@/lib/auth/user-data';
import { updateLastLogin } from '@/lib/auth-utils';
import { userService } from '@/lib/database';
import {
  getCurrentOrganizationId,
  setCurrentOrganizationId,
} from '@/lib/storage/organization-storage';
import { getCurrentRole, setCurrentRole } from '@/lib/storage/role-storage';
import { supabase } from '@/lib/supabase/client';
import Logo from '@/components/layout/Logo';
import OrganizationSelectModal from '@/components/modals/OrganizationSelectModal';

import type { UserOrganization } from '@/lib/types';
import type { User } from '@supabase/supabase-js';

const ROLE_DASHBOARD_PATHS: Record<string, string> = {
  organizer: '/dashboard/organisator',
  pilgrim: '/dashboard/pilgrim',
  [MARKETER_ROLE]: MARKETER_HOME_PATH,
};

function getDashboardPathForRole(role: string): string {
  return ROLE_DASHBOARD_PATHS[role] ?? '/login';
}

function toRoleList(dbUserRole: string | string[]): string[] {
  return Array.isArray(dbUserRole) ? dbUserRole : [dbUserRole];
}

async function fetchAccountRoles(authUserId: string): Promise<string[]> {
  const { data } = await supabase
    .from('users')
    .select('role, login_app_id')
    .eq('auth_user_id', authUserId);
  const roles = new Set<string>();
  (data ?? []).filter(isPlatformLoginRow).forEach((row: { role: string | string[] }) => {
    toRoleList(row.role).forEach((role) => roles.add(role));
  });
  return [...roles];
}

// Admin accounts have no org rows -- route via the grant instead of the
// usual organizations-count branching (card #281).
async function routeAdminAccount(router: { replace: (path: string) => void }): Promise<void> {
  const grant = await fetchAdminGrant();
  if (!grant) {
    router.replace(ADMIN_ORG_PICKER_PATH);
    return;
  }
  setCurrentOrganizationId(grant.organizationId);
  setCurrentRole('organizer');
  router.replace('/dashboard/organisator');
}

// Admins are turned away by the middleware already; never dispatch one to a
// dashboard if a stale client session slips through (card #279).
function getPlatformDenialPath(dbUserRole: string | string[]): string | null {
  const platformAccess = resolvePlatformAccess(toRoleList(dbUserRole));
  return platformAccess.allowed ? null : `/login?error=${platformAccess.reason}`;
}

async function resolveEffectiveRole(dbUserRole: string | string[]): Promise<string | null> {
  const { resolveDefaultWebRole, filterWebAccessibleRoles } =
    await import('@/lib/helpers/role-utils');
  const selectedRole = getCurrentRole();
  const roles = toRoleList(dbUserRole);
  const webRoles = filterWebAccessibleRoles(roles);

  if (selectedRole && webRoles.includes(selectedRole)) {
    return selectedRole;
  }

  return resolveDefaultWebRole(roles);
}

export default function DashboardPage() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [showOrganizationModal, setShowOrganizationModal] = useState(false);
  const [userOrganizations, setUserOrganizations] = useState<UserOrganization[]>([]);
  const router = useRouter();
  const translateStatus = useTranslations('common.status');
  const translateNavigation = useTranslations('navigation.dispatch');

  useEffect(() => {
    const promptOrganizationSelection = (organizations: UserOrganization[]) => {
      setUserOrganizations(organizations);
      setShowOrganizationModal(true);
      setLoading(false);
    };

    // /dashboard is a pure dispatcher — it renders nothing but a spinner. Using
    // `replace` keeps it out of the back-stack, so Back from a role dashboard
    // goes to whatever came before instead of re-dispatching (Trello #108).
    const routeByResolvedRole = async (dbUserRole: string | string[]) => {
      const denialPath = getPlatformDenialPath(dbUserRole);
      if (denialPath) {
        router.replace(denialPath);
        return;
      }
      const roleToUse = await resolveEffectiveRole(dbUserRole);
      router.replace(roleToUse ? getDashboardPathForRole(roleToUse) : '/login');
    };

    const handleMultipleOrganizations = async (
      authUser: User,
      organizations: UserOrganization[],
    ) => {
      const currentOrganizationId = getCurrentOrganizationId();

      if (!currentOrganizationId) {
        promptOrganizationSelection(organizations);
        return;
      }

      const hasAccess = organizations.some((org) => org.organization_id === currentOrganizationId);
      if (!hasAccess) {
        promptOrganizationSelection(organizations);
        return;
      }

      const dbUser = await userService.getUserByAuthIdAndOrganization(
        authUser.id,
        currentOrganizationId,
      );

      if (!dbUser) {
        promptOrganizationSelection(organizations);
        return;
      }

      await updateLastLogin();
      await routeByResolvedRole(dbUser.role);
    };

    const handleSingleOrganization = async (authUser: User, organizations: UserOrganization[]) => {
      await updateLastLogin();

      const dbUser = await fetchDefaultWebUser(authUser.id, organizations);

      if (!dbUser) {
        router.replace('/login');
        return;
      }

      if (dbUser.status !== 'active') {
        await supabase.auth.signOut();
        router.replace('/login');
        return;
      }

      await routeByResolvedRole(dbUser.role);
    };

    const getUser = async () => {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();

        setUser(user);
        setLoading(false);

        if (!user) {
          router.replace('/login');
          return;
        }

        const accountRoles = await fetchAccountRoles(user.id);
        if (accountRoles.includes('admin')) {
          await routeAdminAccount(router);
          return;
        }

        const organizations = await userService.getUserOrganizations(user.id);

        if (organizations.length > 1) {
          await handleMultipleOrganizations(user, organizations);
          return;
        }

        try {
          await handleSingleOrganization(user, organizations);
        } catch {
          router.replace('/login');
        }
      } catch {
        setLoading(false);
        router.replace('/login');
      }
    };

    getUser();

    // Listen for auth changes. A null session is not a sign-out — supabase-js
    // emits INITIAL_SESSION with session === null while restoring, and this
    // dispatcher remounts on every back-navigation. See dashboard-guard.ts.
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (isSignedOutAuthEvent(event)) {
        router.replace('/login');
        return;
      }
      if (session) {
        setUser(session.user);
      }
    });

    return () => subscription.unsubscribe();
  }, [router]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <div className="text-center">
          <Logo size="2xl" showTagline={true} className="mb-4" />
          <p className="text-gray-500">{translateStatus('loading')}</p>
        </div>
      </div>
    );
  }

  const handleOrganizationSelect = async (organizationId: string) => {
    if (!user) {
      return;
    }

    setShowOrganizationModal(false);
    setLoading(true);

    try {
      setCurrentOrganizationId(organizationId);

      const dbUser = await userService.getUserByAuthIdAndOrganization(user.id, organizationId);

      if (!dbUser) {
        setUserOrganizations(userOrganizations);
        setShowOrganizationModal(true);
        setLoading(false);
        return;
      }

      if (dbUser.status !== 'active') {
        await supabase.auth.signOut();
        router.replace('/login');
        return;
      }

      const denialPath = getPlatformDenialPath(dbUser.role);
      if (denialPath) {
        router.replace(denialPath);
        return;
      }

      await updateLastLogin();

      const { getPrimaryRole, filterWebAccessibleRoles } = await import('@/lib/helpers/role-utils');
      const userRoles = Array.isArray(dbUser.role) ? dbUser.role : [dbUser.role];
      const primaryRole = getPrimaryRole(filterWebAccessibleRoles(userRoles)) ?? 'pilgrim';
      router.replace(getDashboardPathForRole(primaryRole));
    } catch {
      setUserOrganizations(userOrganizations);
      setShowOrganizationModal(true);
      setLoading(false);
    }
  };

  return (
    <>
      <div className="flex min-h-screen items-center justify-center bg-white">
        <div className="text-center">
          <Logo size="2xl" showTagline={true} className="mb-4" />
          <p className="text-gray-500">{translateNavigation('redirecting')}</p>
        </div>
      </div>

      <OrganizationSelectModal
        isOpen={showOrganizationModal}
        organizations={userOrganizations}
        onSelect={handleOrganizationSelect}
        onClose={() => {
          // Don't allow closing - user must select an organization
          // Or redirect to login if they really want to cancel
        }}
      />
    </>
  );
}
