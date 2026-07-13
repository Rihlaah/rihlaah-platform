'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

import { userService } from '@/lib/database';
import { getPrimaryRole } from '@/lib/helpers/role-utils';
import { getCurrentOrganizationId } from '@/lib/storage/organization-storage';
import { supabase } from '@/lib/supabase/client';
import OrganizerHeader from '@/components/layout/OrganizerHeader';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import SectionTitle from '@/components/layout/SectionTitle';

import type { UserWithOrganization } from '@/lib/types';

const ROLE_LABELS: Record<string, string> = {
  admin: 'Beheerder',
  organizer: 'Organisator',
  guide: 'Begeleider',
  pilgrim: 'Pelgrim',
};

function formatRoles(roles: UserWithOrganization['role']): string {
  if (!roles || roles.length === 0) {
    return '-';
  }
  return roles.map((role) => ROLE_LABELS[role] ?? role).join(', ');
}

function formatFullName(user: UserWithOrganization): string {
  const parts = [user.first_name, user.last_name].filter(Boolean);
  return parts.join(' ').trim() || '-';
}

interface ProfileFieldProps {
  label: string;
  value: string;
}

function ProfileField({ label, value }: ProfileFieldProps) {
  return (
    <div className="flex flex-col">
      <span className="text-sm font-medium text-gray-500">{label}</span>
      <span className="mt-1 text-base text-gray-900">{value}</span>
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
  return (
    <div className="rounded-lg bg-white p-8 text-center shadow">
      <p className="text-base text-gray-500">Profielgegevens konden niet worden geladen.</p>
    </div>
  );
}

interface ProfileDetailsProps {
  user: UserWithOrganization;
}

function ProfileDetails({ user }: ProfileDetailsProps) {
  return (
    <div className="rounded-lg bg-white p-8 shadow">
      <SectionTitle title="Persoonsgegevens" />
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        <ProfileField label="Naam" value={formatFullName(user)} />
        <ProfileField label="E-mailadres" value={user.email || '-'} />
        <ProfileField label="Mobiel" value={user.mobile || '-'} />
        <ProfileField
          label="Primaire rol"
          value={ROLE_LABELS[getPrimaryRole(user.role) ?? ''] ?? '-'}
        />
        <ProfileField label="Alle rollen" value={formatRoles(user.role)} />
        <ProfileField label="Organisatie" value={user.organization?.company_name || '-'} />
      </div>
    </div>
  );
}

function renderProfileBody(loading: boolean, user: UserWithOrganization | null) {
  if (loading) {
    return <LoadingState />;
  }
  if (!user) {
    return <ProfileLoadError />;
  }
  return <ProfileDetails user={user} />;
}

export default function OrganisatorProfielPage() {
  const router = useRouter();
  const [user, setUser] = useState<UserWithOrganization | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      const {
        data: { user: authUser },
      } = await supabase.auth.getUser();
      if (!authUser) {
        router.push('/login');
        return;
      }
      const dbUser = await userService.getById(authUser.id, getCurrentOrganizationId());
      if (!active) {
        return;
      }
      setUser(dbUser);
      setLoading(false);
    })().catch((err) => {
      console.error('Error loading profile:', err);
      if (active) {
        setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [router]);

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader currentPage="profiel" />
      <PageContainer>
        <PageTitle title="Mijn profiel" />
        {renderProfileBody(loading, user)}
      </PageContainer>
    </div>
  );
}
