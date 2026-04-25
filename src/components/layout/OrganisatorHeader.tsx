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
import OrganisationSelectModal from '@/components/modals/OrganisationSelectModal';
import RoleSelectModal from '@/components/modals/RoleSelectModal';

import Logo from './Logo';

import type { UserOrganisation } from '@/lib/types';
import type { User } from '@supabase/supabase-js';

// ---------------------------------------------------------------------------
// Pure helpers
// ---------------------------------------------------------------------------

function extractNonAdminRoles(userData: { role: string | string[] }): string[] {
  const roles = Array.isArray(userData.role) ? userData.role : [userData.role];
  return roles.filter((role) => role !== 'admin');
}

function isBeheerPageActive(currentPage: string): boolean {
  return currentPage === 'beheer' || currentPage === 'begeleiders' || currentPage === 'pelgrims';
}

function isBoekingenPageActive(currentPage: string): boolean {
  return (
    currentPage === 'boekingen' ||
    currentPage === 'boekingen-overzicht' ||
    currentPage === 'boekingen-statistieken' ||
    currentPage === 'boekingen-instellingen' ||
    currentPage === 'boekingen-kortingscodes'
  );
}

function buildNavLinkClass(isActive: boolean): string {
  const base =
    'text-base font-medium text-gray-700 hover:text-gray-900 transition-colors px-3 py-2 rounded-md';
  return isActive ? `${base} text-yellow-600 bg-yellow-50` : base;
}

function resolveNavLinkClass(page: string, currentPage: string): string {
  const isActive =
    currentPage === page ||
    (page === 'beheer' && isBeheerPageActive(currentPage)) ||
    (page === 'boekingen' && isBoekingenPageActive(currentPage));
  return buildNavLinkClass(isActive);
}

function resolveRoleAfterOrganisationSwitch(userData: { role: string | string[] }): {
  nonAdminRoles: string[];
  roleToSet: string | null;
} {
  const roles = Array.isArray(userData.role) ? userData.role : [userData.role];
  const nonAdminRoles = roles.filter((role) => role !== 'admin');

  if (nonAdminRoles.length > 1) {
    return { nonAdminRoles, roleToSet: null };
  }

  const roleToSet = roles.includes('admin') ? 'admin' : (nonAdminRoles[0] ?? null);
  return { nonAdminRoles, roleToSet };
}

// ---------------------------------------------------------------------------
// Data-fetching helpers (outside hook to stay within line limits)
// ---------------------------------------------------------------------------

async function fetchUserOrganisations(
  userId: string,
  setHasMultipleOrganisations: (v: boolean) => void,
  setUserOrganisations: (v: UserOrganisation[]) => void,
): Promise<UserOrganisation[]> {
  const organisations = await userService.getUserOrganisations(userId);
  setHasMultipleOrganisations(organisations.length > 1);
  if (organisations.length > 1) {
    setUserOrganisations(organisations);
  }
  return organisations;
}

interface FetchRolesParams {
  userId: string;
  organisations: UserOrganisation[];
  setHasMultipleRoles: (v: boolean) => void;
  setUserRoles: (v: string[]) => void;
}

async function fetchUserRolesIfApplicable({
  userId,
  organisations,
  setHasMultipleRoles,
  setUserRoles,
}: FetchRolesParams): Promise<void> {
  const currentOrganisatieId = getCurrentOrganisatieId();
  const shouldCheckRoles = currentOrganisatieId || organisations.length === 1;
  if (!shouldCheckRoles) {
    return;
  }

  const userData = await getUserData(userId);
  if (!userData) {
    return;
  }

  const nonAdminRoles = extractNonAdminRoles(userData);
  setHasMultipleRoles(nonAdminRoles.length > 1);
  if (nonAdminRoles.length > 1) {
    setUserRoles(nonAdminRoles);
  }
}

interface OrganisationSelectParams {
  organisatieId: string;
  user: User;
  setShowOrganisationModal: (v: boolean) => void;
  setShowRoleModal: (v: boolean) => void;
  setUserRoles: (v: string[]) => void;
}

