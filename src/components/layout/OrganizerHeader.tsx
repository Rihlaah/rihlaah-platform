'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { BarChart3 } from 'lucide-react';

import { endAdminGrant } from '@/lib/admin-org-session/client';
import {
  ADMIN_ORG_PICKER_PATH,
  isAnalyticsOnlyAccount,
  MARKETER_HOME_PATH,
  MARKETER_ROLE,
} from '@/lib/auth/platform-access';
import { clearRecordedActivity } from '@/lib/auth/session-limits/browser-activity';
import { getUserData } from '@/lib/auth-utils';
import { userService } from '@/lib/database';
import { filterWebAccessibleRoles, isAppOrganizerOnly } from '@/lib/helpers/role-utils';
import {
  clearCurrentOrganizationId,
  getCurrentOrganizationId,
  setCurrentOrganizationId,
} from '@/lib/storage/organization-storage';
import { getCurrentRole, setCurrentRole } from '@/lib/storage/role-storage';
import { supabase } from '@/lib/supabase/client';
import AdminGrantBadge from '@/components/admin-org-session/AdminGrantBadge';
import HajjDropdown from '@/components/layout/HajjNavDropdown';
import OrganizationSelectModal from '@/components/modals/OrganizationSelectModal';
import RoleSelectModal from '@/components/modals/RoleSelectModal';
import { type HajjModuleState, useHajjModuleState } from '@/hooks/useHajjModuleEnabled';

import Logo from './Logo';

import type { AdminGrantSummary, UserOrganization } from '@/lib/types';
import type { User } from '@supabase/supabase-js';

// ---------------------------------------------------------------------------
// Pure helpers
// ---------------------------------------------------------------------------

function extractNonAdminRoles(userData: { role: string | string[] }): string[] {
  const roles = Array.isArray(userData.role) ? userData.role : [userData.role];
  return filterWebAccessibleRoles(roles);
}

/**
 * Which navigation the header shows (card #186). `pending` renders no links:
 * a marketer must never see the organizer menu, not even while its users row
 * is still loading.
 */
type NavigationVariant = 'pending' | 'organizer' | 'analytics-only';

function navigationFromStoredRole(storedRole: string | null): NavigationVariant {
  if (!storedRole) {
    return 'pending';
  }
  return storedRole === MARKETER_ROLE ? 'analytics-only' : 'organizer';
}

function navigationFromRoles(roles: string[]): NavigationVariant {
  return isAnalyticsOnlyAccount(roles) ? 'analytics-only' : 'organizer';
}

// Card #817: a row that only exists for the app organizer role has no menu.
function navigationFromUserData(userData: { role: string | string[] }): NavigationVariant {
  const roles = Array.isArray(userData.role) ? userData.role : [userData.role];
  return isAppOrganizerOnly(roles) ? 'pending' : navigationFromRoles(roles);
}

// Account-wide first guess, before the row of the current organization is
// known. Without organization rows there is nothing to go on yet.
function navigationFromOrganizations(organizations: UserOrganization[]): NavigationVariant | null {
  if (organizations.length === 0) {
    return null;
  }
  return navigationFromRoles(organizations.flatMap((organization) => organization.role ?? []));
}

// A failed lookup keeps the organizer menu, unless this session signed in as a marketer.
function navigationAfterLoadError(): NavigationVariant {
  return getCurrentRole() === MARKETER_ROLE ? 'analytics-only' : 'organizer';
}

function isBeheerPageActive(currentPage: string): boolean {
  return (
    currentPage === 'beheer' ||
    currentPage === 'begeleiders' ||
    currentPage === 'pelgrims' ||
    currentPage === 'visumbord'
  );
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
  return isActive ? `${base} text-brand-text bg-yellow-50` : base;
}

function resolveNavLinkClass(page: string, currentPage: string): string {
  const isActive =
    currentPage === page ||
    (page === 'beheer' && isBeheerPageActive(currentPage)) ||
    (page === 'boekingen' && isBoekingenPageActive(currentPage));
  return buildNavLinkClass(isActive);
}

