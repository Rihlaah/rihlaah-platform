'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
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
import type { User } from '@supabase/supabase-js';

const ROLE_DASHBOARD_MAP: Record<string, string> = {
  organisator: '/dashboard/organisator',
  guide: '/dashboard/guide',
  pilgrim: '/dashboard/pilgrim',
};

function getRolesFromUserData(userData: { role: string | string[] }): string[] {
  return Array.isArray(userData.role) ? userData.role : [userData.role];
}

function filterNonAdminRoles(roles: string[]): string[] {
  return roles.filter((role) => role !== 'admin');
}

async function fetchUserRoles(userId: string): Promise<{
  hasMultiple: boolean;
  nonAdminRoles: string[];
}> {
  const userData = await getUserData(userId);
  if (!userData) {
    return { hasMultiple: false, nonAdminRoles: [] };
  }

  const roles = getRolesFromUserData(userData);
  const nonAdminRoles = filterNonAdminRoles(roles);
  return {
    hasMultiple: nonAdminRoles.length > 1,
    nonAdminRoles,
  };
}

interface OrganisationSelectCallbacks {
  setUserRoles: (roles: string[]) => void;
  setShowRoleModal: (show: boolean) => void;
  setShowOrganisationModal: (show: boolean) => void;
}

async function processOrganisationSelect(
  userId: string,
  organisatieId: string,
  callbacks: OrganisationSelectCallbacks,
): Promise<void> {
  callbacks.setShowOrganisationModal(false);
  setCurrentOrganisatieId(organisatieId);

  const userData = await getUserData(userId);
  if (userData) {
    const roles = getRolesFromUserData(userData);
    const nonAdminRoles = filterNonAdminRoles(roles);

    if (nonAdminRoles.length > 1) {
      callbacks.setUserRoles(nonAdminRoles);
      callbacks.setShowRoleModal(true);
      return;
    }

    const roleToUse = roles.includes('admin') ? 'admin' : nonAdminRoles[0];
    if (roleToUse) {
      setCurrentRole(roleToUse);
    }
  }
  window.location.reload();
}

function processRoleSelect(
  role: string,
  router: ReturnType<typeof useRouter>,
  setShowRoleModal: (show: boolean) => void,
): void {
  setShowRoleModal(false);
  setCurrentRole(role);

  const dashboardPath = ROLE_DASHBOARD_MAP[role];
  if (dashboardPath) {
    router.push(dashboardPath);
  } else {
    window.location.reload();
  }
}

function useOrganisatorHeaderData() {
  const [user, setUser] = useState<User | null>(null);
  const [userOrganisations, setUserOrganisations] = useState<UserOrganisation[]>([]);
  const [userRoles, setUserRoles] = useState<string[]>([]);
  const [hasMultipleOrganisations, setHasMultipleOrganisations] = useState(false);
  const [hasMultipleRoles, setHasMultipleRoles] = useState(false);

  useEffect(() => {
    const loadUserData = async () => {
      const {
        data: { user: authUser },
      } = await supabase.auth.getUser();
      setUser(authUser);

      if (!authUser) {
        return;
      }

      try {
        const organisations = await userService.getUserOrganisations(authUser.id);
        setHasMultipleOrganisations(organisations.length > 1);
        if (organisations.length > 1) {
          setUserOrganisations(organisations);
        }

        const shouldCheckRoles = getCurrentOrganisatieId() !== null || organisations.length === 1;

        if (shouldCheckRoles) {
          const roleData = await fetchUserRoles(authUser.id);
          setHasMultipleRoles(roleData.hasMultiple);
          if (roleData.hasMultiple) {
            setUserRoles(roleData.nonAdminRoles);
          }
        }
      } catch (error) {
        console.error('Error fetching user organisations/roles:', error);
      }
    };
    loadUserData();
  }, []);

  return {
    user,
    userOrganisations,
    userRoles,
    setUserRoles,
    hasMultipleOrganisations,
    hasMultipleRoles,
  };
}

function useClickOutsideHandler(onClickOutside: () => void) {
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (!target.closest('.relative')) {
        onClickOutside();
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [onClickOutside]);
}

