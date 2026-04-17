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

export default function DashboardPage() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [showOrganisationModal, setShowOrganisationModal] = useState(false);
  const [userOrganisations, setUserOrganisations] = useState<UserOrganisation[]>([]);
  const router = useRouter();

  useEffect(() => {
    const getUser = async () => {
      try {
        const {
          data: { user },
          error: _error,
        } = await supabase.auth.getUser();

        setUser(user);
        setLoading(false);

        if (!user) {
          router.push('/login');
          return;
        }

        // Check if user has multiple organisations
        const organisations = await userService.getUserOrganisations(user.id);

        // If user has multiple organisations, check if one is selected
        if (organisations.length > 1) {
          const currentOrganisatieId = getCurrentOrganisatieId();

          if (!currentOrganisatieId) {
            // No organisation selected - show modal
            setUserOrganisations(organisations);
            setShowOrganisationModal(true);
            setLoading(false);
            return;
          }

          // Verify selected organisation still exists and user has access
          const selectedOrg = organisations.find(
            (org) => org.organisatie_id === currentOrganisatieId,
          );
          if (!selectedOrg) {
            setUserOrganisations(organisations);
            setShowOrganisationModal(true);
            setLoading(false);
            return;
          }

          // Get user data for selected organisation
          const dbUser = await userService.getUserByAuthIdAndOrganisatie(
            user.id,
            currentOrganisatieId,
          );

          if (!dbUser) {
            console.error('Dashboard: User not found for selected organisation');
            setUserOrganisations(organisations);
            setShowOrganisationModal(true);
            setLoading(false);
            return;
          }

          // Update last_login timestamp
          await updateLastLogin();

          // Route based on selected role (from sessionStorage) or primary role (fallback)
          const { getPrimaryRole } = await import('@/lib/helpers/role-utils');
          const selectedRole = getCurrentRole();
          const roles = Array.isArray(dbUser.role) ? dbUser.role : [dbUser.role];

          // Use selected role if available and valid, otherwise use primary role
          const roleToUse =
            selectedRole && roles.includes(selectedRole as (typeof roles)[number])
              ? selectedRole
              : getPrimaryRole(dbUser.role);

          if (roleToUse === 'admin') {
            router.push('/dashboard/admin');
          } else if (roleToUse === 'organisator') {
            router.push('/dashboard/organisator');
          } else if (roleToUse === 'guide') {
            router.push('/dashboard/guide');
          } else if (roleToUse === 'pilgrim') {
            router.push('/dashboard/pilgrim');
          } else {
            console.error('Dashboard: Unknown role:', roleToUse);
            router.push('/login');
          }
          return;
        }

        // User has 0 or 1 organisation - use existing flow
        // Update last_login timestamp (in case user accessed dashboard directly)
        await updateLastLogin();

        // Get user role from database
        try {
          const dbUser = await userService.getById(user.id);

          if (!dbUser) {
            console.error('Dashboard: User not found in database, redirecting to login');
            router.push('/login');
            return;
          }

          // Check if user is active
          if (dbUser.status !== 'actief') {
            console.error('Dashboard: User is not active:', dbUser.status, 'redirecting to login');
            // Sign out the user since they shouldn't be authenticated
            await supabase.auth.signOut();
            router.push('/login');
            return;
          }

          // Route based on selected role (from sessionStorage) or primary role (fallback)

          const { getPrimaryRole } = await import('@/lib/helpers/role-utils');
          const selectedRole = getCurrentRole();
          const roles = Array.isArray(dbUser.role) ? dbUser.role : [dbUser.role];

          // Use selected role if available and valid, otherwise use primary role
          const roleToUse =
            selectedRole && roles.includes(selectedRole as (typeof roles)[number])
              ? selectedRole
              : getPrimaryRole(dbUser.role);

          switch (roleToUse) {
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
              console.error('Dashboard: Unknown user role:', roleToUse);
              router.push('/login');
          }
        } catch (dbError) {
          console.error('Dashboard: Error getting user from database:', dbError);
          router.push('/login');
        }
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
      // Save selected organisation
      setCurrentOrganisatieId(organisatieId);

      // Get user data for selected organisation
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

      // Update last_login timestamp
      await updateLastLogin();

      // Route based on role
      const { getPrimaryRole } = await import('@/lib/helpers/role-utils');
      const primaryRole = getPrimaryRole(dbUser.role);

      if (primaryRole === 'admin') {
        router.push('/dashboard/admin');
      } else if (primaryRole === 'organisator') {
        router.push('/dashboard/organisator');
      } else if (primaryRole === 'guide') {
        router.push('/dashboard/guide');
      } else if (primaryRole === 'pilgrim') {
        router.push('/dashboard/pilgrim');
      } else {
        console.error('Dashboard: Unknown role:', dbUser.role);
        router.push('/login');
      }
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