async function performOrganisationSelect({
  organisatieId,
  user,
  setShowOrganisationModal,
  setShowRoleModal,
  setUserRoles,
}: OrganisationSelectParams): Promise<void> {
  setShowOrganisationModal(false);

  try {
    setCurrentOrganisatieId(organisatieId);
    const userData = await getUserData(user.id);
    if (!userData) {
      window.location.reload();
      return;
    }

    const { nonAdminRoles, roleToSet } = resolveRoleAfterOrganisationSwitch(userData);
    if (nonAdminRoles.length > 1) {
      setUserRoles(nonAdminRoles);
      setShowRoleModal(true);
      return;
    }

    if (roleToSet) {
      setCurrentRole(roleToSet);
    }
    window.location.reload();
  } catch (error) {
    console.error('Error switching organisation:', error);
  }
}

interface RoleSelectParams {
  role: string;
  setShowRoleModal: (v: boolean) => void;
  pushRoute: (path: string) => void;
}

async function performRoleSelect({
  role,
  setShowRoleModal,
  pushRoute,
}: RoleSelectParams): Promise<void> {
  setShowRoleModal(false);

  try {
    setCurrentRole(role);
    if (role === 'organisator') {
      pushRoute('/dashboard/organisator');
    } else if (role === 'guide') {
      pushRoute('/dashboard/guide');
    } else if (role === 'pilgrim') {
      pushRoute('/dashboard/pilgrim');
    } else {
      window.location.reload();
    }
  } catch (error) {
    console.error('Error switching role:', error);
  }
}

// ---------------------------------------------------------------------------
// Custom hook
// ---------------------------------------------------------------------------

interface OrganisatorHeaderState {
  user: User | null;
  activeDropdown: string | null;
  showOrganisationModal: boolean;
  showRoleModal: boolean;
  userOrganisations: UserOrganisation[];
  userRoles: string[];
  hasMultipleOrganisations: boolean;
  hasMultipleRoles: boolean;
}

interface OrganisatorHeaderActions {
  toggleDropdown: (name: string) => void;
  handleSignOutAndCloseDropdown: () => void;
  handleNavigateToProfile: () => void;
  handleNavigateToDashboard: () => void;
  handleSwitchOrganisation: () => void;
  handleOrganisationSelect: (organisatieId: string) => Promise<void>;
  handleSwitchRole: () => void;
  handleRoleSelect: (role: string) => Promise<void>;
  setShowOrganisationModal: (value: boolean) => void;
  setShowRoleModal: (value: boolean) => void;
}

type OrganisatorHeaderHook = OrganisatorHeaderState & OrganisatorHeaderActions;

interface UserDataSetters {
  setUser: (v: User | null) => void;
  setHasMultipleOrganisations: (v: boolean) => void;
  setUserOrganisations: (v: UserOrganisation[]) => void;
  setHasMultipleRoles: (v: boolean) => void;
  setUserRoles: (v: string[]) => void;
}

function useLoadAuthenticatedUser(setters: UserDataSetters): void {
  const {
    setUser,
    setHasMultipleOrganisations,
    setUserOrganisations,
    setHasMultipleRoles,
    setUserRoles,
  } = setters;
  useEffect(() => {
    const loadAuthenticatedUser = async () => {
      const {
        data: { user: authUser },
      } = await supabase.auth.getUser();
      setUser(authUser);
      if (!authUser) {
        return;
      }
      try {
        const organisations = await fetchUserOrganisations(
          authUser.id,
          setHasMultipleOrganisations,
          setUserOrganisations,
        );
        await fetchUserRolesIfApplicable({
          userId: authUser.id,
          organisations,
          setHasMultipleRoles,
          setUserRoles,
        });
      } catch (error) {
        console.error('Error fetching user organisations/roles:', error);
      }
    };
    loadAuthenticatedUser();
  }, [
    setUser,
    setHasMultipleOrganisations,
    setUserOrganisations,
    setHasMultipleRoles,
    setUserRoles,
  ]);
}

