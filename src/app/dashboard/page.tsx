'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

import { updateLastLogin } from '@/lib/auth-utils';
import { userService } from '@/lib/database';
import {
  getCurrentOrganisatieId,
  setCurrentOrganisatieId,
} from '@/lib/storage/organisation-storage';
import { getCurrentRole } from '@/lib/storage/role-storage';
import { supabase } from '@/lib/supabase/client';
import Logo from '@/components/layout/Logo';
import OrganisationSelectModal from '@/components/modals/OrganisationSelectModal';

import type { UserOrganisation } from '@/lib/types';
import type { User } from '@supabase/supabase-js';

const ROLE_DASHBOARD_PATHS: Record<string, string> = {
  admin: '/dashboard/admin',
  organisator: '/dashboard/organisator',
  guide: '/dashboard/guide',
  pilgrim: '/dashboard/pilgrim',
};

function getDashboardPathForRole(role: string): string {
  return ROLE_DASHBOARD_PATHS[role] ?? '/login';
}

async function resolveEffectiveRole(dbUserRole: string | string[]): Promise<string> {
  const { getPrimaryRole } = await import('@/lib/helpers/role-utils');
  const selectedRole = getCurrentRole();
  const roles = Array.isArray(dbUserRole) ? dbUserRole : [dbUserRole];

  if (selectedRole && roles.includes(selectedRole as (typeof roles)[number])) {
    return selectedRole;
  }

  return getPrimaryRole(roles) ?? 'pilgrim';
}

export default function DashboardPage() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [showOrganisationModal, setShowOrganisationModal] = useState(false);
  const [userOrganisations, setUserOrganisations] = useState<UserOrganisation[]>([]);
  const router = useRouter();

  useEffect(() => {
    const promptOrganisationSelection = (organisations: UserOrganisation[]) => {
      setUserOrganisations(organisations);
      setShowOrganisationModal(true);
      setLoading(false);
    };

    const routeByResolvedRole = async (dbUserRole: string | string[]) => {
      const roleToUse = await resolveEffectiveRole(dbUserRole);
      router.push(getDashboardPathForRole(roleToUse));
    };

    const handleMultipleOrganisations = async (
      authUser: User,
      organisations: UserOrganisation[],
    ) => {
      const currentOrganisatieId = getCurrentOrganisatieId();

      if (!currentOrganisatieId) {
        promptOrganisationSelection(organisations);
        return;
      }

      const hasAccess = organisations.some((org) => org.organisatie_id === currentOrganisatieId);
      if (!hasAccess) {
        promptOrganisationSelection(organisations);
        return;
      }

      const dbUser = await userService.getUserByAuthIdAndOrganisatie(
        authUser.id,
        currentOrganisatieId,
      );

      if (!dbUser) {
        promptOrganisationSelection(organisations);
        return;
      }

      await updateLastLogin();
      await routeByResolvedRole(dbUser.role);
    };

    const handleSingleOrganisation = async (authUser: User) => {
      await updateLastLogin();

      const dbUser = await userService.getById(authUser.id);

      if (!dbUser) {
        router.push('/login');
        return;
      }

      if (dbUser.status !== 'actief') {
        await supabase.auth.signOut();
        router.push('/login');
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
          router.push('/login');
          return;
        }

        const organisations = await userService.getUserOrganisations(user.id);

        if (organisations.length > 1) {
          await handleMultipleOrganisations(user, organisations);
          return;
        }

        try {
          await handleSingleOrganisation(user);
        } catch {
          router.push('/login');
        }
      } catch {
        setLoading(false);
        router.push('/login');
      }
    };

    getUser();

    // Listen for auth changes
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || !session) {
        router.push('/login');
      } else {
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
          <p className="text-gray-500">Laden...</p>
        </div>
      </div>
    );
  }

  const handleOrganisationSelect = async (organisatieId: string) => {
    if (!user) {
      return;
    }

    setShowOrganisationModal(false);
    setLoading(true);

    try {
      setCurrentOrganisatieId(organisatieId);

      const dbUser = await userService.getUserByAuthIdAndOrganisatie(user.id, organisatieId);

      if (!dbUser) {
        setUserOrganisations(userOrganisations);
        setShowOrganisationModal(true);
        setLoading(false);
        return;
      }

      if (dbUser.status !== 'actief') {
        await supabase.auth.signOut();
        router.push('/login');
        return;
      }

      await updateLastLogin();

      const { getPrimaryRole } = await import('@/lib/helpers/role-utils');
      const primaryRole = getPrimaryRole(dbUser.role) ?? 'pilgrim';
      router.push(getDashboardPathForRole(primaryRole));
    } catch {
      setUserOrganisations(userOrganisations);
      setShowOrganisationModal(true);
      setLoading(false);
    }
  };

  return (
    <>
      <div className="flex min-h-screen items-center justify-center bg-white">
        <div className="text-center">
          <Logo size="2xl" showTagline={true} className="mb-4" />
          <p className="text-gray-500">Doorsturen naar dashboard...</p>
        </div>
      </div>

      <OrganisationSelectModal
        isOpen={showOrganisationModal}
        organisations={userOrganisations}
        onSelect={handleOrganisationSelect}
        onClose={() => {
          // Don't allow closing - user must select an organisation
          // Or redirect to login if they really want to cancel
        }}
      />
    </>
  );
}
