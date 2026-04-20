'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

import { BarChart3 } from 'lucide-react';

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

interface OrganisatorHeaderProps {
  currentPage?: string;
}

export default function OrganisatorHeader({ currentPage = 'dashboard' }: OrganisatorHeaderProps) {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [activeDropdown, setActiveDropdown] = useState<string | null>(null);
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

  // Toggle dropdown function
  const toggleDropdown = (name: string) => {
    setActiveDropdown(activeDropdown === name ? null : name);
  };

  // Close dropdowns when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (!target.closest('.relative')) {
        setActiveDropdown(null);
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
    setActiveDropdown(null);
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
    setActiveDropdown(null);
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
    const baseClass =
      'text-base font-medium text-gray-700 hover:text-gray-900 transition-colors px-3 py-2 rounded-md';

    // Check if current page is a beheer sub-page
    const isBeheerActive =
      currentPage === 'beheer' || currentPage === 'begeleiders' || currentPage === 'pelgrims';
    // Check if current page is a boekingen sub-page
    const isBoekingenActive =
      currentPage === 'boekingen' ||
      currentPage === 'boekingen-overzicht' ||
      currentPage === 'boekingen-statistieken' ||
      currentPage === 'boekingen-instellingen' ||
      currentPage === 'boekingen-kortingscodes';

    if (
      currentPage === page ||
      (page === 'beheer' && isBeheerActive) ||
      (page === 'boekingen' && isBoekingenActive)
    ) {
      return `${baseClass} text-yellow-600 bg-yellow-50`;
    }

    return baseClass;
  };

  return (
    <header className="sticky top-0 z-50 border-b border-gray-200 bg-white">
      <div className="mx-auto max-w-screen-2xl px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between py-4">
          {/* Logo + Navigation Links (Left Side) */}
          <div className="flex items-center gap-8">
            <button
              onClick={() => router.push('/dashboard/organisator')}
              className="transition-opacity hover:opacity-80"
            >
              <Logo size="lg" showTagline={false} />
            </button>

            {/* Navigation Links */}
            <nav className="hidden items-center gap-1 md:flex">
              <a href="/dashboard/organisator" className={getNavLinkClass('dashboard')}>
                Dashboard
              </a>
              <a href="/dashboard/organisator/reizen" className={getNavLinkClass('reizen')}>
                Reizen
              </a>

              {/* Boekingen Dropdown */}
              <div className="relative">
                <button
                  onClick={() => toggleDropdown('boekingen')}
                  className={`${getNavLinkClass('boekingen')} flex items-center gap-1.5`}
                >
                  <span>Boekingen</span>
                  <svg
                    className={`h-4 w-4 transition-transform ${activeDropdown === 'boekingen' ? 'rotate-180' : ''}`}
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M19 9l-7 7-7-7"
                    />
                  </svg>
                </button>

                {activeDropdown === 'boekingen' && (
                  <div className="ring-opacity-5 absolute top-full left-0 z-50 mt-2 w-64 rounded-xl bg-white py-2 shadow-xl ring-1 ring-black">
                    <a
                      href="/dashboard/organisator/boekingen/overzicht"
                      className={`flex items-center gap-3 p-3 transition-colors ${
                        currentPage === 'boekingen-overzicht'
                          ? 'bg-yellow-50 text-yellow-700'
                          : 'text-gray-700 hover:bg-gray-50'
                      } mx-2 rounded-lg`}
                      onClick={() => setActiveDropdown(null)}
                    >
                      <svg
                        className="h-5 w-5 flex-shrink-0"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"
                        />
                      </svg>
                      <span className="text-base font-medium">Overzicht</span>
                    </a>
                    <a
                      href="/dashboard/organisator/boekingen/statistieken"
                      className={`flex items-center gap-3 p-3 transition-colors ${
                        currentPage === 'boekingen-statistieken'
                          ? 'bg-yellow-50 text-yellow-700'
                          : 'text-gray-700 hover:bg-gray-50'
                      } mx-2 rounded-lg`}
                      onClick={() => setActiveDropdown(null)}
                    >
                      <svg
                        className="h-5 w-5 flex-shrink-0"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
                        />
                      </svg>
                      <span className="text-base font-medium">Statistieken</span>
                    </a>
                    <a
                      href="/dashboard/organisator/boekingen/analytics"
                      className={`flex items-center gap-3 p-3 transition-colors ${
                        currentPage === 'boekingen-analytics'
                          ? 'bg-yellow-50 text-yellow-700'
                          : 'text-gray-700 hover:bg-gray-50'
                      } mx-2 rounded-lg`}
                      onClick={() => setActiveDropdown(null)}
                    >
                      <BarChart3 className="h-5 w-5 flex-shrink-0" />
                      <span className="text-base font-medium">Analytics</span>
                    </a>
                    <a
                      href="/dashboard/organisator/boekingen/instellingen"
                      className={`flex items-center gap-3 p-3 transition-colors ${
                        currentPage === 'boekingen-instellingen'
                          ? 'bg-yellow-50 text-yellow-700'
                          : 'text-gray-700 hover:bg-gray-50'
                      } mx-2 rounded-lg`}
                      onClick={() => setActiveDropdown(null)}
                    >
                      <svg
                        className="h-5 w-5 flex-shrink-0"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
                        />
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                        />
                      </svg>
                      <span className="text-base font-medium">Instellingen</span>
                    </a>
                    <a
                      href="/dashboard/organisator/boekingen/kortingscodes"
                      className={`flex items-center gap-3 p-3 transition-colors ${
                        currentPage === 'boekingen-kortingscodes'
                          ? 'bg-yellow-50 text-yellow-700'
                          : 'text-gray-700 hover:bg-gray-50'
                      } mx-2 rounded-lg`}
                      onClick={() => setActiveDropdown(null)}
                    >
                      <svg
                        className="h-5 w-5 flex-shrink-0"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z"
                        />
                      </svg>
                      <span className="text-base font-medium">Kortingscodes</span>
                    </a>
                  </div>
                )}
              </div>

              {/* Beheer Dropdown */}
              <div className="relative">
                <button
                  onClick={() => toggleDropdown('beheer')}
                  className={`${getNavLinkClass('beheer')} flex items-center gap-1.5`}
                >
                  <span>Beheer</span>
                  <svg
                    className={`h-4 w-4 transition-transform ${activeDropdown === 'beheer' ? 'rotate-180' : ''}`}
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M19 9l-7 7-7-7"
                    />
                  </svg>
                </button>

                {activeDropdown === 'beheer' && (
                  <div className="ring-opacity-5 absolute top-full left-0 z-50 mt-2 w-64 rounded-xl bg-white py-2 shadow-xl ring-1 ring-black">
                    <a
                      href="/dashboard/organisator/begeleiders"
                      className={`flex items-center gap-3 p-3 transition-colors ${
                        currentPage === 'begeleiders'
                          ? 'bg-yellow-50 text-yellow-700'
                          : 'text-gray-700 hover:bg-gray-50'
                      } mx-2 rounded-lg`}
                      onClick={() => setActiveDropdown(null)}
                    >
                      <svg
                        className="h-5 w-5 flex-shrink-0"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                        />
                      </svg>
                      <span className="text-base font-medium">Begeleiders</span>
                    </a>
                    <a
                      href="/dashboard/organisator/pelgrims"
                      className={`flex items-center gap-3 p-3 transition-colors ${
                        currentPage === 'pelgrims'
                          ? 'bg-yellow-50 text-yellow-700'
                          : 'text-gray-700 hover:bg-gray-50'
                      } mx-2 rounded-lg`}
                      onClick={() => setActiveDropdown(null)}
                    >
                      <svg
                        className="h-5 w-5 flex-shrink-0"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"
                        />
                      </svg>
                      <span className="text-base font-medium">Pelgrims</span>
                    </a>
                  </div>
                )}
              </div>

              <a
                href="/dashboard/organisator/mijn-organisatie"
                className={getNavLinkClass('mijn-organisatie')}
              >
                Mijn organisatie
              </a>
              <a href="/dashboard/organisator/feedback" className={getNavLinkClass('feedback')}>
                Feedback
              </a>
            </nav>
          </div>

          {/* User Profile */}
          <div className="relative">
            <button
              onClick={() => toggleDropdown('user')}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-yellow-400 transition-colors hover:bg-yellow-500"
            >
              <svg className="h-5 w-5 text-gray-700" fill="currentColor" viewBox="0 0 20 20">
                <path
                  fillRule="evenodd"
                  d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z"
                  clipRule="evenodd"
                />
              </svg>
            </button>

            {activeDropdown === 'user' && (
              <div className="ring-opacity-5 absolute right-0 z-50 mt-2 w-56 rounded-xl bg-white py-2 shadow-xl ring-1 ring-black">
                <button
                  onClick={() => {
                    setActiveDropdown(null);
                    router.push('/dashboard/organisator/profiel');
                  }}
                  className="mx-2 flex w-[calc(100%-1rem)] items-center gap-3 rounded-lg p-3 text-base font-medium text-gray-700 transition-colors hover:bg-gray-50"
                >
                  <svg
                    className="h-5 w-5 flex-shrink-0"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                    />
                  </svg>
                  <span>Profiel</span>
                </button>
                {hasMultipleOrganisations && (
                  <button
                    onClick={handleSwitchOrganisation}
                    className="mx-2 flex w-[calc(100%-1rem)] items-center gap-3 rounded-lg p-3 text-base font-medium text-gray-700 transition-colors hover:bg-gray-50"
                  >
                    <svg
                      className="h-5 w-5 flex-shrink-0"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"
                      />
                    </svg>
                    <span>Organisatie wisselen</span>
                  </button>
                )}
                {hasMultipleRoles && (
                  <button
                    onClick={handleSwitchRole}
                    className="mx-2 flex w-[calc(100%-1rem)] items-center gap-3 rounded-lg p-3 text-base font-medium text-gray-700 transition-colors hover:bg-gray-50"
                  >
                    <svg
                      className="h-5 w-5 flex-shrink-0"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
                      />
                    </svg>
                    <span>Rol wisselen</span>
                  </button>
                )}
                <div className="my-2 border-t border-gray-100"></div>
                <button
                  onClick={() => {
                    setActiveDropdown(null);
                    handleSignOut();
                  }}
                  className="mx-2 flex w-[calc(100%-1rem)] items-center gap-3 rounded-lg p-3 text-base font-medium text-red-600 transition-colors hover:bg-red-50"
                >
                  <svg
                    className="h-5 w-5 flex-shrink-0"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
                    />
                  </svg>
                  <span>Uitloggen</span>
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
