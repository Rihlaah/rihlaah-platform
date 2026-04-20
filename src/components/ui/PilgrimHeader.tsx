'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

import { getUserData } from '@/lib/auth-utils';
import { userService } from '@/lib/database';
import {
  getCurrentOrganisatieId,
  setCurrentOrganisatieId,
} from '@/lib/storage/organisation-storage';
import { setCurrentRole } from '@/lib/storage/role-storage';
import { supabase } from '@/lib/supabase/client';

import Logo from './Logo';
import OrganisationSelectModal from './OrganisationSelectModal';
import RoleSelectModal from './RoleSelectModal';

import type { UserOrganisation } from '@/lib/types';

interface PilgrimHeaderProps {
  currentPage?: string;
}

export default function PilgrimHeader({ currentPage = 'dashboard' }: PilgrimHeaderProps) {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [showUserDropdown, setShowUserDropdown] = useState(false);
  const [showOrganisationModal, setShowOrganisationModal] = useState(false);
  const [showRoleModal, setShowRoleModal] = useState(false);
  const [userOrganisations, setUserOrganisations] = useState<UserOrganisation[]>([]);
  const [userRoles, setUserRoles] = useState<string[]>([]);
  const [hasMultipleOrganisations, setHasMultipleOrganisations] = useState(false);
  const [hasMultipleRoles, setHasMultipleRoles] = useState(false);

  useEffect(() => {
    const getUser = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      setUser(user);

      // Check if user has multiple organisations and roles
      if (user) {
        try {
          const organisations = await userService.getUserOrganisations(user.id);
          setHasMultipleOrganisations(organisations.length > 1);
          if (organisations.length > 1) {
            setUserOrganisations(organisations);
          }

          // Check if user has multiple roles within current organisation
          const currentOrganisatieId = getCurrentOrganisatieId();
          if (currentOrganisatieId) {
            const userData = await getUserData(user.id);
            if (userData) {
              const roles = Array.isArray(userData.role) ? userData.role : [userData.role];
              const nonAdminRoles = roles.filter((r) => r !== 'admin');
              setHasMultipleRoles(nonAdminRoles.length > 1);
              if (nonAdminRoles.length > 1) {
                setUserRoles(nonAdminRoles);
              }
            }
          } else if (organisations.length === 1) {
            // Single organisation, check roles
            const userData = await getUserData(user.id);
            if (userData) {
              const roles = Array.isArray(userData.role) ? userData.role : [userData.role];
              const nonAdminRoles = roles.filter((r) => r !== 'admin');
              setHasMultipleRoles(nonAdminRoles.length > 1);
              if (nonAdminRoles.length > 1) {
                setUserRoles(nonAdminRoles);
              }
            }
          }
        } catch (error) {
          console.error('Error fetching user organisations/roles:', error);
        }
      }
    };
    getUser();
  }, []);

  // Close dropdowns when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (!target.closest('.relative')) {
        setShowUserDropdown(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.push('/login');
  };

  const handleSwitchOrganisation = () => {
    setShowUserDropdown(false);
    setShowOrganisationModal(true);
  };

  const handleOrganisationSelect = async (organisatieId: string) => {
    if (!user) {
      return;
    }

    setShowOrganisationModal(false);

    try {
      // Save selected organisation
      setCurrentOrganisatieId(organisatieId);

      // Check if user has multiple roles in this organisation
      const userData = await getUserData(user.id);
      if (userData) {
        const roles = Array.isArray(userData.role) ? userData.role : [userData.role];
        const nonAdminRoles = roles.filter((r) => r !== 'admin');

        if (nonAdminRoles.length > 1) {
          // Show role selection modal
          setUserRoles(nonAdminRoles);
          setShowRoleModal(true);
          return;
        } else {
          // Single role, set it and reload
          const roleToUse = roles.includes('admin') ? 'admin' : nonAdminRoles[0];
          if (roleToUse) {
            setCurrentRole(roleToUse);
          }
        }
      }

      // Reload page to refresh data with new organisation context
      window.location.reload();
    } catch (error) {
      console.error('Error switching organisation:', error);
    }
  };

  const handleSwitchRole = () => {
    setShowUserDropdown(false);
    setShowRoleModal(true);
  };

  const handleRoleSelect = async (role: string) => {
    if (!user) {
      return;
    }

    setShowRoleModal(false);

    try {
      // Save selected role
      setCurrentRole(role);

      // Redirect to appropriate dashboard
      if (role === 'organisator') {
        router.push('/dashboard/organisator');
      } else if (role === 'guide') {
        router.push('/dashboard/guide');
      } else if (role === 'pilgrim') {
        router.push('/dashboard/pilgrim');
      } else {
        // Reload page
        window.location.reload();
      }
    } catch (error) {
      console.error('Error switching role:', error);
    }
  };

  const getNavLinkClass = (page: string) => {
    const baseClass = 'text-gray-700 hover:text-yellow-400 transition-colors';
    const activeClass = 'border-b-2 border-yellow-400';

    if (currentPage === page) {
      return `${baseClass} ${activeClass}`;
    }

    return baseClass;
  };

  return (
    <header className="sticky top-0 z-50 border-b border-gray-200 bg-white">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between py-4">
          {/* Logo */}
          <div className="flex items-center">
            <button
              onClick={() => router.push('/dashboard/pilgrim')}
              className="transition-opacity hover:opacity-80"
            >
              <Logo size="md" showTagline={false} />
            </button>
          </div>

          {/* Navigation Links */}
          <nav className="hidden space-x-8 md:flex">
            <a href="/dashboard/pilgrim" className={getNavLinkClass('dashboard')}>
              Dashboard
            </a>
            <a href="/dashboard/pilgrim/reizen" className={getNavLinkClass('reizen')}>
              Mijn reizen
            </a>
            <a href="/dashboard/pilgrim/boekingen" className={getNavLinkClass('boekingen')}>
              Boekingen
            </a>
            <a href="/dashboard/pilgrim/profiel" className={getNavLinkClass('profiel')}>
              Profiel
            </a>
          </nav>

          {/* User Profile */}
          <div className="relative">
            <button
              onClick={() => setShowUserDropdown(!showUserDropdown)}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-yellow-400 transition-colors hover:bg-yellow-500"
            >
              <svg className="h-5 w-5 text-gray-700" fill="currentColor" viewBox="0 0 20 20">
                <path
                  fillRule="evenodd"
                  d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z"
                  clipRule="evenodd"
                />
              </svg>
            </button>

            {showUserDropdown && (
              <div className="absolute right-0 z-50 mt-2 w-48 rounded-md border border-gray-200 bg-white py-1 shadow-lg">
                <button
                  onClick={() => {
                    setShowUserDropdown(false);
                    router.push('/dashboard/pilgrim/profiel');
                  }}
                  className="block w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-100"
                >
                  Profiel
                </button>
                {hasMultipleOrganisations && (
                  <button
                    onClick={handleSwitchOrganisation}
                    className="block w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-100"
                  >
                    Organisatie wisselen
                  </button>
                )}
                {hasMultipleRoles && (
                  <button
                    onClick={handleSwitchRole}
                    className="block w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-100"
                  >
                    Rol wisselen
                  </button>
                )}
                <button
                  onClick={() => {
                    setShowUserDropdown(false);
                    handleSignOut();
                  }}
                  className="block w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-100"
                >
                  Uitloggen
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      <OrganisationSelectModal
        isOpen={showOrganisationModal}
        organisations={userOrganisations}
        onSelect={handleOrganisationSelect}
        onClose={() => setShowOrganisationModal(false)}
      />

      <RoleSelectModal
        isOpen={showRoleModal}
        roles={userRoles}
        onSelect={handleRoleSelect}
        onClose={() => setShowRoleModal(false)}
      />
    </header>
  );
}