function resolveRoleAfterOrganizationSwitch(userData: { role: string | string[] }): {
  nonAdminRoles: string[];
  roleToSet: string | null;
} {
  const roles = Array.isArray(userData.role) ? userData.role : [userData.role];
  const nonAdminRoles = filterWebAccessibleRoles(roles);

  if (nonAdminRoles.length > 1) {
    return { nonAdminRoles, roleToSet: null };
  }

  const roleToSet = nonAdminRoles[0] ?? null;
  return { nonAdminRoles, roleToSet };
}

// ---------------------------------------------------------------------------
// Data-fetching helpers (outside hook to stay within line limits)
// ---------------------------------------------------------------------------

async function fetchUserOrganizations(
  userId: string,
  setHasMultipleOrganizations: (v: boolean) => void,
  setUserOrganizations: (v: UserOrganization[]) => void,
): Promise<UserOrganization[]> {
  const organizations = await userService.getUserOrganizations(userId);
  setHasMultipleOrganizations(organizations.length > 1);
  if (organizations.length > 1) {
    setUserOrganizations(organizations);
  }
  return organizations;
}

interface FetchRolesParams {
  userId: string;
  organizations: UserOrganization[];
  setHasMultipleRoles: (v: boolean) => void;
  setUserRoles: (v: string[]) => void;
  setAdminGrant: (v: AdminGrantSummary | null) => void;
  setNavigationVariant: (v: NavigationVariant) => void;
}

async function fetchUserRolesIfApplicable({
  userId,
  organizations,
  setHasMultipleRoles,
  setUserRoles,
  setAdminGrant,
  setNavigationVariant,
}: FetchRolesParams): Promise<void> {
  const currentOrganizationId = getCurrentOrganizationId();
  const shouldCheckRoles = currentOrganizationId || organizations.length === 1;
  if (!shouldCheckRoles) {
    return;
  }

  const userData = await getUserData(userId);
  if (!userData) {
    return;
  }

  setAdminGrant(userData.admin_grant ?? null);
  setNavigationVariant(navigationFromUserData(userData));

  const nonAdminRoles = extractNonAdminRoles(userData);
  setHasMultipleRoles(nonAdminRoles.length > 1);
  if (nonAdminRoles.length > 1) {
    setUserRoles(nonAdminRoles);
  }
}

interface OrganizationSelectParams {
  organizationId: string;
  user: User;
  setShowOrganizationModal: (v: boolean) => void;
  setShowRoleModal: (v: boolean) => void;
  setUserRoles: (v: string[]) => void;
}

async function performOrganizationSelect({
  organizationId,
  user,
  setShowOrganizationModal,
  setShowRoleModal,
  setUserRoles,
}: OrganizationSelectParams): Promise<void> {
  setShowOrganizationModal(false);

  try {
    setCurrentOrganizationId(organizationId);
    const userData = await getUserData(user.id);
    if (!userData) {
      window.location.reload();
      return;
    }

    const { nonAdminRoles, roleToSet } = resolveRoleAfterOrganizationSwitch(userData);
    if (nonAdminRoles.length > 1) {
      setUserRoles(nonAdminRoles);
      setShowRoleModal(true);
      return;
    }

    if (roleToSet) {
      setCurrentRole(roleToSet);
    }
    window.location.reload();
  } catch {
    // intentionally ignored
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
    if (role === 'organizer') {
      pushRoute('/dashboard/organisator');
    } else if (role === 'pilgrim') {
      pushRoute('/dashboard/pilgrim');
    } else {
      window.location.reload();
    }
  } catch {
    // intentionally ignored
  }
}

// ---------------------------------------------------------------------------
// Custom hook
// ---------------------------------------------------------------------------

interface OrganizerHeaderState {
  user: User | null;
  activeDropdown: string | null;
  showOrganizationModal: boolean;
  showRoleModal: boolean;
  userOrganizations: UserOrganization[];
  userRoles: string[];
  hasMultipleOrganizations: boolean;
  hasMultipleRoles: boolean;
  adminGrant: AdminGrantSummary | null;
  navigationVariant: NavigationVariant;
}

