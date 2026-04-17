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

function usePilgrimHeaderData() {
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

function usePilgrimHeaderActions(user: User | null, setUserRoles: (roles: string[]) => void) {
  const [showOrganisationModal, setShowOrganisationModal] = useState(false);
  const [showRoleModal, setShowRoleModal] = useState(false);
  const [showUserDropdown, setShowUserDropdown] = useState(false);
  const router = useRouter();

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
    showUserDropdown,
    setShowUserDropdown,
    showOrganisationModal,
    setShowOrganisationModal,
    showRoleModal,
    setShowRoleModal,
    handleSignOut,
    handleOrganisationSelect,
    handleRoleSelect,
  };
}

function PilgrimNavigation({ getNavLinkClass }: { getNavLinkClass: (page: string) => string }) {
  return (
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
  );
}

interface PilgrimUserDropdownProps {
  showUserDropdown: boolean;
  onToggle: () => void;
  onSignOut: () => void;
  onSwitchOrganisation: () => void;
  onSwitchRole: () => void;
  hasMultipleOrganisations: boolean;
  hasMultipleRoles: boolean;
  router: ReturnType<typeof useRouter>;
}

function PilgrimUserDropdownMenu({
  onToggle,
  onSignOut,
  onSwitchOrganisation,
  onSwitchRole,
  hasMultipleOrganisations,
  hasMultipleRoles,
  router,
}: Omit<PilgrimUserDropdownProps, 'showUserDropdown'>) {
  return (
    <div className="absolute right-0 z-50 mt-2 w-48 rounded-md border border-gray-200 bg-white py-1 shadow-lg">
      <button
        onClick={() => {
          onToggle();
          router.push('/dashboard/pilgrim/profiel');
        }}
        className="block w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-100"
      >
        Profiel
      </button>
      {hasMultipleOrganisations && (
        <button
          onClick={onSwitchOrganisation}
          className="block w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-100"
        >
          Organisatie wisselen
        </button>
      )}
      {hasMultipleRoles && (
        <button
          onClick={onSwitchRole}
          className="block w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-100"
        >
          Rol wisselen
        </button>
      )}
      <button
        onClick={() => {
          onToggle();
          onSignOut();
        }}
        className="block w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-100"
      >
        Uitloggen
      </button>
    </div>
  );
}

function PilgrimUserDropdown({
  showUserDropdown,
  onToggle,
  onSignOut,
  onSwitchOrganisation,
  onSwitchRole,
  hasMultipleOrganisations,
  hasMultipleRoles,
  router,
}: PilgrimUserDropdownProps) {
  return (
    <div className="relative">
      <button
        onClick={onToggle}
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
        <PilgrimUserDropdownMenu
          onToggle={onToggle}
          onSignOut={onSignOut}
          onSwitchOrganisation={onSwitchOrganisation}
          onSwitchRole={onSwitchRole}
          hasMultipleOrganisations={hasMultipleOrganisations}
          hasMultipleRoles={hasMultipleRoles}
          router={router}
        />
      )}
    </div>
  );
}

function PilgrimHeaderBar({
  router,
  getNavLinkClass,
  dropdownProps,
}: {
  router: ReturnType<typeof useRouter>;
  getNavLinkClass: (page: string) => string;
  dropdownProps: PilgrimUserDropdownProps;
}) {
  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
      <div className="flex items-center justify-between py-4">
        <div className="flex items-center">
          <button
            onClick={() => router.push('/dashboard/pilgrim')}
            className="transition-opacity hover:opacity-80"
          >
            <Logo size="md" showTagline={false} />
          </button>
        </div>

        <PilgrimNavigation getNavLinkClass={getNavLinkClass} />
        <PilgrimUserDropdown {...dropdownProps} />
      </div>
    </div>
  );
}

function getPilgrimNavLinkClass(currentPage: string, page: string): string {
  const baseClass = 'text-gray-700 hover:text-yellow-400 transition-colors';
  const activeClass = 'border-b-2 border-yellow-400';
  return currentPage === page ? `${baseClass} ${activeClass}` : baseClass;
}

function PilgrimHeaderModals({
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

interface PilgrimHeaderProps {
  currentPage?: string;
}

export default function PilgrimHeader({ currentPage = 'dashboard' }: PilgrimHeaderProps) {
  const {
    user,
    userOrganisations,
    userRoles,
    setUserRoles,
    hasMultipleOrganisations,
    hasMultipleRoles,
  } = usePilgrimHeaderData();
  const actions = usePilgrimHeaderActions(user, setUserRoles);
  useClickOutsideHandler(() => actions.setShowUserDropdown(false));

  return (
    <header className="sticky top-0 z-50 border-b border-gray-200 bg-white">
      <PilgrimHeaderBar
        router={actions.router}
        getNavLinkClass={(page: string) => getPilgrimNavLinkClass(currentPage, page)}
        dropdownProps={{
          showUserDropdown: actions.showUserDropdown,
          onToggle: () => actions.setShowUserDropdown(!actions.showUserDropdown),
          onSignOut: actions.handleSignOut,
          onSwitchOrganisation: () => {
            actions.setShowUserDropdown(false);
            actions.setShowOrganisationModal(true);
          },
          onSwitchRole: () => {
            actions.setShowUserDropdown(false);
            actions.setShowRoleModal(true);
          },
          hasMultipleOrganisations,
          hasMultipleRoles,
          router: actions.router,
        }}
      />

      <PilgrimHeaderModals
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
