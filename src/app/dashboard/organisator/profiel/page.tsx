'use client';

import { useTranslations } from 'next-intl';

import { getPrimaryRole } from '@/lib/helpers/role-utils';
import ChangeEmailSection from '@/components/auth/ChangeEmailSection';
import ChangePasswordSection from '@/components/auth/ChangePasswordSection';
import SignOutEverywhereSection from '@/components/auth/SignOutEverywhereSection';
import TwoFactorSection from '@/components/auth/two-factor/TwoFactorSection';
import LanguagePreferenceSection from '@/components/i18n/LanguagePreferenceSection';
import OrganizerHeader from '@/components/layout/OrganizerHeader';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import SectionTitle from '@/components/layout/SectionTitle';
import { useCurrentUser } from '@/hooks/queries/useCurrentUser';
import { useDashboardGuard } from '@/hooks/useDashboardGuard';

import type { PasswordContext } from '@/lib/auth-policy/password-strength';
import type { UserWithOrganization } from '@/lib/types';

const KNOWN_ROLES = ['admin', 'organizer', 'guide', 'pilgrim', 'app_organizer'];

type RoleTranslate = (key: string) => string;

function roleLabel(translate: RoleTranslate, role: string): string {
  return KNOWN_ROLES.includes(role) ? translate(role) : role;
}

function formatRoles(translate: RoleTranslate, roles: UserWithOrganization['role']): string {
  if (!roles || roles.length === 0) {
    return '-';
  }
  return roles.map((role) => roleLabel(translate, role)).join(', ');
}

function primaryRoleLabel(translate: RoleTranslate, roles: UserWithOrganization['role']): string {
  const primary = getPrimaryRole(roles) ?? '';
  return KNOWN_ROLES.includes(primary) ? translate(primary) : '-';
}

function formatFullName(user: UserWithOrganization): string {
  const parts = [user.first_name, user.last_name].filter(Boolean);
  return parts.join(' ').trim() || '-';
}

interface ProfileFieldProps {
  label: string;
  value: string;
  /** E-mail addresses, phone numbers and other left-to-right values. */
  isolate?: boolean;
  isPersonal?: boolean;
}

function ProfileField({ label, value, isolate = false, isPersonal }: ProfileFieldProps) {
  return (
    <div className="flex flex-col">
      <span className="text-sm font-medium text-gray-500">{label}</span>
      <span className="mt-1 text-base text-gray-900" data-ph-mask={isPersonal || undefined}>
        {isolate ? <bdi dir="ltr">{value}</bdi> : value}
      </span>
    </div>
  );
}

function LoadingState() {
  return (
    <div className="animate-pulse">
      <div className="mb-6 h-8 w-1/4 rounded bg-gray-200"></div>
      <div className="rounded-lg bg-white p-8 shadow">
        <div className="space-y-4">
          {[...Array(5)].map((_, index) => (
            <div key={index} className="h-12 rounded bg-gray-100"></div>
          ))}
        </div>
      </div>
    </div>
  );
}

function ProfileLoadError() {
  const translate = useTranslations('profile.page');
  return (
    <div className="rounded-lg bg-white p-8 text-center shadow">
      <p className="text-base text-gray-500">{translate('loadError')}</p>
    </div>
  );
}

interface ProfileDetailsProps {
  user: UserWithOrganization;
}

function ProfileDetails({ user }: ProfileDetailsProps) {
  const translate = useTranslations('profile.page');
  const translateRole = useTranslations('profile.roles');
  return (
    <div className="rounded-lg bg-white p-8 shadow">
      <SectionTitle title={translate('personalDetails')} />
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        <ProfileField isPersonal label={translate('name')} value={formatFullName(user)} />
        <ProfileField isPersonal label={translate('email')} value={user.email || '-'} isolate />
        <ProfileField isPersonal label={translate('mobile')} value={user.mobile || '-'} isolate />
        <ProfileField
          label={translate('primaryRole')}
          value={primaryRoleLabel(translateRole, user.role)}
        />
        <ProfileField label={translate('allRoles')} value={formatRoles(translateRole, user.role)} />
        <ProfileField
          label={translate('organization')}
          value={user.organization?.company_name || '-'}
        />
      </div>
    </div>
  );
}

function passwordContextOf(user: UserWithOrganization): PasswordContext {
  return {
    email: user.email,
    firstName: user.first_name,
    lastName: user.last_name,
    organizationNames: user.organization?.company_name ? [user.organization.company_name] : [],
  };
}

function AccountSecurity({ user }: { user: UserWithOrganization }) {
  return (
    <div className="mt-6 space-y-6">
      <LanguagePreferenceSection />
      <ChangePasswordSection context={passwordContextOf(user)} />
      <ChangeEmailSection currentEmail={user.email ?? null} />
      <TwoFactorSection />
      <SignOutEverywhereSection />
    </div>
  );
}

function renderProfileBody(loading: boolean, user: UserWithOrganization | null | undefined) {
  if (loading) {
    return <LoadingState />;
  }
  if (!user) {
    return <ProfileLoadError />;
  }
  return (
    <>
      <ProfileDetails user={user} />
      <AccountSecurity user={user} />
    </>
  );
}

export default function OrganisatorProfielPage() {
  const translate = useTranslations('profile.page');
  const { data: user, isPending: loading } = useCurrentUser();

  useDashboardGuard();

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader currentPage="profiel" />
      <PageContainer>
        <PageTitle title={translate('title')} />
        {renderProfileBody(loading, user)}
      </PageContainer>
    </div>
  );
}