interface OrganizerHeaderActions {
  toggleDropdown: (name: string) => void;
  handleSignOutAndCloseDropdown: () => void;
  handleNavigateToDashboard: () => void;
  handleSwitchOrganization: () => void;
  handleOrganizationSelect: (organizationId: string) => Promise<void>;
  handleSwitchRole: () => void;
  handleRoleSelect: (role: string) => Promise<void>;
  setShowOrganizationModal: (value: boolean) => void;
  setShowRoleModal: (value: boolean) => void;
}

type OrganizerHeaderHook = OrganizerHeaderState & OrganizerHeaderActions;

interface UserDataSetters {
  setUser: (v: User | null) => void;
  setHasMultipleOrganizations: (v: boolean) => void;
  setUserOrganizations: (v: UserOrganization[]) => void;
  setHasMultipleRoles: (v: boolean) => void;
  setUserRoles: (v: string[]) => void;
  setAdminGrant: (v: AdminGrantSummary | null) => void;
  setNavigationVariant: (v: NavigationVariant) => void;
}

async function loadHeaderUserData(setters: UserDataSetters): Promise<void> {
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();
  setters.setUser(authUser);
  if (!authUser) {
    return;
  }
  try {
    const organizations = await fetchUserOrganizations(
      authUser.id,
      setters.setHasMultipleOrganizations,
      setters.setUserOrganizations,
    );
    const accountNavigation = navigationFromOrganizations(organizations);
    if (accountNavigation) {
      setters.setNavigationVariant(accountNavigation);
    }
    await fetchUserRolesIfApplicable({ userId: authUser.id, organizations, ...setters });
  } catch {
    setters.setNavigationVariant(navigationAfterLoadError());
  }
}

