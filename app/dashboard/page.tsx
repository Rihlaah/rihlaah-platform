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
import Logo from '@/components/ui/Logo';
import OrganisationSelectModal from '@/components/ui/OrganisationSelectModal';

import type { UserOrganisation } from '@/lib/types';
import type { User } from '@supabase/supabase-js';

function redirectByRole(role: string, router: ReturnType<typeof useRouter>) {
  switch (role) {
    case 'admin':
      router.push('/dashboard/admin');
      break;
    case 'organisator':
      router.push('/dashboard/organisator');
      break;
    case 'guide':
      router.push('/dashboard/guide');
      break;
    case 'pilgrim':
      router.push('/dashboard/pilgrim');
      break;
    default:
      console.error('Dashboard: Unknown role:', role);
      router.push('/login');
  }
}

async function resolveRoleToUse(dbUserRole: string | string[]): Promise<string> {
  const { getPrimaryRole } = await import('@/lib/helpers/role-utils');
  const selectedRole = getCurrentRole();
  const roles = Array.isArray(dbUserRole) ? dbUserRole : [dbUserRole];

  if (selectedRole && roles.includes(selectedRole as (typeof roles)[number])) {
    return selectedRole;
  }

  return getPrimaryRole(roles) || 'pilgrim';
}

export default function DashboardPage() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [showOrganisationModal, setShowOrganisationModal] = useState(false);
  const [userOrganisations, setUserOrganisations] = useState<UserOrganisation[]>([]);
  const router = useRouter();

  useEffect(() => {
    const handleMultipleOrganisations = async (
      authUser: User,
      organisations: UserOrganisation[],
    ) => {
      const currentOrganisatieId = getCurrentOrganisatieId();

      if (!currentOrganisatieId) {
        setUserOrganisations(organisations);
        setShowOrganisationModal(true);
        setLoading(false);
        return;
      }

      const selectedOrg = organisations.find((org) => org.organisatie_id === currentOrganisatieId);

      if (!selectedOrg) {
        setUserOrganisations(organisations);
        setShowOrganisationModal(true);
        setLoading(false);
        return;
      }

      const dbUser = await userService.getUserByAuthIdAndOrganisatie(
        authUser.id,
        currentOrganisatieId,
      );

      if (!dbUser) {
        console.error('Dashboard: User not found for selected organisation');
        setUserOrganisations(organisations);
        setShowOrganisationModal(true);
        setLoading(false);
        return;
      }

      await updateLastLogin();
      const roleToUse = await resolveRoleToUse(dbUser.role);
      redirectByRole(roleToUse, router);
    };

    const handleSingleOrganisation = async (authUser: User) => {
      await updateLastLogin();

      const dbUser = await userService.getById(authUser.id);

      if (!dbUser) {
        console.error('Dashboard: User not found in database, redirecting to login');
        router.push('/login');
        return;
      }

      if (dbUser.status !== 'actief') {
        console.error('Dashboard: User is not active:', dbUser.status, 'redirecting to login');
        await supabase.auth.signOut();
        router.push('/login');
        return;
      }

      const roleToUse = await resolveRoleToUse(dbUser.role);
      redirectByRole(roleToUse, router);
    };

    const getUser = async () => {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();

        setUser(user);
        setLoading(false);

        if (!user) {
          console.warn('Dashboard: No user found, redirecting to login');
          router.push('/login');
          return;
        }

        const organisations = await userService.getUserOrganisations(user.id);

        if (organisations.length > 1) {
          await handleMultipleOrganisations(user, organisations);
          return;
        }

        await handleSingleOrganisation(user);
      } catch (err) {
        console.error('Dashboard: Error getting user:', err);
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
        console.error('Dashboard: User not found for selected organisation');
        setUserOrganisations(userOrganisations);
        setShowOrganisationModal(true);
        setLoading(false);
        return;
      }

      if (dbUser.status !== 'actief') {
        console.error('Dashboard: User is not active:', dbUser.status);
        await supabase.auth.signOut();
        router.push('/login');
        return;
      }

      await updateLastLogin();

      const { getPrimaryRole } = await import('@/lib/helpers/role-utils');
      const roles = Array.isArray(dbUser.role) ? dbUser.role : [dbUser.role];
      const primaryRole = getPrimaryRole(roles) || 'pilgrim';
      redirectByRole(primaryRole, router);
    } catch (error) {
      console.error('Dashboard: Error after organisation selection:', error);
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