function useOrganisatorHeaderActions(user: User | null, setUserRoles: (roles: string[]) => void) {
  const [showOrganisationModal, setShowOrganisationModal] = useState(false);
  const [showRoleModal, setShowRoleModal] = useState(false);
  const [activeDropdown, setActiveDropdown] = useState<string | null>(null);
  const router = useRouter();

  const toggleDropdown = (name: string) => {
    setActiveDropdown(activeDropdown === name ? null : name);
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.push('/login');
  };

  const handleOrganisationSelect = async (organisatieId: string) => {
    if (!user) {
      return;
    }
    try {
      await processOrganisationSelect(user.id, organisatieId, {
        setUserRoles,
        setShowRoleModal,
        setShowOrganisationModal,
      });
    } catch (error) {
      console.error('Error switching organisation:', error);
    }
  };

  const handleRoleSelect = async (role: string) => {
    if (!user) {
      return;
    }
    try {
      processRoleSelect(role, router, setShowRoleModal);
    } catch (error) {
      console.error('Error switching role:', error);
    }
  };

  return {
    router,
    activeDropdown,
    setActiveDropdown,
    toggleDropdown,
    showOrganisationModal,
    setShowOrganisationModal,
    showRoleModal,
    setShowRoleModal,
    handleSignOut,
    handleOrganisationSelect,
    handleRoleSelect,
  };
}

function getNavLinkClass(currentPage: string, page: string): string {
  const baseClass =
    'text-base font-medium text-gray-700 hover:text-gray-900 transition-colors px-3 py-2 rounded-md';

  const isActive = isPageActive(currentPage, page);
  return isActive ? `${baseClass} text-yellow-600 bg-yellow-50` : baseClass;
}

function isPageActive(currentPage: string, page: string): boolean {
  if (currentPage === page) {
    return true;
  }
  if (page === 'beheer') {
    return isBeheerPage(currentPage);
  }
  if (page === 'boekingen') {
    return isBoekingenPage(currentPage);
  }
  return false;
}

function isBeheerPage(currentPage: string): boolean {
  return currentPage === 'beheer' || currentPage === 'begeleiders' || currentPage === 'pelgrims';
}

function isBoekingenPage(currentPage: string): boolean {
  return (
    currentPage === 'boekingen' ||
    currentPage === 'boekingen-overzicht' ||
    currentPage === 'boekingen-statistieken' ||
    currentPage === 'boekingen-instellingen' ||
    currentPage === 'boekingen-kortingscodes'
  );
}

function getDropdownItemClass(currentPage: string, itemPage: string): string {
  const isActive = currentPage === itemPage;
  const colorClass = isActive ? 'bg-yellow-50 text-yellow-700' : 'text-gray-700 hover:bg-gray-50';
  return `flex items-center gap-3 p-3 transition-colors ${colorClass} mx-2 rounded-lg`;
}

interface DropdownMenuItemProps {
  currentPage: string;
  closeDropdown: () => void;
}