function useLoadAuthenticatedUser(setters: UserDataSetters): void {
  const {
    setUser,
    setHasMultipleOrganizations,
    setUserOrganizations,
    setHasMultipleRoles,
    setUserRoles,
    setAdminGrant,
    setNavigationVariant,
  } = setters;
  useEffect(() => {
    loadHeaderUserData({
      setUser,
      setHasMultipleOrganizations,
      setUserOrganizations,
      setHasMultipleRoles,
      setUserRoles,
      setAdminGrant,
      setNavigationVariant,
    });
  }, [
    setUser,
    setHasMultipleOrganizations,
    setUserOrganizations,
    setHasMultipleRoles,
    setUserRoles,
    setAdminGrant,
    setNavigationVariant,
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
  setShowOrganizationModal: (v: boolean) => void;
  setShowRoleModal: (v: boolean) => void;
  setUserRoles: (v: string[]) => void;
  pushRoute: (path: string) => void;
  replaceRoute: (path: string) => void;
}

interface OrganizerHandlers {
  handleSignOutAndCloseDropdown: () => void;
  handleNavigateToDashboard: () => void;
  handleSwitchOrganization: () => void;
  handleOrganizationSelect: (organizationId: string) => Promise<void>;
  handleSwitchRole: () => void;
  handleRoleSelect: (role: string) => Promise<void>;
}

// Best-effort: the session cookie is already gone from the client's POV
// either way, so a failed DELETE must never block sign-out.
async function endAdminGrantBestEffort(): Promise<void> {
  await endAdminGrant().catch(() => {});
}

async function signOutAndRedirect(
  adminGrant: AdminGrantSummary | null,
  replaceRoute: ModalSetters['replaceRoute'],
): Promise<void> {
  if (adminGrant) {
    await endAdminGrantBestEffort();
  }
  clearCurrentOrganizationId();
  await supabase.auth.signOut();
  clearRecordedActivity();
  // `replace`: the dashboard must not stay in the back-stack after a sign-out.
  replaceRoute('/login');
}

function createSignOutHandler(
  toggleDropdown: ModalSetters['toggleDropdown'],
  replaceRoute: ModalSetters['replaceRoute'],
  adminGrant: AdminGrantSummary | null,
) {
  return () => {
    toggleDropdown('user');
    signOutAndRedirect(adminGrant, replaceRoute);
  };
}

function createNavigationHandlers(pushRoute: ModalSetters['pushRoute']) {
  return {
    handleNavigateToDashboard: () => {
      pushRoute('/dashboard/organisator');
    },
  };
}

// An admin switching organizations isn't picking from their own org list --
// it ends the current grant and sends them back to the admin org picker.
async function switchAdminOrganization(): Promise<void> {
  await endAdminGrantBestEffort();
  clearCurrentOrganizationId();
  // Full navigation (not router.push) so the QueryClient starts clean.

  window.location.assign(ADMIN_ORG_PICKER_PATH);
}

interface ModalSwitchHandlerParams {
  setActiveDropdown: ModalSetters['setActiveDropdown'];
  setShowOrganizationModal: ModalSetters['setShowOrganizationModal'];
  setShowRoleModal: ModalSetters['setShowRoleModal'];
  adminGrant: AdminGrantSummary | null;
}

function createModalSwitchHandlers({
  setActiveDropdown,
  setShowOrganizationModal,
  setShowRoleModal,
  adminGrant,
}: ModalSwitchHandlerParams) {
  return {
    handleSwitchOrganization: () => {
      setActiveDropdown(null);
      if (adminGrant) {
        switchAdminOrganization();
        return;
      }
      setShowOrganizationModal(true);
    },
    handleSwitchRole: () => {
      setActiveDropdown(null);
      setShowRoleModal(true);
    },
  };
}

function useOrganizerHandlers(
  setters: ModalSetters,
  adminGrant: AdminGrantSummary | null,
): OrganizerHandlers {
  const {
    user,
    toggleDropdown,
    setActiveDropdown,
    setShowOrganizationModal,
    setShowRoleModal,
    setUserRoles,
    pushRoute,
    replaceRoute,
  } = setters;

  const handleOrganizationSelect = async (organizationId: string) => {
    if (!user) {
      return;
    }
    await performOrganizationSelect({
      organizationId,
      user,
      setShowOrganizationModal,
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
    handleSignOutAndCloseDropdown: createSignOutHandler(toggleDropdown, replaceRoute, adminGrant),
    ...createNavigationHandlers(pushRoute),
    ...createModalSwitchHandlers({
      setActiveDropdown,
      setShowOrganizationModal,
      setShowRoleModal,
      adminGrant,
    }),
    handleOrganizationSelect,
    handleRoleSelect,
  };
}

function useOrganizerHeaderState() {
  const [user, setUser] = useState<User | null>(null);
  const [activeDropdown, setActiveDropdown] = useState<string | null>(null);
  const [showOrganizationModal, setShowOrganizationModal] = useState(false);
  const [showRoleModal, setShowRoleModal] = useState(false);
  const [userOrganizations, setUserOrganizations] = useState<UserOrganization[]>([]);
  const [userRoles, setUserRoles] = useState<string[]>([]);
  const [hasMultipleOrganizations, setHasMultipleOrganizations] = useState(false);
  const [hasMultipleRoles, setHasMultipleRoles] = useState(false);
  const [adminGrant, setAdminGrant] = useState<AdminGrantSummary | null>(null);
  const [navigationVariant, setNavigationVariant] = useState<NavigationVariant>('pending');

  useEffect(() => {
    setNavigationVariant((current) =>
      current === 'pending' ? navigationFromStoredRole(getCurrentRole()) : current,
    );
  }, []);

  return {
    user,
    setUser,
    activeDropdown,
    setActiveDropdown,
    showOrganizationModal,
    setShowOrganizationModal,
    showRoleModal,
    setShowRoleModal,
    userOrganizations,
    setUserOrganizations,
    userRoles,
    setUserRoles,
    hasMultipleOrganizations,
    setHasMultipleOrganizations,
    hasMultipleRoles,
    setHasMultipleRoles,
    adminGrant,
    setAdminGrant,
    navigationVariant,
    setNavigationVariant,
  };
}

function useOrganizerHeaderHandlers(
  router: { push: (path: string) => void; replace: (path: string) => void },
  state: ReturnType<typeof useOrganizerHeaderState>,
  toggleDropdown: (name: string) => void,
): OrganizerHandlers {
  return useOrganizerHandlers(
    {
      user: state.user,
      toggleDropdown,
      setActiveDropdown: state.setActiveDropdown,
      setShowOrganizationModal: state.setShowOrganizationModal,
      setShowRoleModal: state.setShowRoleModal,
      setUserRoles: state.setUserRoles,
      pushRoute: router.push,
      replaceRoute: router.replace,
    },
    state.adminGrant,
  );
}

function useOrganizerHeaderData(): OrganizerHeaderHook {
  const router = useRouter();
  const state = useOrganizerHeaderState();

  useLoadAuthenticatedUser({
    setUser: state.setUser,
    setHasMultipleOrganizations: state.setHasMultipleOrganizations,
    setUserOrganizations: state.setUserOrganizations,
    setHasMultipleRoles: state.setHasMultipleRoles,
    setUserRoles: state.setUserRoles,
    setAdminGrant: state.setAdminGrant,
    setNavigationVariant: state.setNavigationVariant,
  });
  useCloseDropdownOnOutsideClick(state.setActiveDropdown);

  const toggleDropdown = (name: string) => {
    state.setActiveDropdown(state.activeDropdown === name ? null : name);
  };

  const handlers = useOrganizerHeaderHandlers(router, state, toggleDropdown);

  const analyticsOnly = state.navigationVariant === 'analytics-only';
  return {
    ...state,
    // An admin's grant always lets it switch organizations, even though it
    // never has more than one `users` row (card #281). A marketer gets no
    // switch at all: its menu holds only Uitloggen (card #186).
    hasMultipleOrganizations:
      !analyticsOnly && (state.hasMultipleOrganizations || Boolean(state.adminGrant)),
    hasMultipleRoles: !analyticsOnly && state.hasMultipleRoles,
    toggleDropdown,
    ...handlers,
    handleNavigateToDashboard: analyticsOnly
      ? () => router.push(MARKETER_HOME_PATH)
      : handlers.handleNavigateToDashboard,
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

function BoekingenAnalyticsLink({
  currentPage,
  onClose,
}: {
  currentPage: string;
  onClose: () => void;
}) {
  const translate = useTranslations('navigation');
  return (
    <Link
      href="/dashboard/organisator/boekingen/analytics"
      className={dropdownItemClass(currentPage === 'boekingen-analytics')}
      onClick={onClose}
    >
      <BarChart3 className="h-5 w-5 shrink-0" />
      <span className="text-base font-medium">{translate('bookings.analytics')}</span>
    </Link>
  );
}

function BoekingenPrimaryLinks({
  currentPage,
  onClose,
}: {
  currentPage: string;
  onClose: () => void;
}) {
  const translate = useTranslations('navigation');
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
        <span className="text-base font-medium">{translate('bookings.overview')}</span>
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
        <span className="text-base font-medium">{translate('bookings.statistics')}</span>
      </Link>
      <BoekingenAnalyticsLink currentPage={currentPage} onClose={onClose} />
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
  const translate = useTranslations('navigation');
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
        <span className="text-base font-medium">{translate('bookings.settings')}</span>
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
        <span className="text-base font-medium">{translate('bookings.discountCodes')}</span>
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
    <div className="ring-opacity-5 absolute start-0 top-full z-50 mt-2 w-64 rounded-xl bg-white py-2 shadow-xl ring-1 ring-black">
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
  const translate = useTranslations('navigation');
  return (
    <div className="relative">
      <button
        type="button"
        onClick={onToggle}
        className={`${navLinkClass} flex items-center gap-1.5`}
      >
        <span>{translate('bookings.menu')}</span>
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
  const translate = useTranslations('navigation');
  return (
    <div className="ring-opacity-5 absolute start-0 top-full z-50 mt-2 w-64 rounded-xl bg-white py-2 shadow-xl ring-1 ring-black">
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
        <span className="text-base font-medium">{translate('manage.guides')}</span>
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
        <span className="text-base font-medium">{translate('manage.pilgrims')}</span>
      </Link>
      <VisumbordDropdownItem currentPage={currentPage} onClose={onClose} />
    </div>
  );
}

function VisumbordDropdownItem({
  currentPage,
  onClose,
}: {
  currentPage: string;
  onClose: () => void;
}) {
  const translate = useTranslations('navigation');
  return (
    <Link
      href="/dashboard/organisator/visumbord"
      className={dropdownItemClass(currentPage === 'visumbord')}
      onClick={onClose}
    >
      <svg className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <rect x="5" y="3" width="14" height="18" rx="2" strokeWidth={2} />
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 9h6M9 13h6" />
      </svg>
      <span className="text-base font-medium">{translate('manage.visaBoard')}</span>
    </Link>
  );
}

function BeheerDropdown({
  currentPage,
  isOpen,
  onToggle,
  onClose,
  navLinkClass,
}: BeheerDropdownProps) {
  const translate = useTranslations('navigation');
  return (
    <div className="relative">
      <button
        type="button"
        onClick={onToggle}
        className={`${navLinkClass} flex items-center gap-1.5`}
      >
        <span>{translate('manage.menu')}</span>
        <ChevronDownIcon isOpen={isOpen} />
      </button>
      {isOpen && <BeheerDropdownMenu currentPage={currentPage} onClose={onClose} />}
    </div>
  );
}

function OrganizerAccountLinks({ currentPage }: { currentPage: string }) {
  const translate = useTranslations('navigation');
  return (
    <>
      <Link
        href="/dashboard/organisator/mijn-organisatie"
        className={resolveNavLinkClass('mijn-organization', currentPage)}
      >
        {translate('main.myOrganization')}
      </Link>
      <Link
        href="/dashboard/organisator/feedback"
        className={resolveNavLinkClass('feedback', currentPage)}
      >
        {translate('main.feedback')}
      </Link>
    </>
  );
}

interface OrganizerNavigationProps {
  currentPage: string;
  activeDropdown: string | null;
  onToggleDropdown: (name: string) => void;
  onCloseDropdown: () => void;
  /**
   * Card #683: only an organisation with the Hajj module on gets the Hadj entry. Card #766: with
   * the module off and Hajj trips left ('read-only') the entry holds only those trips.
   */
  hajjState: HajjModuleState;
}

function OrganizerNavigation({
  currentPage,
  activeDropdown,
  onToggleDropdown,
  onCloseDropdown,
  hajjState,
}: OrganizerNavigationProps) {
  const translate = useTranslations('navigation');
  return (
    <nav className="hidden items-center gap-1 md:flex">
      <Link href="/dashboard/organisator" className={resolveNavLinkClass('dashboard', currentPage)}>
        {translate('main.dashboard')}
      </Link>
      <Link
        href="/dashboard/organisator/reizen"
        className={resolveNavLinkClass('reizen', currentPage)}
      >
        {translate('main.trips')}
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
      {(hajjState === 'on' || hajjState === 'read-only') && (
        <HajjDropdown
          tripsOnly={hajjState === 'read-only'}
          isOpen={activeDropdown === 'hadj'}
          onToggle={() => onToggleDropdown('hadj')}
          onClose={onCloseDropdown}
          navLinkClass={resolveNavLinkClass('hadj', currentPage)}
        />
      )}
      <OrganizerAccountLinks currentPage={currentPage} />
    </nav>
  );
}

interface UserProfileDropdownMenuProps {
  hasMultipleOrganizations: boolean;
  hasMultipleRoles: boolean;
  onSwitchOrganization: () => void;
  onSwitchRole: () => void;
  onSignOut: () => void;
}

interface UserProfileSwitchButtonsProps {
  hasMultipleOrganizations: boolean;
  hasMultipleRoles: boolean;
  onSwitchOrganization: () => void;
  onSwitchRole: () => void;
}

function UserProfileSwitchButtons({
  hasMultipleOrganizations,
  hasMultipleRoles,
  onSwitchOrganization,
  onSwitchRole,
}: UserProfileSwitchButtonsProps) {
  const translate = useTranslations('navigation');
  return (
    <>
      {hasMultipleOrganizations && (
        <button
          type="button"
          onClick={onSwitchOrganization}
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
          <span>{translate('user.switchOrganization')}</span>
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
          <span>{translate('user.switchRole')}</span>
        </button>
      )}
    </>
  );
}

function UserProfileDropdownMenu({
  hasMultipleOrganizations,
  hasMultipleRoles,
  onSwitchOrganization,
  onSwitchRole,
  onSignOut,
}: UserProfileDropdownMenuProps) {
  const translate = useTranslations('navigation');
  return (
    <div className="ring-opacity-5 absolute end-0 z-50 mt-2 w-56 rounded-xl bg-white py-2 shadow-xl ring-1 ring-black">
      <UserProfileSwitchButtons
        hasMultipleOrganizations={hasMultipleOrganizations}
        hasMultipleRoles={hasMultipleRoles}
        onSwitchOrganization={onSwitchOrganization}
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
        <span>{translate('user.signOut')}</span>
      </button>
    </div>
  );
}

interface UserProfileDropdownProps {
  isOpen: boolean;
  hasMultipleOrganizations: boolean;
  hasMultipleRoles: boolean;
  onToggle: () => void;
  onSwitchOrganization: () => void;
  onSwitchRole: () => void;
  onSignOut: () => void;
}

function UserProfileDropdown({
  isOpen,
  hasMultipleOrganizations,
  hasMultipleRoles,
  onToggle,
  onSwitchOrganization,
  onSwitchRole,
  onSignOut,
}: UserProfileDropdownProps) {
  const translate = useTranslations('navigation');
  return (
    <div className="relative">
      <button
        type="button"
        onClick={onToggle}
        aria-label={translate('user.menu')}
        aria-expanded={isOpen}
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
          hasMultipleOrganizations={hasMultipleOrganizations}
          hasMultipleRoles={hasMultipleRoles}
          onSwitchOrganization={onSwitchOrganization}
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
  showOrganizationModal: boolean;
  showRoleModal: boolean;
  userOrganizations: UserOrganization[];
  userRoles: string[];
  onOrganizationSelect: (id: string) => Promise<void>;
  onRoleSelect: (role: string) => Promise<void>;
  onCloseOrganizationModal: () => void;
  onCloseRoleModal: () => void;
}

function HeaderModals({
  showOrganizationModal,
  showRoleModal,
  userOrganizations,
  userRoles,
  onOrganizationSelect,
  onRoleSelect,
  onCloseOrganizationModal,
  onCloseRoleModal,
}: HeaderModalsProps) {
  return (
    <>
      <OrganizationSelectModal
        isOpen={showOrganizationModal}
        organizations={userOrganizations}
        onSelect={onOrganizationSelect}
        onClose={onCloseOrganizationModal}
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
  navigationVariant: NavigationVariant;
  hasMultipleOrganizations: boolean;
  hasMultipleRoles: boolean;
  adminGrant: AdminGrantSummary | null;
  toggleDropdown: (name: string) => void;
  onNavigateToDashboard: () => void;
  onSwitchOrganization: () => void;
  onSwitchRole: () => void;
  onSignOut: () => void;
}

function HeaderContent({
  currentPage,
  activeDropdown,
  navigationVariant,
  hasMultipleOrganizations,
  hasMultipleRoles,
  adminGrant,
  toggleDropdown,
  onNavigateToDashboard,
  onSwitchOrganization,
  onSwitchRole,
  onSignOut,
}: HeaderContentProps) {
  return (
    <div className="flex items-center justify-between py-4">
      <HeaderLogoAndNav
        currentPage={currentPage}
        activeDropdown={activeDropdown}
        navigationVariant={navigationVariant}
        toggleDropdown={toggleDropdown}
        onNavigateToDashboard={onNavigateToDashboard}
      />
      <div className="flex items-center gap-4">
        {adminGrant && (
          <AdminGrantBadge adminGrant={adminGrant} onEndActAs={onSwitchOrganization} />
        )}
        <UserProfileDropdown
          isOpen={activeDropdown === 'user'}
          hasMultipleOrganizations={hasMultipleOrganizations}
          hasMultipleRoles={hasMultipleRoles}
          onToggle={() => toggleDropdown('user')}
          onSwitchOrganization={onSwitchOrganization}
          onSwitchRole={onSwitchRole}
          onSignOut={onSignOut}
        />
      </div>
    </div>
  );
}

interface OrganizerHeaderProps {
  currentPage?: string;
}

function AnalyticsOnlyNavigation() {
  const translate = useTranslations('navigation');
  return (
    <nav className="hidden items-center gap-1 md:flex">
      <Link href={MARKETER_HOME_PATH} className={buildNavLinkClass(true)}>
        {translate('bookings.analytics')}
      </Link>
    </nav>
  );
}

interface HeaderLogoAndNavProps {
  currentPage: string;
  activeDropdown: string | null;
  navigationVariant: NavigationVariant;
  toggleDropdown: (name: string) => void;
  onNavigateToDashboard: () => void;
}

function HeaderNavigation({
  currentPage,
  activeDropdown,
  navigationVariant,
  toggleDropdown,
}: Omit<HeaderLogoAndNavProps, 'onNavigateToDashboard'>) {
  const hajjState = useHajjModuleState(navigationVariant === 'organizer');
  if (navigationVariant === 'pending') {
    return <nav className="hidden items-center gap-1 md:flex" />;
  }
  if (navigationVariant === 'analytics-only') {
    return <AnalyticsOnlyNavigation />;
  }
  return (
    <OrganizerNavigation
      currentPage={currentPage}
      activeDropdown={activeDropdown}
      onToggleDropdown={toggleDropdown}
      onCloseDropdown={() => toggleDropdown(activeDropdown ?? '')}
      hajjState={hajjState}
    />
  );
}

function HeaderLogoAndNav({
  currentPage,
  activeDropdown,
  navigationVariant,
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
      <HeaderNavigation
        currentPage={currentPage}
        activeDropdown={activeDropdown}
        navigationVariant={navigationVariant}
        toggleDropdown={toggleDropdown}
      />
    </div>
  );
}

function OrganizerHeaderModals({ header }: { header: OrganizerHeaderHook }) {
  return (
    <HeaderModals
      showOrganizationModal={header.showOrganizationModal}
      showRoleModal={header.showRoleModal}
      userOrganizations={header.userOrganizations}
      userRoles={header.userRoles}
      onOrganizationSelect={header.handleOrganizationSelect}
      onRoleSelect={header.handleRoleSelect}
      onCloseOrganizationModal={() => header.setShowOrganizationModal(false)}
      onCloseRoleModal={() => header.setShowRoleModal(false)}
    />
  );
}

export default function OrganizerHeader({ currentPage = 'dashboard' }: OrganizerHeaderProps) {
  const header = useOrganizerHeaderData();

  return (
    <header className="sticky top-0 z-50 border-b border-gray-200 bg-white">
      <div className="mx-auto max-w-screen-2xl px-4 sm:px-6 lg:px-8">
        <HeaderContent
          currentPage={currentPage}
          activeDropdown={header.activeDropdown}
          navigationVariant={header.navigationVariant}
          hasMultipleOrganizations={header.hasMultipleOrganizations}
          hasMultipleRoles={header.hasMultipleRoles}
          adminGrant={header.adminGrant}
          toggleDropdown={header.toggleDropdown}
          onNavigateToDashboard={header.handleNavigateToDashboard}
          onSwitchOrganization={header.handleSwitchOrganization}
          onSwitchRole={header.handleSwitchRole}
          onSignOut={header.handleSignOutAndCloseDropdown}
        />
      </div>
      <OrganizerHeaderModals header={header} />
    </header>
  );
}
