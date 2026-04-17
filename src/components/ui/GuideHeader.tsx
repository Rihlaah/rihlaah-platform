'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

import { getUserData } from '@/lib/auth-utils';
import { userService } from '@/lib/database';
import { setCurrentOrganisatieId } from '@/lib/storage/organisation-storage';
import { setCurrentRole } from '@/lib/storage/role-storage';
import { supabase } from '@/lib/supabase/client';
import Logo from '@/components/ui/Logo';
import OrganisationSelectModal from '@/components/ui/OrganisationSelectModal';
import RoleSelectModal from '@/components/ui/RoleSelectModal';

import type { UserOrganisation } from '@/lib/types';
import type { User } from '@supabase/supabase-js';

function filterNonAdminRoles(roles: string[]): string[] {
  return roles.filter((role) => role !== 'admin');
}

function getRolesFromUserData(userData: { role: string | string[] }): string[] {
  return Array.isArray(userData.role) ? userData.role : [userData.role];
}

const ROLE_DASHBOARD_MAP: Record<string, string> = {
  organisator: '/dashboard/organisator',
  guide: '/dashboard/guide',
  pilgrim: '/dashboard/pilgrim',
};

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

function useHeaderActions(user: User | null, setUserRoles: (roles: string[]) => void) {
  const [showOrganisationModal, setShowOrganisationModal] = useState(false);
  const [showRoleModal, setShowRoleModal] = useState(false);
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
    } catch (error: unknown) {
      console.error('Error switching organisation:', error);
    }
  };

  const handleRoleSelect = async (role: string) => {
    if (!user) {
      return;
    }
    try {
      processRoleSelect(role, router, setShowRoleModal);
    } catch (error: unknown) {
      console.error('Error switching role:', error);
    }
  };

  const closeOrganisationModal = () => setShowOrganisationModal(false);
  const closeRoleModal = () => setShowRoleModal(false);

  return {
    router,
    showOrganisationModal,
    setShowOrganisationModal,
    showRoleModal,
    setShowRoleModal,
    handleSignOut,
    handleOrganisationSelect,
    handleRoleSelect,
    closeOrganisationModal,
    closeRoleModal,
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

interface UserDropdownMenuProps {
  onToggle: () => void;
  onSignOut: () => void;
  onSwitchOrganisation: () => void;
  onSwitchRole: () => void;
  hasMultipleOrganisations: boolean;
  hasMultipleRoles: boolean;
  router: ReturnType<typeof useRouter>;
}

function UserDropdownMenu({
  onToggle,
  onSignOut,
  onSwitchOrganisation,
  onSwitchRole,
  hasMultipleOrganisations,
  hasMultipleRoles,
  router,
}: UserDropdownMenuProps) {
  return (
    <div className="ring-opacity-5 absolute right-0 mt-2 w-48 origin-top-right rounded-md bg-white shadow-lg ring-1 ring-black focus:outline-none">
      <div className="py-1">
        <button
          onClick={() => {
            onToggle();
            router.push('/dashboard/guide/profiel');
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
          onClick={onSignOut}
          className="block w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-100"
        >
          Uitloggen
        </button>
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
}: UserDropdownMenuProps & { isOpen: boolean }) {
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
        <UserDropdownMenu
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

function HeaderModals({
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

function GuideHeaderBar({
  router,
  isDropdownOpen,
  onDropdownToggle,
  onSignOut,
  onSwitchOrganisation,
  onSwitchRole,
  hasMultipleOrganisations,
  hasMultipleRoles,
}: {
  router: ReturnType<typeof useRouter>;
  isDropdownOpen: boolean;
  onDropdownToggle: () => void;
  onSignOut: () => void;
  onSwitchOrganisation: () => void;
  onSwitchRole: () => void;
  hasMultipleOrganisations: boolean;
  hasMultipleRoles: boolean;
}) {
  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
      <div className="flex h-16 items-center justify-between">
        <div className="flex items-center">
          <button onClick={() => router.push('/dashboard/guide')} className="flex items-center">
            <Logo size="md" />
          </button>
        </div>

        <NavigationBar router={router} />

        <UserDropdown
          isOpen={isDropdownOpen}
          onToggle={onDropdownToggle}
          onSignOut={onSignOut}
          onSwitchOrganisation={onSwitchOrganisation}
          onSwitchRole={onSwitchRole}
          hasMultipleOrganisations={hasMultipleOrganisations}
          hasMultipleRoles={hasMultipleRoles}
          router={router}
        />
      </div>
    </div>
  );
}

export default function GuideHeader() {
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const headerData = useUserOrganisationsAndRoles();
  const actions = useHeaderActions(headerData.user, headerData.setUserRoles);

  const openOrganisationModal = () => {
    setIsDropdownOpen(false);
    actions.setShowOrganisationModal(true);
  };
  const openRoleModal = () => {
    setIsDropdownOpen(false);
    actions.setShowRoleModal(true);
  };

  return (
    <header className="sticky top-0 z-50 border-b border-gray-200 bg-white shadow-sm">
      <GuideHeaderBar
        router={actions.router}
        isDropdownOpen={isDropdownOpen}
        onDropdownToggle={() => setIsDropdownOpen(!isDropdownOpen)}
        onSignOut={actions.handleSignOut}
        onSwitchOrganisation={openOrganisationModal}
        onSwitchRole={openRoleModal}
        hasMultipleOrganisations={headerData.hasMultipleOrganisations}
        hasMultipleRoles={headerData.hasMultipleRoles}
      />
      <HeaderModals
        showOrganisationModal={actions.showOrganisationModal}
        showRoleModal={actions.showRoleModal}
        userOrganisations={headerData.userOrganisations}
        userRoles={headerData.userRoles}
        onOrganisationSelect={actions.handleOrganisationSelect}
        onRoleSelect={actions.handleRoleSelect}
        onCloseOrganisationModal={actions.closeOrganisationModal}
        onCloseRoleModal={actions.closeRoleModal}
      />
    </header>
  );
}
