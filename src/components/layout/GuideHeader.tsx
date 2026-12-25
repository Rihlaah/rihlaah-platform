'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

import { clearRecordedActivity } from '@/lib/auth/session-limits/browser-activity';
import { getUserData } from '@/lib/auth-utils';
import { userService } from '@/lib/database';
import { filterAssignableRoles } from '@/lib/helpers/role-utils';
import { setCurrentOrganizationId } from '@/lib/storage/organization-storage';
import { setCurrentRole } from '@/lib/storage/role-storage';
import { supabase } from '@/lib/supabase/client';
import Logo from '@/components/layout/Logo';
import OrganizationSelectModal from '@/components/modals/OrganizationSelectModal';
import RoleSelectModal from '@/components/modals/RoleSelectModal';

import type { UserOrganization } from '@/lib/types';
import type { User } from '@supabase/supabase-js';

function filterNonAdminRoles(roles: string[]): string[] {
  return filterAssignableRoles(roles);
}

function getRolesFromUserData(userData: { role: string | string[] }): string[] {
  return Array.isArray(userData.role) ? userData.role : [userData.role];
}

function useUserOrganizationsAndRoles() {
  const [userOrganizations, setUserOrganizations] = useState<UserOrganization[]>([]);
  const [userRoles, setUserRoles] = useState<string[]>([]);
  const [hasMultipleOrganizations, setHasMultipleOrganizations] = useState(false);
  const [hasMultipleRoles, setHasMultipleRoles] = useState(false);
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    const fetchUserContext = async () => {
      const {
        data: { user: authUser },
      } = await supabase.auth.getUser();
      setUser(authUser);

      if (!authUser) {
        return;
      }

      try {
        const organizations = await userService.getUserOrganizations(authUser.id);
        setHasMultipleOrganizations(organizations.length > 1);
        if (organizations.length > 1) {
          setUserOrganizations(organizations);
        }

        const userData = await getUserData(authUser.id);
        if (!userData) {
          return;
        }

        const roles = getRolesFromUserData(userData);
        const nonAdminRoles = filterNonAdminRoles(roles);
        setHasMultipleRoles(nonAdminRoles.length > 1);
        if (nonAdminRoles.length > 1) {
          setUserRoles(nonAdminRoles);
        }
      } catch {
        // intentionally ignored
      }
    };
    fetchUserContext();
  }, []);

  return {
    user,
    userOrganizations,
    userRoles,
    setUserRoles,
    hasMultipleOrganizations,
    hasMultipleRoles,
  };
}

function NavigationBar({ router }: { router: ReturnType<typeof useRouter> }) {
  return (
    <nav className="hidden space-x-8 md:flex">
      <button
        onClick={() => router.push('/dashboard/guide')}
        className="border-b-2 border-transparent px-3 py-2 text-sm font-medium text-gray-700 transition-colors hover:border-gray-300 hover:text-gray-900"
      >
        Dashboard
      </button>
      <button
        onClick={() => router.push('/dashboard/guide/profiel')}
        className="border-b-2 border-transparent px-3 py-2 text-sm font-medium text-gray-700 transition-colors hover:border-gray-300 hover:text-gray-900"
      >
        Mijn Profiel
      </button>
      <button
        onClick={() => router.push('/dashboard/guide/reizen')}
        className="border-b-2 border-transparent px-3 py-2 text-sm font-medium text-gray-700 transition-colors hover:border-gray-300 hover:text-gray-900"
      >
        Mijn Reizen
      </button>
    </nav>
  );
}

function DropdownMenuButton({
  onClick,
  children,
}: {
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className="block w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-100"
    >
      {children}
    </button>
  );
}

