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
import OrganisationSelectModal from '@/components/modals/OrganisationSelectModal';
import RoleSelectModal from '@/components/modals/RoleSelectModal';

import Logo from './Logo';

import type { UserOrganisation } from '@/lib/types';
import type { User } from '@supabase/supabase-js';

interface PilgrimHeaderProps {
  currentPage?: string;
}

interface HeaderState {
  user: User | null;
  showUserDropdown: boolean;
  showOrganisationModal: boolean;
  showRoleModal: boolean;
  userOrganisations: UserOrganisation[];
  userRoles: string[];
  hasMultipleOrganisations: boolean;
  hasMultipleRoles: boolean;
}

interface HeaderActions {
  setShowUserDropdown: (value: boolean) => void;
  setShowOrganisationModal: (value: boolean) => void;
  setShowRoleModal: (value: boolean) => void;
  handleSignOut: () => Promise<void>;
  handleSwitchOrganisation: () => void;
  handleOrganisationSelect: (organisatieId: string) => Promise<void>;
  handleSwitchRole: () => void;
  handleRoleSelect: (role: string) => Promise<void>;
}

function extractNonAdminRoles(userData: { role: string | string[] }): string[] {
  const roles = Array.isArray(userData.role) ? userData.role : [userData.role];
  return roles.filter((role) => role !== 'admin');
}

async function resolveAndApplySingleRole(userId: string): Promise<boolean> {
  const userData = await getUserData(userId);
  if (!userData) {
    return false;
  }

  const roles = Array.isArray(userData.role) ? userData.role : [userData.role];
  const nonAdminRoles = extractNonAdminRoles(userData);

  if (nonAdminRoles.length > 1) {
    return false;
  }

  const roleToUse = roles.includes('admin') ? 'admin' : nonAdminRoles[0];
  if (roleToUse) {
    setCurrentRole(roleToUse);
  }
  return true;
}

function redirectToDashboardForRole(role: string, router: ReturnType<typeof useRouter>): void {
  const dashboardRoutes: Record<string, string> = {
    organisator: '/dashboard/organisator',
    guide: '/dashboard/guide',
    pilgrim: '/dashboard/pilgrim',
  };

  const route = dashboardRoutes[role];
  if (route) {
    router.push(route);
  } else {
    window.location.reload();
  }
}

function useCloseDropdownOnOutsideClick(closeDropdown: () => void): void {
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (!target.closest('.relative')) {
        closeDropdown();
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [closeDropdown]);
}

interface UserDataSetters {
  setUser: (user: User | null) => void;
  setHasMultipleOrganisations: (value: boolean) => void;
  setUserOrganisations: (orgs: UserOrganisation[]) => void;
  setHasMultipleRoles: (value: boolean) => void;
  setUserRoles: (roles: string[]) => void;
}

async function loadUserOrganisations(
  userId: string,
  setters: Pick<UserDataSetters, 'setHasMultipleOrganisations' | 'setUserOrganisations'>,
): Promise<{ shouldCheckRoles: boolean }> {
  const organisations = await userService.getUserOrganisations(userId);
  setters.setHasMultipleOrganisations(organisations.length > 1);
  if (organisations.length > 1) {
    setters.setUserOrganisations(organisations);
  }

  const currentOrganisatieId = getCurrentOrganisatieId();
  const shouldCheckRoles = !!(currentOrganisatieId || organisations.length === 1);
  return { shouldCheckRoles };
}

async function loadUserRoles(
  userId: string,
  setters: Pick<UserDataSetters, 'setHasMultipleRoles' | 'setUserRoles'>,
): Promise<void> {
  const userData = await getUserData(userId);
  if (!userData) {
    return;
  }

  const nonAdminRoles = extractNonAdminRoles(userData);
  setters.setHasMultipleRoles(nonAdminRoles.length > 1);
  if (nonAdminRoles.length > 1) {
    setters.setUserRoles(nonAdminRoles);
  }
}

function useInitialUserData(setters: UserDataSetters): void {
  useEffect(() => {
    const fetchUserData = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      setters.setUser(user);

      if (!user) {
        return;
      }

      try {
        const { shouldCheckRoles } = await loadUserOrganisations(user.id, setters);
        if (!shouldCheckRoles) {
          return;
        }
        await loadUserRoles(user.id, setters);
      } catch (error) {
        console.error('Error fetching user organisations/roles:', error);
      }
    };
    fetchUserData();
  }, [setters]);
}

interface OrganisationSelectSetters {
  setShowOrganisationModal: (value: boolean) => void;
  setUserRoles: (roles: string[]) => void;
  setShowRoleModal: (value: boolean) => void;
}

interface RoleSelectionContext {
  role: string;
  setShowRoleModal: (value: boolean) => void;
  router: ReturnType<typeof useRouter>;
}