function useCloseDropdownOnOutsideClick(setActiveDropdown: (v: string | null) => void): void {
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (!target.closest('.relative')) {
        setActiveDropdown(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [setActiveDropdown]);
}

interface ModalSetters {
  user: User | null;
  toggleDropdown: (name: string) => void;
  setActiveDropdown: (v: string | null) => void;
  setShowOrganisationModal: (v: boolean) => void;
  setShowRoleModal: (v: boolean) => void;
  setUserRoles: (v: string[]) => void;
  pushRoute: (path: string) => void;
}

interface OrganisatorHandlers {
  handleSignOutAndCloseDropdown: () => void;
  handleNavigateToProfile: () => void;
  handleNavigateToDashboard: () => void;
  handleSwitchOrganisation: () => void;
  handleOrganisationSelect: (organisatieId: string) => Promise<void>;
  handleSwitchRole: () => void;
  handleRoleSelect: (role: string) => Promise<void>;
}

function createSignOutHandler(
  toggleDropdown: ModalSetters['toggleDropdown'],
  pushRoute: ModalSetters['pushRoute'],
) {
  return () => {
    toggleDropdown('user');
    supabase.auth.signOut().then(() => pushRoute('/login'));
  };
}

function createNavigationHandlers(
  toggleDropdown: ModalSetters['toggleDropdown'],
  pushRoute: ModalSetters['pushRoute'],
) {
  return {
    handleNavigateToProfile: () => {
      toggleDropdown('user');
      pushRoute('/dashboard/organisator/profiel');
    },
    handleNavigateToDashboard: () => {
      pushRoute('/dashboard/organisator');
    },
  };
}

function createModalSwitchHandlers(
  setActiveDropdown: ModalSetters['setActiveDropdown'],
  setShowOrganisationModal: ModalSetters['setShowOrganisationModal'],
  setShowRoleModal: ModalSetters['setShowRoleModal'],
) {
  return {
    handleSwitchOrganisation: () => {
      setActiveDropdown(null);
      setShowOrganisationModal(true);
    },
    handleSwitchRole: () => {
      setActiveDropdown(null);
      setShowRoleModal(true);
    },
  };
}

function useOrganisatorHandlers(setters: ModalSetters): OrganisatorHandlers {
  const {
    user,
    toggleDropdown,
    setActiveDropdown,
    setShowOrganisationModal,
    setShowRoleModal,
    setUserRoles,
    pushRoute,
  } = setters;

  const handleOrganisationSelect = async (organisatieId: string) => {
    if (!user) {
      return;
    }
    await performOrganisationSelect({
      organisatieId,
      user,
      setShowOrganisationModal,
      setShowRoleModal,
      setUserRoles,
    });
  };

  const handleRoleSelect = async (role: string) => {
    if (!user) {
      return;
    }
    await performRoleSelect({ role, setShowRoleModal, pushRoute });
  };

  return {
    handleSignOutAndCloseDropdown: createSignOutHandler(toggleDropdown, pushRoute),
    ...createNavigationHandlers(toggleDropdown, pushRoute),
    ...createModalSwitchHandlers(setActiveDropdown, setShowOrganisationModal, setShowRoleModal),
    handleOrganisationSelect,
    handleRoleSelect,
  };
}

function useOrganisatorHeaderData(): OrganisatorHeaderHook {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [activeDropdown, setActiveDropdown] = useState<string | null>(null);
  const [showOrganisationModal, setShowOrganisationModal] = useState(false);
  const [showRoleModal, setShowRoleModal] = useState(false);
  const [userOrganisations, setUserOrganisations] = useState<UserOrganisation[]>([]);
  const [userRoles, setUserRoles] = useState<string[]>([]);
  const [hasMultipleOrganisations, setHasMultipleOrganisations] = useState(false);
  const [hasMultipleRoles, setHasMultipleRoles] = useState(false);

  useLoadAuthenticatedUser({
    setUser,
    setHasMultipleOrganisations,
    setUserOrganisations,
    setHasMultipleRoles,
    setUserRoles,
  });
  useCloseDropdownOnOutsideClick(setActiveDropdown);

  const toggleDropdown = (name: string) => {
    setActiveDropdown(activeDropdown === name ? null : name);
  };

  const handlers = useOrganisatorHandlers({
    user,
    toggleDropdown,
    setActiveDropdown,
    setShowOrganisationModal,
    setShowRoleModal,
    setUserRoles,
    pushRoute: router.push,
  });

  return {
    user,
    activeDropdown,
    showOrganisationModal,
    showRoleModal,
    userOrganisations,
    userRoles,
    hasMultipleOrganisations,
    hasMultipleRoles,
    toggleDropdown,
    setShowOrganisationModal,
    setShowRoleModal,
    ...handlers,
  };
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

const DROPDOWN_ITEM_BASE = 'flex items-center gap-3 p-3 transition-colors mx-2 rounded-lg';

function dropdownItemClass(isActive: boolean): string {
  return isActive
    ? `${DROPDOWN_ITEM_BASE} bg-yellow-50 text-yellow-700`
    : `${DROPDOWN_ITEM_BASE} text-gray-700 hover:bg-gray-50`;
}

interface ChevronDownIconProps {
  isOpen: boolean;
}

function ChevronDownIcon({ isOpen }: ChevronDownIconProps) {
  return (
    <svg
      className={`h-4 w-4 transition-transform ${isOpen ? 'rotate-180' : ''}`}
      fill="none"
      stroke="currentColor"
      viewBox="0 0 24 24"
    >
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
    </svg>
  );
}

interface BoekingenDropdownProps {
  currentPage: string;
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
  navLinkClass: string;
}

function BoekingenPrimaryLinks({
  currentPage,
  onClose,
}: {
  currentPage: string;
  onClose: () => void;
}) {
  return (
    <>
      <Link
        href="/dashboard/organisator/boekingen/overzicht"
        className={dropdownItemClass(currentPage === 'boekingen-overzicht')}
        onClick={onClose}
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
        className={dropdownItemClass(currentPage === 'boekingen-statistieken')}
        onClick={onClose}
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
        className={dropdownItemClass(currentPage === 'boekingen-analytics')}
        onClick={onClose}
      >
        <BarChart3 className="h-5 w-5 shrink-0" />
        <span className="text-base font-medium">Analytics</span>
      </Link>
    </>
  );
}

function BoekingenSecondaryLinks({
  currentPage,
  onClose,
}: {
  currentPage: string;
  onClose: () => void;
}) {
  return (
    <>
      <Link
        href="/dashboard/organisator/boekingen/instellingen"
        className={dropdownItemClass(currentPage === 'boekingen-instellingen')}
        onClick={onClose}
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
        className={dropdownItemClass(currentPage === 'boekingen-kortingscodes')}
        onClick={onClose}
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

function BoekingenDropdownMenu({
  currentPage,
  onClose,
}: {
  currentPage: string;
  onClose: () => void;
}) {
  return (
    <div className="ring-opacity-5 absolute top-full left-0 z-50 mt-2 w-64 rounded-xl bg-white py-2 shadow-xl ring-1 ring-black">
      <BoekingenPrimaryLinks currentPage={currentPage} onClose={onClose} />
      <BoekingenSecondaryLinks currentPage={currentPage} onClose={onClose} />
    </div>
  );
}

function BoekingenDropdown({
  currentPage,
  isOpen,
  onToggle,
  onClose,
  navLinkClass,
}: BoekingenDropdownProps) {
  return (
    <div className="relative">
      <button
        type="button"
        onClick={onToggle}
        className={`${navLinkClass} flex items-center gap-1.5`}
      >
        <span>Boekingen</span>
        <ChevronDownIcon isOpen={isOpen} />
      </button>
      {isOpen && <BoekingenDropdownMenu currentPage={currentPage} onClose={onClose} />}
    </div>
  );
}

interface BeheerDropdownProps {
  currentPage: string;
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
  navLinkClass: string;
}

function BeheerDropdownMenu({
  currentPage,
  onClose,
}: {
  currentPage: string;
  onClose: () => void;
}) {
  return (
    <div className="ring-opacity-5 absolute top-full left-0 z-50 mt-2 w-64 rounded-xl bg-white py-2 shadow-xl ring-1 ring-black">
      <Link
        href="/dashboard/organisator/begeleiders"
        className={dropdownItemClass(currentPage === 'begeleiders')}
        onClick={onClose}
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
        className={dropdownItemClass(currentPage === 'pelgrims')}
        onClick={onClose}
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

function BeheerDropdown({
  currentPage,
  isOpen,
  onToggle,
  onClose,
  navLinkClass,
}: BeheerDropdownProps) {
  return (
    <div className="relative">
      <button
        type="button"
        onClick={onToggle}
        className={`${navLinkClass} flex items-center gap-1.5`}
      >
        <span>Beheer</span>
        <ChevronDownIcon isOpen={isOpen} />
      </button>
      {isOpen && <BeheerDropdownMenu currentPage={currentPage} onClose={onClose} />}
    </div>
  );
}

interface OrganisatorNavigationProps {
  currentPage: string;
  activeDropdown: string | null;
  onToggleDropdown: (name: string) => void;
  onCloseDropdown: () => void;
}

function OrganisatorNavigation({
  currentPage,
  activeDropdown,
  onToggleDropdown,
  onCloseDropdown,
}: OrganisatorNavigationProps) {
  return (
    <nav className="hidden items-center gap-1 md:flex">
      <Link href="/dashboard/organisator" className={resolveNavLinkClass('dashboard', currentPage)}>
        Dashboard
      </Link>
      <Link
        href="/dashboard/organisator/reizen"
        className={resolveNavLinkClass('reizen', currentPage)}
      >
        Reizen
      </Link>
      <BoekingenDropdown
        currentPage={currentPage}
        isOpen={activeDropdown === 'boekingen'}
        onToggle={() => onToggleDropdown('boekingen')}
        onClose={onCloseDropdown}
        navLinkClass={resolveNavLinkClass('boekingen', currentPage)}
      />
      <BeheerDropdown
        currentPage={currentPage}
        isOpen={activeDropdown === 'beheer'}
        onToggle={() => onToggleDropdown('beheer')}
        onClose={onCloseDropdown}
        navLinkClass={resolveNavLinkClass('beheer', currentPage)}
      />
      <Link
        href="/dashboard/organisator/mijn-organisatie"
        className={resolveNavLinkClass('mijn-organisatie', currentPage)}
      >
        Mijn organisatie
      </Link>
      <Link
        href="/dashboard/organisator/feedback"
        className={resolveNavLinkClass('feedback', currentPage)}
      >
        Feedback
      </Link>
    </nav>
  );
}

interface UserProfileDropdownMenuProps {
  hasMultipleOrganisations: boolean;
  hasMultipleRoles: boolean;
  onNavigateToProfile: () => void;
  onSwitchOrganisation: () => void;
  onSwitchRole: () => void;
  onSignOut: () => void;
}

interface UserProfileSwitchButtonsProps {
  hasMultipleOrganisations: boolean;
  hasMultipleRoles: boolean;
  onSwitchOrganisation: () => void;
  onSwitchRole: () => void;
}

function UserProfileSwitchButtons({
  hasMultipleOrganisations,
  hasMultipleRoles,
  onSwitchOrganisation,
  onSwitchRole,
}: UserProfileSwitchButtonsProps) {
  return (
    <>
      {hasMultipleOrganisations && (
        <button
          type="button"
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
          type="button"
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

function UserProfileDropdownMenu({
  hasMultipleOrganisations,
  hasMultipleRoles,
  onNavigateToProfile,
  onSwitchOrganisation,
  onSwitchRole,
  onSignOut,
}: UserProfileDropdownMenuProps) {
  return (
    <div className="ring-opacity-5 absolute right-0 z-50 mt-2 w-56 rounded-xl bg-white py-2 shadow-xl ring-1 ring-black">
      <button
        type="button"
        onClick={onNavigateToProfile}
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
      <UserProfileSwitchButtons
        hasMultipleOrganisations={hasMultipleOrganisations}
        hasMultipleRoles={hasMultipleRoles}
        onSwitchOrganisation={onSwitchOrganisation}
        onSwitchRole={onSwitchRole}
      />
      <div className="my-2 border-t border-gray-100"></div>
      <button
        type="button"
        onClick={onSignOut}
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
    </div>
  );
}

interface UserProfileDropdownProps {
  isOpen: boolean;
  hasMultipleOrganisations: boolean;
  hasMultipleRoles: boolean;
  onToggle: () => void;
  onNavigateToProfile: () => void;
  onSwitchOrganisation: () => void;
  onSwitchRole: () => void;
  onSignOut: () => void;
}

function UserProfileDropdown({
  isOpen,
  hasMultipleOrganisations,
  hasMultipleRoles,
  onToggle,
  onNavigateToProfile,
  onSwitchOrganisation,
  onSwitchRole,
  onSignOut,
}: UserProfileDropdownProps) {
  return (
    <div className="relative">
      <button
        type="button"
        onClick={onToggle}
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

      {isOpen && (
        <UserProfileDropdownMenu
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

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

interface HeaderModalsProps {
  showOrganisationModal: boolean;
  showRoleModal: boolean;
  userOrganisations: UserOrganisation[];
  userRoles: string[];
  onOrganisationSelect: (id: string) => Promise<void>;
  onRoleSelect: (role: string) => Promise<void>;
  onCloseOrganisationModal: () => void;
  onCloseRoleModal: () => void;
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
}: HeaderModalsProps) {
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

interface HeaderContentProps {
  currentPage: string;
  activeDropdown: string | null;
  hasMultipleOrganisations: boolean;
  hasMultipleRoles: boolean;
  toggleDropdown: (name: string) => void;
  onNavigateToDashboard: () => void;
  onNavigateToProfile: () => void;
  onSwitchOrganisation: () => void;
  onSwitchRole: () => void;
  onSignOut: () => void;
}

function HeaderContent({
  currentPage,
  activeDropdown,
  hasMultipleOrganisations,
  hasMultipleRoles,
  toggleDropdown,
  onNavigateToDashboard,
  onNavigateToProfile,
  onSwitchOrganisation,
  onSwitchRole,
  onSignOut,
}: HeaderContentProps) {
  return (
    <div className="flex items-center justify-between py-4">
      <HeaderLogoAndNav
        currentPage={currentPage}
        activeDropdown={activeDropdown}
        toggleDropdown={toggleDropdown}
        onNavigateToDashboard={onNavigateToDashboard}
      />
      <UserProfileDropdown
        isOpen={activeDropdown === 'user'}
        hasMultipleOrganisations={hasMultipleOrganisations}
        hasMultipleRoles={hasMultipleRoles}
        onToggle={() => toggleDropdown('user')}
        onNavigateToProfile={onNavigateToProfile}
        onSwitchOrganisation={onSwitchOrganisation}
        onSwitchRole={onSwitchRole}
        onSignOut={onSignOut}
      />
    </div>
  );
}

interface OrganisatorHeaderProps {
  currentPage?: string;
}

interface HeaderLogoAndNavProps {
  currentPage: string;
  activeDropdown: string | null;
  toggleDropdown: (name: string) => void;
  onNavigateToDashboard: () => void;
}

function HeaderLogoAndNav({
  currentPage,
  activeDropdown,
  toggleDropdown,
  onNavigateToDashboard,
}: HeaderLogoAndNavProps) {
  return (
    <div className="flex items-center gap-8">
      <button
        type="button"
        onClick={onNavigateToDashboard}
        className="transition-opacity hover:opacity-80"
      >
        <Logo size="lg" showTagline={false} />
      </button>
      <OrganisatorNavigation
        currentPage={currentPage}
        activeDropdown={activeDropdown}
        onToggleDropdown={toggleDropdown}
        onCloseDropdown={() => toggleDropdown(activeDropdown ?? '')}
      />
    </div>
  );
}

export default function OrganisatorHeader({ currentPage = 'dashboard' }: OrganisatorHeaderProps) {
  const {
    activeDropdown,
    showOrganisationModal,
    showRoleModal,
    userOrganisations,
    userRoles,
    hasMultipleOrganisations,
    hasMultipleRoles,
    toggleDropdown,
    handleSignOutAndCloseDropdown,
    handleNavigateToProfile,
    handleNavigateToDashboard,
    handleSwitchOrganisation,
    handleOrganisationSelect,
    handleSwitchRole,
    handleRoleSelect,
    setShowOrganisationModal,
    setShowRoleModal,
  } = useOrganisatorHeaderData();

  return (
    <header className="sticky top-0 z-50 border-b border-gray-200 bg-white">
      <div className="mx-auto max-w-screen-2xl px-4 sm:px-6 lg:px-8">
        <HeaderContent
          currentPage={currentPage}
          activeDropdown={activeDropdown}
          hasMultipleOrganisations={hasMultipleOrganisations}
          hasMultipleRoles={hasMultipleRoles}
          toggleDropdown={toggleDropdown}
          onNavigateToDashboard={handleNavigateToDashboard}
          onNavigateToProfile={handleNavigateToProfile}
          onSwitchOrganisation={handleSwitchOrganisation}
          onSwitchRole={handleSwitchRole}
          onSignOut={handleSignOutAndCloseDropdown}
        />
      </div>
      <HeaderModals
        showOrganisationModal={showOrganisationModal}
        showRoleModal={showRoleModal}
        userOrganisations={userOrganisations}
        userRoles={userRoles}
        onOrganisationSelect={handleOrganisationSelect}
        onRoleSelect={handleRoleSelect}
        onCloseOrganisationModal={() => setShowOrganisationModal(false)}
        onCloseRoleModal={() => setShowRoleModal(false)}
      />
    </header>
  );
}