function DropdownMenu({
  onToggle,
  onSignOut,
  onSwitchOrganization,
  onSwitchRole,
  hasMultipleOrganizations,
  hasMultipleRoles,
  router,
}: {
  onToggle: () => void;
  onSignOut: () => void;
  onSwitchOrganization: () => void;
  onSwitchRole: () => void;
  hasMultipleOrganizations: boolean;
  hasMultipleRoles: boolean;
  router: ReturnType<typeof useRouter>;
}) {
  return (
    <div className="ring-opacity-5 absolute right-0 mt-2 w-48 origin-top-right rounded-md bg-white shadow-lg ring-1 ring-black focus:outline-none">
      <div className="py-1">
        <DropdownMenuButton
          onClick={() => {
            onToggle();
            router.push('/dashboard/guide/profiel');
          }}
        >
          Profiel
        </DropdownMenuButton>
        {hasMultipleOrganizations && (
          <DropdownMenuButton onClick={onSwitchOrganization}>
            Organization wisselen
          </DropdownMenuButton>
        )}
        {hasMultipleRoles && (
          <DropdownMenuButton onClick={onSwitchRole}>Rol wisselen</DropdownMenuButton>
        )}
        <DropdownMenuButton onClick={onSignOut}>Uitloggen</DropdownMenuButton>
      </div>
    </div>
  );
}

function UserDropdown({
  isOpen,
  onToggle,
  onSignOut,
  onSwitchOrganization,
  onSwitchRole,
  hasMultipleOrganizations,
  hasMultipleRoles,
  router,
}: {
  isOpen: boolean;
  onToggle: () => void;
  onSignOut: () => void;
  onSwitchOrganization: () => void;
  onSwitchRole: () => void;
  hasMultipleOrganizations: boolean;
  hasMultipleRoles: boolean;
  router: ReturnType<typeof useRouter>;
}) {
  return (
    <div className="relative">
      <button
        onClick={onToggle}
        className="flex items-center rounded-full text-sm focus:ring-2 focus:ring-yellow-400 focus:ring-offset-2 focus:outline-none"
      >
        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-yellow-400">
          <span className="text-sm font-medium text-gray-900">G</span>
        </div>
      </button>

      {isOpen && (
        <DropdownMenu
          onToggle={onToggle}
          onSignOut={onSignOut}
          onSwitchOrganization={onSwitchOrganization}
          onSwitchRole={onSwitchRole}
          hasMultipleOrganizations={hasMultipleOrganizations}
          hasMultipleRoles={hasMultipleRoles}
          router={router}
        />
      )}
    </div>
  );
}

const ROLE_DASHBOARD_MAP: Record<string, string> = {
  organizer: '/dashboard/organisator',
  guide: '/dashboard/guide',
  pilgrim: '/dashboard/pilgrim',
};

async function switchOrganization({
  user,
  organizationId,
  setUserRoles,
  setShowRoleModal,
}: {
  user: { id: string } | null;
  organizationId: string;
  setUserRoles: (roles: string[]) => void;
  setShowRoleModal: (show: boolean) => void;
}) {
  if (!user) {
    return;
  }
  setCurrentOrganizationId(organizationId);
  const userData = await getUserData(user.id);
  if (userData) {
    const roles = getRolesFromUserData(userData);
    const nonAdminRoles = filterNonAdminRoles(roles);
    if (nonAdminRoles.length > 1) {
      setUserRoles(nonAdminRoles);
      setShowRoleModal(true);
      return;
    }
    const roleToUse = nonAdminRoles[0];
    if (roleToUse) {
      setCurrentRole(roleToUse);
    }
  }
  window.location.reload();
}

async function selectOrganization(params: {
  user: User | null;
  organizationId: string;
  setShowOrganizationModal: (show: boolean) => void;
  setUserRoles: (roles: string[]) => void;
  setShowRoleModal: (show: boolean) => void;
}) {
  params.setShowOrganizationModal(false);
  try {
    await switchOrganization({
      user: params.user,
      organizationId: params.organizationId,
      setUserRoles: params.setUserRoles,
      setShowRoleModal: params.setShowRoleModal,
    });
  } catch {
    // intentionally ignored
  }
}

async function selectRole(params: {
  user: User | null;
  selectedRole: string;
  setShowRoleModal: (show: boolean) => void;
  router: ReturnType<typeof useRouter>;
}) {
  if (!params.user) {
    return;
  }
  params.setShowRoleModal(false);
  try {
    setCurrentRole(params.selectedRole);
    const dashboardPath = ROLE_DASHBOARD_MAP[params.selectedRole];
    if (dashboardPath) {
      params.router.push(dashboardPath);
    } else {
      window.location.reload();
    }
  } catch {
    // intentionally ignored
  }
}