async function signOutAndRedirectToLogin(router: ReturnType<typeof useRouter>): Promise<void> {
  await supabase.auth.signOut();
  router.push('/login');
}

async function applyRoleSelection(context: RoleSelectionContext): Promise<void> {
  context.setShowRoleModal(false);
  setCurrentRole(context.role);
  redirectToDashboardForRole(context.role, context.router);
}

async function applyOrganisationSelection(
  userId: string,
  organisatieId: string,
  setters: OrganisationSelectSetters,
): Promise<void> {
  setters.setShowOrganisationModal(false);
  setCurrentOrganisatieId(organisatieId);

  const userData = await getUserData(userId);
  if (!userData) {
    window.location.reload();
    return;
  }

  const nonAdminRoles = extractNonAdminRoles(userData);
  if (nonAdminRoles.length > 1) {
    setters.setUserRoles(nonAdminRoles);
    setters.setShowRoleModal(true);
    return;
  }

  const applied = await resolveAndApplySingleRole(userId);
  if (applied) {
    window.location.reload();
  }
}

function usePilgrimHeaderStateValues() {
  const [user, setUser] = useState<User | null>(null);
  const [showUserDropdown, setShowUserDropdown] = useState(false);
  const [showOrganisationModal, setShowOrganisationModal] = useState(false);
  const [showRoleModal, setShowRoleModal] = useState(false);
  const [userOrganisations, setUserOrganisations] = useState<UserOrganisation[]>([]);
  const [userRoles, setUserRoles] = useState<string[]>([]);
  const [hasMultipleOrganisations, setHasMultipleOrganisations] = useState(false);
  const [hasMultipleRoles, setHasMultipleRoles] = useState(false);

  useInitialUserData({
    setUser,
    setHasMultipleOrganisations,
    setUserOrganisations,
    setHasMultipleRoles,
    setUserRoles,
  });
  useCloseDropdownOnOutsideClick(() => setShowUserDropdown(false));

  return {
    user,
    showUserDropdown,
    showOrganisationModal,
    showRoleModal,
    userOrganisations,
    userRoles,
    hasMultipleOrganisations,
    hasMultipleRoles,
    setShowUserDropdown,
    setShowOrganisationModal,
    setShowRoleModal,
    setUserRoles,
  };
}

function createPilgrimOrganisationHandler(params: {
  user: User | null;
  setShowOrganisationModal: (v: boolean) => void;
  setUserRoles: (v: string[]) => void;
  setShowRoleModal: (v: boolean) => void;
}) {
  return async (organisatieId: string) => {
    if (!params.user) {
      return;
    }
    try {
      await applyOrganisationSelection(params.user.id, organisatieId, {
        setShowOrganisationModal: params.setShowOrganisationModal,
        setUserRoles: params.setUserRoles,
        setShowRoleModal: params.setShowRoleModal,
      });
    } catch (error) {
      console.error('Error switching organisation:', error);
    }
  };
}

function createPilgrimRoleHandler(
  user: User | null,
  setShowRoleModal: (v: boolean) => void,
  router: ReturnType<typeof useRouter>,
) {
  return async (role: string) => {
    if (!user) {
      return;
    }
    try {
      await applyRoleSelection({ role, setShowRoleModal, router });
    } catch (error) {
      console.error('Error switching role:', error);
    }
  };
}

function usePilgrimHeaderState(router: ReturnType<typeof useRouter>): HeaderState & HeaderActions {
  const state = usePilgrimHeaderStateValues();

  return {
    ...state,
    handleSignOut: () => signOutAndRedirectToLogin(router),
    handleSwitchOrganisation: () => {
      state.setShowUserDropdown(false);
      state.setShowOrganisationModal(true);
    },
    handleOrganisationSelect: createPilgrimOrganisationHandler({
      user: state.user,
      setShowOrganisationModal: state.setShowOrganisationModal,
      setUserRoles: state.setUserRoles,
      setShowRoleModal: state.setShowRoleModal,
    }),
    handleSwitchRole: () => {
      state.setShowUserDropdown(false);
      state.setShowRoleModal(true);
    },
    handleRoleSelect: createPilgrimRoleHandler(state.user, state.setShowRoleModal, router),
  };
}

function buildNavLinkClass(isActive: boolean): string {
  const baseClass = 'text-gray-700 hover:text-yellow-400 transition-colors';
  const activeClass = 'border-b-2 border-yellow-400';
  return isActive ? `${baseClass} ${activeClass}` : baseClass;
}

interface HeaderLogoButtonProps {
  onLogoClick: () => void;
}