function BoekingenDropdown({
  currentPage,
  activeDropdown,
  toggleDropdown,
  closeDropdown,
}: {
  currentPage: string;
  activeDropdown: string | null;
  toggleDropdown: (name: string) => void;
  closeDropdown: () => void;
}) {
  return (
    <div className="relative">
      <button
        onClick={() => toggleDropdown('boekingen')}
        className={`${getNavLinkClass(currentPage, 'boekingen')} flex items-center gap-1.5`}
      >
        <span>Boekingen</span>
        <svg
          className={`h-4 w-4 transition-transform ${activeDropdown === 'boekingen' ? 'rotate-180' : ''}`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {activeDropdown === 'boekingen' && (
        <div className="ring-opacity-5 absolute top-full left-0 z-50 mt-2 w-64 rounded-xl bg-white py-2 shadow-xl ring-1 ring-black">
          <BoekingenDropdownTopItems currentPage={currentPage} closeDropdown={closeDropdown} />
          <BoekingenDropdownBottomItems currentPage={currentPage} closeDropdown={closeDropdown} />
        </div>
      )}
    </div>
  );
}

function BoekingenDropdownTopItems({ currentPage, closeDropdown }: DropdownMenuItemProps) {
  return (
    <>
      <Link
        href="/dashboard/organisator/boekingen/overzicht"
        className={getDropdownItemClass(currentPage, 'boekingen-overzicht')}
        onClick={closeDropdown}
      >
        <svg className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"
          />
        </svg>
        <span className="text-base font-medium">Overzicht</span>
      </Link>
      <Link
        href="/dashboard/organisator/boekingen/statistieken"
        className={getDropdownItemClass(currentPage, 'boekingen-statistieken')}
        onClick={closeDropdown}
      >
        <svg className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
          />
        </svg>
        <span className="text-base font-medium">Statistieken</span>
      </Link>
      <Link
        href="/dashboard/organisator/boekingen/analytics"
        className={getDropdownItemClass(currentPage, 'boekingen-analytics')}
        onClick={closeDropdown}
      >
        <BarChart3 className="h-5 w-5 shrink-0" />
        <span className="text-base font-medium">Analytics</span>
      </Link>
    </>
  );
}

function BoekingenDropdownBottomItems({ currentPage, closeDropdown }: DropdownMenuItemProps) {
  return (
    <>
      <Link
        href="/dashboard/organisator/boekingen/instellingen"
        className={getDropdownItemClass(currentPage, 'boekingen-instellingen')}
        onClick={closeDropdown}
      >
        <svg className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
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
      </Link>
      <Link
        href="/dashboard/organisator/boekingen/kortingscodes"
        className={getDropdownItemClass(currentPage, 'boekingen-kortingscodes')}
        onClick={closeDropdown}
      >
        <svg className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z"
          />
        </svg>
        <span className="text-base font-medium">Kortingscodes</span>
      </Link>
    </>
  );
}

function BeheerDropdown({
  currentPage,
  activeDropdown,
  toggleDropdown,
  closeDropdown,
}: {
  currentPage: string;
  activeDropdown: string | null;
  toggleDropdown: (name: string) => void;
  closeDropdown: () => void;
}) {
  return (
    <div className="relative">
      <button
        onClick={() => toggleDropdown('beheer')}
        className={`${getNavLinkClass(currentPage, 'beheer')} flex items-center gap-1.5`}
      >
        <span>Beheer</span>
        <svg
          className={`h-4 w-4 transition-transform ${activeDropdown === 'beheer' ? 'rotate-180' : ''}`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {activeDropdown === 'beheer' && (
        <BeheerDropdownMenu currentPage={currentPage} closeDropdown={closeDropdown} />
      )}
    </div>
  );
}

function BeheerDropdownMenu({ currentPage, closeDropdown }: DropdownMenuItemProps) {
  return (
    <div className="ring-opacity-5 absolute top-full left-0 z-50 mt-2 w-64 rounded-xl bg-white py-2 shadow-xl ring-1 ring-black">
      <Link
        href="/dashboard/organisator/begeleiders"
        className={getDropdownItemClass(currentPage, 'begeleiders')}
        onClick={closeDropdown}
      >
        <svg className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
          />
        </svg>
        <span className="text-base font-medium">Begeleiders</span>
      </Link>
      <Link
        href="/dashboard/organisator/pelgrims"
        className={getDropdownItemClass(currentPage, 'pelgrims')}
        onClick={closeDropdown}
      >
        <svg className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"
          />
        </svg>
        <span className="text-base font-medium">Pelgrims</span>
      </Link>
    </div>
  );
}

function OrganisatorNavigation({
  currentPage,
  activeDropdown,
  toggleDropdown,
  closeDropdown,
}: {
  currentPage: string;
  activeDropdown: string | null;
  toggleDropdown: (name: string) => void;
  closeDropdown: () => void;
}) {
  return (
    <nav className="hidden items-center gap-1 md:flex">
      <Link href="/dashboard/organisator" className={getNavLinkClass(currentPage, 'dashboard')}>
        Dashboard
      </Link>
      <Link href="/dashboard/organisator/reizen" className={getNavLinkClass(currentPage, 'reizen')}>
        Reizen
      </Link>

      <BoekingenDropdown
        currentPage={currentPage}
        activeDropdown={activeDropdown}
        toggleDropdown={toggleDropdown}
        closeDropdown={closeDropdown}
      />

      <BeheerDropdown
        currentPage={currentPage}
        activeDropdown={activeDropdown}
        toggleDropdown={toggleDropdown}
        closeDropdown={closeDropdown}
      />

      <Link
        href="/dashboard/organisator/mijn-organisatie"
        className={getNavLinkClass(currentPage, 'mijn-organisatie')}
      >
        Mijn organisatie
      </Link>
      <Link
        href="/dashboard/organisator/feedback"
        className={getNavLinkClass(currentPage, 'feedback')}
      >
        Feedback
      </Link>
    </nav>
  );
}

interface UserProfileMenuProps {
  onClose: () => void;
  onSwitchOrganisation: () => void;
  onSwitchRole: () => void;
  onSignOut: () => void;
  hasMultipleOrganisations: boolean;
  hasMultipleRoles: boolean;
  router: ReturnType<typeof useRouter>;
}

function UserProfileDropdown({
  activeDropdown,
  toggleDropdown,
  ...menuProps
}: UserProfileMenuProps & {
  activeDropdown: string | null;
  toggleDropdown: (name: string) => void;
}) {
  return (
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

      {activeDropdown === 'user' && <UserProfileDropdownMenu {...menuProps} />}
    </div>
  );
}

function UserProfileMenuActions({
  onClose,
  router,
}: {
  onClose: () => void;
  router: ReturnType<typeof useRouter>;
}) {
  return (
    <button
      onClick={() => {
        onClose();
        router.push('/dashboard/organisator/profiel');
      }}
      className="mx-2 flex w-[calc(100%-1rem)] items-center gap-3 rounded-lg p-3 text-base font-medium text-gray-700 transition-colors hover:bg-gray-50"
    >
      <svg className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
        />
      </svg>
      <span>Profiel</span>
    </button>
  );
}

function UserProfileSwitchButtons({
  onSwitchOrganisation,
  onSwitchRole,
  hasMultipleOrganisations,
  hasMultipleRoles,
}: {
  onSwitchOrganisation: () => void;
  onSwitchRole: () => void;
  hasMultipleOrganisations: boolean;
  hasMultipleRoles: boolean;
}) {
  return (
    <>
      {hasMultipleOrganisations && (
        <button
          onClick={onSwitchOrganisation}
          className="mx-2 flex w-[calc(100%-1rem)] items-center gap-3 rounded-lg p-3 text-base font-medium text-gray-700 transition-colors hover:bg-gray-50"
        >
          <svg className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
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
          onClick={onSwitchRole}
          className="mx-2 flex w-[calc(100%-1rem)] items-center gap-3 rounded-lg p-3 text-base font-medium text-gray-700 transition-colors hover:bg-gray-50"
        >
          <svg className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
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
    </>
  );
}

function UserProfileSignOutButton({
  onClose,
  onSignOut,
}: {
  onClose: () => void;
  onSignOut: () => void;
}) {
  return (
    <>
      <div className="my-2 border-t border-gray-100"></div>
      <button
        onClick={() => {
          onClose();
          onSignOut();
        }}
        className="mx-2 flex w-[calc(100%-1rem)] items-center gap-3 rounded-lg p-3 text-base font-medium text-red-600 transition-colors hover:bg-red-50"
      >
        <svg className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
          />
        </svg>
        <span>Uitloggen</span>
      </button>
    </>
  );
}

function UserProfileDropdownMenu({
  onClose,
  onSwitchOrganisation,
  onSwitchRole,
  onSignOut,
  hasMultipleOrganisations,
  hasMultipleRoles,
  router,
}: UserProfileMenuProps) {
  return (
    <div className="ring-opacity-5 absolute right-0 z-50 mt-2 w-56 rounded-xl bg-white py-2 shadow-xl ring-1 ring-black">
      <UserProfileMenuActions onClose={onClose} router={router} />
      <UserProfileSwitchButtons
        onSwitchOrganisation={onSwitchOrganisation}
        onSwitchRole={onSwitchRole}
        hasMultipleOrganisations={hasMultipleOrganisations}
        hasMultipleRoles={hasMultipleRoles}
      />
      <UserProfileSignOutButton onClose={onClose} onSignOut={onSignOut} />
    </div>
  );
}

function OrganisatorHeaderBar({
  currentPage,
  router,
  activeDropdown,
  toggleDropdown,
  closeDropdown,
  userProfileMenuProps,
}: {
  currentPage: string;
  router: ReturnType<typeof useRouter>;
  activeDropdown: string | null;
  toggleDropdown: (name: string) => void;
  closeDropdown: () => void;
  userProfileMenuProps: UserProfileMenuProps;
}) {
  return (
    <div className="mx-auto max-w-screen-2xl px-4 sm:px-6 lg:px-8">
      <div className="flex items-center justify-between py-4">
        <div className="flex items-center gap-8">
          <button
            onClick={() => router.push('/dashboard/organisator')}
            className="transition-opacity hover:opacity-80"
          >
            <Logo size="lg" showTagline={false} />
          </button>

          <OrganisatorNavigation
            currentPage={currentPage}
            activeDropdown={activeDropdown}
            toggleDropdown={toggleDropdown}
            closeDropdown={closeDropdown}
          />
        </div>

        <UserProfileDropdown
          activeDropdown={activeDropdown}
          toggleDropdown={toggleDropdown}
          {...userProfileMenuProps}
        />
      </div>
    </div>
  );
}

function OrganisatorHeaderModals({
  showOrganisationModal,
  showRoleModal,
  userOrganisations,
  userRoles,
  onOrganisationSelect,
  onRoleSelect,
  onCloseOrganisationModal,
  onCloseRoleModal,
}: {
  showOrganisationModal: boolean;
  showRoleModal: boolean;
  userOrganisations: UserOrganisation[];
  userRoles: string[];
  onOrganisationSelect: (organisatieId: string) => void;
  onRoleSelect: (role: string) => void;
  onCloseOrganisationModal: () => void;
  onCloseRoleModal: () => void;
}) {
  return (
    <>
      <OrganisationSelectModal
        isOpen={showOrganisationModal}
        organisations={userOrganisations}
        onSelect={onOrganisationSelect}
        onClose={onCloseOrganisationModal}
      />
      <RoleSelectModal
        isOpen={showRoleModal}
        roles={userRoles}
        onSelect={onRoleSelect}
        onClose={onCloseRoleModal}
      />
    </>
  );
}

interface OrganisatorHeaderProps {
  currentPage?: string;
}

export default function OrganisatorHeader({ currentPage = 'dashboard' }: OrganisatorHeaderProps) {
  const {
    user,
    userOrganisations,
    userRoles,
    setUserRoles,
    hasMultipleOrganisations,
    hasMultipleRoles,
  } = useOrganisatorHeaderData();
  const actions = useOrganisatorHeaderActions(user, setUserRoles);
  useClickOutsideHandler(() => actions.setActiveDropdown(null));

  const closeDropdown = () => actions.setActiveDropdown(null);

  return (
    <header className="sticky top-0 z-50 border-b border-gray-200 bg-white">
      <OrganisatorHeaderBar
        currentPage={currentPage}
        router={actions.router}
        activeDropdown={actions.activeDropdown}
        toggleDropdown={actions.toggleDropdown}
        closeDropdown={closeDropdown}
        userProfileMenuProps={{
          onClose: closeDropdown,
          onSwitchOrganisation: () => {
            closeDropdown();
            actions.setShowOrganisationModal(true);
          },
          onSwitchRole: () => {
            closeDropdown();
            actions.setShowRoleModal(true);
          },
          onSignOut: actions.handleSignOut,
          hasMultipleOrganisations,
          hasMultipleRoles,
          router: actions.router,
        }}
      />

      <OrganisatorHeaderModals
        showOrganisationModal={actions.showOrganisationModal}
        showRoleModal={actions.showRoleModal}
        userOrganisations={userOrganisations}
        userRoles={userRoles}
        onOrganisationSelect={actions.handleOrganisationSelect}
        onRoleSelect={actions.handleRoleSelect}
        onCloseOrganisationModal={() => actions.setShowOrganisationModal(false)}
        onCloseRoleModal={() => actions.setShowRoleModal(false)}
      />
    </header>
  );
}