function useGuideHeaderActions() {
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [showOrganizationModal, setShowOrganizationModal] = useState(false);
  const [showRoleModal, setShowRoleModal] = useState(false);
  const router = useRouter();
  const {
    user,
    userOrganizations,
    userRoles,
    setUserRoles,
    hasMultipleOrganizations,
    hasMultipleRoles,
  } = useUserOrganizationsAndRoles();

  return {
    router,
    isDropdownOpen,
    setIsDropdownOpen,
    showOrganizationModal,
    setShowOrganizationModal,
    showRoleModal,
    setShowRoleModal,
    userOrganizations,
    userRoles,
    hasMultipleOrganizations,
    hasMultipleRoles,
    handleSignOut: async () => {
      await supabase.auth.signOut();
      clearRecordedActivity();
      router.replace('/login');
    },
    handleOrganizationSelect: (id: string) =>
      selectOrganization({
        user,
        organizationId: id,
        setShowOrganizationModal,
        setUserRoles,
        setShowRoleModal,
      }),
    handleRoleSelect: (role: string) =>
      selectRole({ user, selectedRole: role, setShowRoleModal, router }),
  };
}

function HeaderModals({
  showOrganizationModal,
  setShowOrganizationModal,
  showRoleModal,
  setShowRoleModal,
  userOrganizations,
  userRoles,
  handleOrganizationSelect,
  handleRoleSelect,
}: {
  showOrganizationModal: boolean;
  setShowOrganizationModal: (show: boolean) => void;
  showRoleModal: boolean;
  setShowRoleModal: (show: boolean) => void;
  userOrganizations: UserOrganization[];
  userRoles: string[];
  handleOrganizationSelect: (id: string) => Promise<void>;
  handleRoleSelect: (role: string) => Promise<void>;
}) {
  return (
    <>
      <OrganizationSelectModal
        isOpen={showOrganizationModal}
        organizations={userOrganizations}
        onSelect={handleOrganizationSelect}
        onClose={() => setShowOrganizationModal(false)}
      />
      <RoleSelectModal
        isOpen={showRoleModal}
        roles={userRoles}
        onSelect={handleRoleSelect}
        onClose={() => setShowRoleModal(false)}
      />
    </>
  );
}

export default function GuideHeader() {
  const actions = useGuideHeaderActions();

  return (
    <header className="sticky top-0 z-50 border-b border-gray-200 bg-white shadow-sm">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between">
          <div className="flex items-center">
            <button
              type="button"
              onClick={() => actions.router.push('/dashboard/guide')}
              className="flex items-center"
            >
              <Logo size="md" />
            </button>
          </div>
          <NavigationBar router={actions.router} />
          <UserDropdown
            isOpen={actions.isDropdownOpen}
            onToggle={() => actions.setIsDropdownOpen(!actions.isDropdownOpen)}
            onSignOut={actions.handleSignOut}
            onSwitchOrganization={() => {
              actions.setIsDropdownOpen(false);
              actions.setShowOrganizationModal(true);
            }}
            onSwitchRole={() => {
              actions.setIsDropdownOpen(false);
              actions.setShowRoleModal(true);
            }}
            hasMultipleOrganizations={actions.hasMultipleOrganizations}
            hasMultipleRoles={actions.hasMultipleRoles}
            router={actions.router}
          />
        </div>
      </div>
      <HeaderModals
        showOrganizationModal={actions.showOrganizationModal}
        setShowOrganizationModal={actions.setShowOrganizationModal}
        showRoleModal={actions.showRoleModal}
        setShowRoleModal={actions.setShowRoleModal}
        userOrganizations={actions.userOrganizations}
        userRoles={actions.userRoles}
        handleOrganizationSelect={actions.handleOrganizationSelect}
        handleRoleSelect={actions.handleRoleSelect}
      />
    </header>
  );
}