function HeaderLogoButton({ onLogoClick }: HeaderLogoButtonProps) {
  return (
    <div className="flex items-center">
      <button onClick={onLogoClick} className="transition-opacity hover:opacity-80">
        <Logo size="md" showTagline={false} />
      </button>
    </div>
  );
}

interface HeaderNavigationLinksProps {
  currentPage: string;
}

function HeaderNavigationLinks({ currentPage }: HeaderNavigationLinksProps) {
  return (
    <nav className="hidden space-x-8 md:flex">
      <a href="/dashboard/pilgrim" className={buildNavLinkClass(currentPage === 'dashboard')}>
        Dashboard
      </a>
      <a href="/dashboard/pilgrim/reizen" className={buildNavLinkClass(currentPage === 'reizen')}>
        Mijn reizen
      </a>
      <a
        href="/dashboard/pilgrim/boekingen"
        className={buildNavLinkClass(currentPage === 'boekingen')}
      >
        Boekingen
      </a>
      <a href="/dashboard/pilgrim/profiel" className={buildNavLinkClass(currentPage === 'profiel')}>
        Profiel
      </a>
    </nav>
  );
}

interface UserDropdownMenuProps {
  hasMultipleOrganisations: boolean;
  hasMultipleRoles: boolean;
  onNavigateToProfile: () => void;
  onSwitchOrganisation: () => void;
  onSwitchRole: () => void;
  onSignOut: () => void;
}

function UserDropdownMenu({
  hasMultipleOrganisations,
  hasMultipleRoles,
  onNavigateToProfile,
  onSwitchOrganisation,
  onSwitchRole,
  onSignOut,
}: UserDropdownMenuProps) {
  return (
    <div className="absolute right-0 z-50 mt-2 w-48 rounded-md border border-gray-200 bg-white py-1 shadow-lg">
      <button
        onClick={onNavigateToProfile}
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
        onClick={onSignOut}
        className="block w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-100"
      >
        Uitloggen
      </button>
    </div>
  );
}

interface HeaderUserDropdownProps {
  showUserDropdown: boolean;
  hasMultipleOrganisations: boolean;
  hasMultipleRoles: boolean;
  onToggleDropdown: () => void;
  onNavigateToProfile: () => void;
  onSwitchOrganisation: () => void;
  onSwitchRole: () => void;
  onSignOut: () => void;
}

function HeaderUserDropdown({
  showUserDropdown,
  hasMultipleOrganisations,
  hasMultipleRoles,
  onToggleDropdown,
  onNavigateToProfile,
  onSwitchOrganisation,
  onSwitchRole,
  onSignOut,
}: HeaderUserDropdownProps) {
  return (
    <div className="relative">
      <button
        onClick={onToggleDropdown}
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
        <UserDropdownMenu
          hasMultipleOrganisations={hasMultipleOrganisations}
          hasMultipleRoles={hasMultipleRoles}
          onNavigateToProfile={onNavigateToProfile}
          onSwitchOrganisation={onSwitchOrganisation}
          onSwitchRole={onSwitchRole}
          onSignOut={onSignOut}
        />
      )}
    </div>
  );
}

export default function PilgrimHeader({ currentPage = 'dashboard' }: PilgrimHeaderProps) {
  const router = useRouter();
  const state = usePilgrimHeaderState(router);

  const handleNavigateToProfile = () => {
    state.setShowUserDropdown(false);
    router.push('/dashboard/pilgrim/profiel');
  };

  const handleSignOutWithDropdownClose = () => {
    state.setShowUserDropdown(false);
    state.handleSignOut();
  };

  return (
    <header className="sticky top-0 z-50 border-b border-gray-200 bg-white">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between py-4">
          <HeaderLogoButton onLogoClick={() => router.push('/dashboard/pilgrim')} />
          <HeaderNavigationLinks currentPage={currentPage} />
          <HeaderUserDropdown
            showUserDropdown={state.showUserDropdown}
            hasMultipleOrganisations={state.hasMultipleOrganisations}
            hasMultipleRoles={state.hasMultipleRoles}
            onToggleDropdown={() => state.setShowUserDropdown(!state.showUserDropdown)}
            onNavigateToProfile={handleNavigateToProfile}
            onSwitchOrganisation={state.handleSwitchOrganisation}
            onSwitchRole={state.handleSwitchRole}
            onSignOut={handleSignOutWithDropdownClose}
          />
        </div>
      </div>
      <OrganisationSelectModal
        isOpen={state.showOrganisationModal}
        organisations={state.userOrganisations}
        onSelect={state.handleOrganisationSelect}
        onClose={() => state.setShowOrganisationModal(false)}
      />
      <RoleSelectModal
        isOpen={state.showRoleModal}
        roles={state.userRoles}
        onSelect={state.handleRoleSelect}
        onClose={() => state.setShowRoleModal(false)}
      />
    </header>
  );
}
