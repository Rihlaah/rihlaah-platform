'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

import { getUserData } from '@/lib/auth-utils';
import { userService } from '@/lib/database';
import {
  getCurrentOrganizationId,
  setCurrentOrganizationId,
} from '@/lib/storage/organization-storage';
import { setCurrentRole } from '@/lib/storage/role-storage';
import { supabase } from '@/lib/supabase/client';
import OrganizationSelectModal from '@/components/modals/OrganizationSelectModal';
import RoleSelectModal from '@/components/modals/RoleSelectModal';

import Logo from './Logo';

import type { UserOrganization } from '@/lib/types';
import type { User } from '@supabase/supabase-js';

interface PilgrimHeaderProps {
  currentPage?: string;
}

interface HeaderState {
  user: User | null;
  showUserDropdown: boolean;
  showOrganizationModal: boolean;
  showRoleModal: boolean;
  userOrganizations: UserOrganization[];
  userRoles: string[];
  hasMultipleOrganizations: boolean;
  hasMultipleRoles: boolean;
}

interface HeaderActions {
  setShowUserDropdown: (value: boolean) => void;
  setShowOrganizationModal: (value: boolean) => void;
  setShowRoleModal: (value: boolean) => void;
  handleSignOut: () => Promise<void>;
  handleSwitchOrganization: () => void;
  handleOrganizationSelect: (organizationId: string) => Promise<void>;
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
    organizer: '/dashboard/organisator',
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
  setHasMultipleOrganizations: (value: boolean) => void;
  setUserOrganizations: (orgs: UserOrganization[]) => void;
  setHasMultipleRoles: (value: boolean) => void;
  setUserRoles: (roles: string[]) => void;
}

async function loadUserOrganizations(
  userId: string,
  setters: Pick<UserDataSetters, 'setHasMultipleOrganizations' | 'setUserOrganizations'>,
): Promise<{ shouldCheckRoles: boolean }> {
  const organizations = await userService.getUserOrganizations(userId);
  setters.setHasMultipleOrganizations(organizations.length > 1);
  if (organizations.length > 1) {
    setters.setUserOrganizations(organizations);
  }

  const currentOrganizationId = getCurrentOrganizationId();
  const shouldCheckRoles = !!(currentOrganizationId || organizations.length === 1);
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
        const { shouldCheckRoles } = await loadUserOrganizations(user.id, setters);
        if (!shouldCheckRoles) {
          return;
        }
        await loadUserRoles(user.id, setters);
      } catch (error) {
        console.error('Error fetching user organizations/roles:', error);
      }
    };
    fetchUserData();
  }, [setters]);
}

interface OrganizationSelectSetters {
  setShowOrganizationModal: (value: boolean) => void;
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

async function applyOrganizationSelection(
  userId: string,
  organizationId: string,
  setters: OrganizationSelectSetters,
): Promise<void> {
  setters.setShowOrganizationModal(false);
  setCurrentOrganizationId(organizationId);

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
  const [showOrganizationModal, setShowOrganizationModal] = useState(false);
  const [showRoleModal, setShowRoleModal] = useState(false);
  const [userOrganizations, setUserOrganizations] = useState<UserOrganization[]>([]);
  const [userRoles, setUserRoles] = useState<string[]>([]);
  const [hasMultipleOrganizations, setHasMultipleOrganizations] = useState(false);
  const [hasMultipleRoles, setHasMultipleRoles] = useState(false);

  useInitialUserData({
    setUser,
    setHasMultipleOrganizations,
    setUserOrganizations,
    setHasMultipleRoles,
    setUserRoles,
  });
  useCloseDropdownOnOutsideClick(() => setShowUserDropdown(false));

  return {
    user,
    showUserDropdown,
    showOrganizationModal,
    showRoleModal,
    userOrganizations,
    userRoles,
    hasMultipleOrganizations,
    hasMultipleRoles,
    setShowUserDropdown,
    setShowOrganizationModal,
    setShowRoleModal,
    setUserRoles,
  };
}

function createPilgrimOrganizationHandler(params: {
  user: User | null;
  setShowOrganizationModal: (v: boolean) => void;
  setUserRoles: (v: string[]) => void;
  setShowRoleModal: (v: boolean) => void;
}) {
  return async (organizationId: string) => {
    if (!params.user) {
      return;
    }
    try {
      await applyOrganizationSelection(params.user.id, organizationId, {
        setShowOrganizationModal: params.setShowOrganizationModal,
        setUserRoles: params.setUserRoles,
        setShowRoleModal: params.setShowRoleModal,
      });
    } catch (error) {
      console.error('Error switching organization:', error);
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
    handleSwitchOrganization: () => {
      state.setShowUserDropdown(false);
      state.setShowOrganizationModal(true);
    },
    handleOrganizationSelect: createPilgrimOrganizationHandler({
      user: state.user,
      setShowOrganizationModal: state.setShowOrganizationModal,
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
  hasMultipleOrganizations: boolean;
  hasMultipleRoles: boolean;
  onNavigateToProfile: () => void;
  onSwitchOrganization: () => void;
  onSwitchRole: () => void;
  onSignOut: () => void;
}

function UserDropdownMenu({
  hasMultipleOrganizations,
  hasMultipleRoles,
  onNavigateToProfile,
  onSwitchOrganization,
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
      {hasMultipleOrganizations && (
        <button
          onClick={onSwitchOrganization}
          className="block w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-100"
        >
          Organization wisselen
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
  hasMultipleOrganizations: boolean;
  hasMultipleRoles: boolean;
  onToggleDropdown: () => void;
  onNavigateToProfile: () => void;
  onSwitchOrganization: () => void;
  onSwitchRole: () => void;
  onSignOut: () => void;
}

function HeaderUserDropdown({
  showUserDropdown,
  hasMultipleOrganizations,
  hasMultipleRoles,
  onToggleDropdown,
  onNavigateToProfile,
  onSwitchOrganization,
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
          hasMultipleOrganizations={hasMultipleOrganizations}
          hasMultipleRoles={hasMultipleRoles}
          onNavigateToProfile={onNavigateToProfile}
          onSwitchOrganization={onSwitchOrganization}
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
            hasMultipleOrganizations={state.hasMultipleOrganizations}
            hasMultipleRoles={state.hasMultipleRoles}
            onToggleDropdown={() => state.setShowUserDropdown(!state.showUserDropdown)}
            onNavigateToProfile={handleNavigateToProfile}
            onSwitchOrganization={state.handleSwitchOrganization}
            onSwitchRole={state.handleSwitchRole}
            onSignOut={handleSignOutWithDropdownClose}
          />
        </div>
      </div>
      <OrganizationSelectModal
        isOpen={state.showOrganizationModal}
        organizations={state.userOrganizations}
        onSelect={state.handleOrganizationSelect}
        onClose={() => state.setShowOrganizationModal(false)}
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
