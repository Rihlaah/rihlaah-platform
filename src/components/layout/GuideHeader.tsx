'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

import { getUserData } from '@/lib/auth-utils';
import { userService } from '@/lib/database';
import { setCurrentOrganisatieId } from '@/lib/storage/organisation-storage';
import { setCurrentRole } from '@/lib/storage/role-storage';
import { supabase } from '@/lib/supabase/client';
import Logo from '@/components/layout/Logo';
import OrganisationSelectModal from '@/components/modals/OrganisationSelectModal';
import RoleSelectModal from '@/components/modals/RoleSelectModal';

import type { UserOrganisation } from '@/lib/types';
import type { User } from '@supabase/supabase-js';

function filterNonAdminRoles(roles: string[]): string[] {
  return roles.filter((role) => role !== 'admin');
}

function getRolesFromUserData(userData: { role: string | string[] }): string[] {
  return Array.isArray(userData.role) ? userData.role : [userData.role];
}

function useUserOrganisationsAndRoles() {
  const [userOrganisations, setUserOrganisations] = useState<UserOrganisation[]>([]);
  const [userRoles, setUserRoles] = useState<string[]>([]);
  const [hasMultipleOrganisations, setHasMultipleOrganisations] = useState(false);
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
        const organisations = await userService.getUserOrganisations(authUser.id);
        setHasMultipleOrganisations(organisations.length > 1);
        if (organisations.length > 1) {
          setUserOrganisations(organisations);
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
      } catch (error: unknown) {
        console.error('Error fetching user organisations/roles:', error);
      }
    };
    fetchUserContext();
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
  onSwitchOrganisation,
  onSwitchRole,
  hasMultipleOrganisations,
  hasMultipleRoles,
  router,
}: {
  onToggle: () => void;
  onSignOut: () => void;
  onSwitchOrganisation: () => void;
  onSwitchRole: () => void;
  hasMultipleOrganisations: boolean;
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
        {hasMultipleOrganisations && (
          <DropdownMenuButton onClick={onSwitchOrganisation}>
            Organisatie wisselen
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
  onSwitchOrganisation,
  onSwitchRole,
  hasMultipleOrganisations,
  hasMultipleRoles,
  router,
}: {
  isOpen: boolean;
  onToggle: () => void;
  onSignOut: () => void;
  onSwitchOrganisation: () => void;
  onSwitchRole: () => void;
  hasMultipleOrganisations: boolean;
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

const ROLE_DASHBOARD_MAP: Record<string, string> = {
  organisator: '/dashboard/organisator',
  guide: '/dashboard/guide',
  pilgrim: '/dashboard/pilgrim',
};

async function switchOrganisation({
  user,
  organisatieId,
  setUserRoles,
  setShowRoleModal,
}: {
  user: { id: string } | null;
  organisatieId: string;
  setUserRoles: (roles: string[]) => void;
  setShowRoleModal: (show: boolean) => void;
}) {
  if (!user) {
    return;
  }
  setCurrentOrganisatieId(organisatieId);
  const userData = await getUserData(user.id);
  if (userData) {
    const roles = getRolesFromUserData(userData);
    const nonAdminRoles = filterNonAdminRoles(roles);
    if (nonAdminRoles.length > 1) {
      setUserRoles(nonAdminRoles);
      setShowRoleModal(true);
      return;
    }
    const roleToUse = roles.includes('admin') ? 'admin' : nonAdminRoles[0];
    if (roleToUse) {
      setCurrentRole(roleToUse);
    }
  }
  window.location.reload();
}

async function selectOrganisation(params: {
  user: User | null;
  organisatieId: string;
  setShowOrganisationModal: (show: boolean) => void;
  setUserRoles: (roles: string[]) => void;
  setShowRoleModal: (show: boolean) => void;
}) {
  params.setShowOrganisationModal(false);
  try {
    await switchOrganisation({
      user: params.user,
      organisatieId: params.organisatieId,
      setUserRoles: params.setUserRoles,
      setShowRoleModal: params.setShowRoleModal,
    });
  } catch (err: unknown) {
    console.error('Error switching organisation:', err);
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
  } catch (err: unknown) {
    console.error('Error switching role:', err);
  }
}

function useGuideHeaderActions() {
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [showOrganisationModal, setShowOrganisationModal] = useState(false);
  const [showRoleModal, setShowRoleModal] = useState(false);
  const router = useRouter();
  const {
    user,
    userOrganisations,
    userRoles,
    setUserRoles,
    hasMultipleOrganisations,
    hasMultipleRoles,
  } = useUserOrganisationsAndRoles();

  return {
    router,
    isDropdownOpen,
    setIsDropdownOpen,
    showOrganisationModal,
    setShowOrganisationModal,
    showRoleModal,
    setShowRoleModal,
    userOrganisations,
    userRoles,
    hasMultipleOrganisations,
    hasMultipleRoles,
    handleSignOut: async () => {
      await supabase.auth.signOut();
      router.push('/login');
    },
    handleOrganisationSelect: (id: string) =>
      selectOrganisation({
        user,
        organisatieId: id,
        setShowOrganisationModal,
        setUserRoles,
        setShowRoleModal,
      }),
    handleRoleSelect: (role: string) =>
      selectRole({ user, selectedRole: role, setShowRoleModal, router }),
  };
}

function HeaderModals({
  showOrganisationModal,
  setShowOrganisationModal,
  showRoleModal,
  setShowRoleModal,
  userOrganisations,
  userRoles,
  handleOrganisationSelect,
  handleRoleSelect,
}: {
  showOrganisationModal: boolean;
  setShowOrganisationModal: (show: boolean) => void;
  showRoleModal: boolean;
  setShowRoleModal: (show: boolean) => void;
  userOrganisations: UserOrganisation[];
  userRoles: string[];
  handleOrganisationSelect: (id: string) => Promise<void>;
  handleRoleSelect: (role: string) => Promise<void>;
}) {
  return (
    <>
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
            onSwitchOrganisation={() => {
              actions.setIsDropdownOpen(false);
              actions.setShowOrganisationModal(true);
            }}
            onSwitchRole={() => {
              actions.setIsDropdownOpen(false);
              actions.setShowRoleModal(true);
            }}
            hasMultipleOrganisations={actions.hasMultipleOrganisations}
            hasMultipleRoles={actions.hasMultipleRoles}
            router={actions.router}
          />
        </div>
      </div>
      <HeaderModals
        showOrganisationModal={actions.showOrganisationModal}
        setShowOrganisationModal={actions.setShowOrganisationModal}
        showRoleModal={actions.showRoleModal}
        setShowRoleModal={actions.setShowRoleModal}
        userOrganisations={actions.userOrganisations}
        userRoles={actions.userRoles}
        handleOrganisationSelect={actions.handleOrganisationSelect}
        handleRoleSelect={actions.handleRoleSelect}
      />
    </header>
  );
}
