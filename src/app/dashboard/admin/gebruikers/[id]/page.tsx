'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';

import { hasRole } from '@/lib/helpers/role-utils';
import DataField from '@/components/forms/DataField';
import AdminHeader from '@/components/layout/AdminHeader';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import SectionTitle from '@/components/layout/SectionTitle';
import ConfirmationModal from '@/components/modals/ConfirmationModal';
import {
  useAdminUser,
  useDeleteAdminUser,
  useUpdateAdminUser,
  useUserGroupGuide,
  useUserGuideTrips,
} from '@/hooks/queries/useAdmin';

import type { UserWithOrganization } from '@/lib/types';

interface CreatedByUserWithRole {
  id: string;
  first_name?: string;
  last_name?: string;
  role?: string[] | string;
}

type UserStatus = 'active' | 'inactive' | 'pending';

function formatDate(dateString: string): string {
  return new Date(dateString).toLocaleDateString('nl-NL', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getStatusColor(status: string): string {
  const statusClasses: Record<string, string> = {
    active: 'bg-green-100 text-green-800',
    inactive: 'bg-red-100 text-red-800',
    pending: 'bg-yellow-100 text-yellow-800',
  };

  return statusClasses[status] || 'bg-gray-100 text-gray-800';
}

function getCreatedByDisplayName(user: UserWithOrganization): string {
  if (!user.created_by_user) {
    return 'Systeem';
  }

  const createdBy = user.created_by_user as CreatedByUserWithRole;
  let roles: string[] | undefined;
  if (Array.isArray(createdBy.role)) {
    roles = createdBy.role;
  } else if (createdBy.role) {
    roles = [createdBy.role];
  }
  if (roles && hasRole(roles, 'admin')) {
    return 'Systeem admin';
  }

  const name = `${createdBy.first_name || ''} ${createdBy.last_name || ''}`.trim();
  return name || 'Onbekend';
}

function GebruikerLoadingSkeleton() {
  return (
    <div className="min-h-screen bg-gray-50">
      <AdminHeader currentPage="gebruiker-profiel" />
      <PageContainer>
        <div className="animate-pulse">
          <div className="mb-8 h-8 w-48 rounded bg-gray-200"></div>
          <div className="space-y-8">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
                <div className="mb-4 h-6 w-32 rounded bg-gray-200"></div>
                <div className="space-y-3">
                  <div className="h-4 w-full rounded bg-gray-200"></div>
                  <div className="h-4 w-3/4 rounded bg-gray-200"></div>
                  <div className="h-4 w-1/2 rounded bg-gray-200"></div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </PageContainer>
    </div>
  );
}

function GebruikerNotFound({ onBack }: { onBack: () => void }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50">
      <div className="text-center">
        <h1 className="mb-4 text-2xl font-bold text-gray-900">Gebruiker niet gevonden</h1>
        <button
          onClick={onBack}
          className="rounded-lg bg-yellow-400 px-4 py-2 text-white transition-colors hover:bg-yellow-500"
        >
          Terug naar gebruikers
        </button>
      </div>
    </div>
  );
}

interface PersonalInfoFormData {
  first_name: string;
  last_name: string;
  email: string;
  status: UserStatus;
}

function PersonalInfoEditForm({
  formData,
  setFormData,
  saving,
  onSave,
  onCancel,
}: {
  formData: PersonalInfoFormData;
  setFormData: (data: PersonalInfoFormData) => void;
  saving: boolean;
  onSave: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Voornaam</label>
          <input
            type="text"
            value={formData.first_name}
            onChange={(e) => setFormData({ ...formData, first_name: e.target.value })}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Achternaam</label>
          <input
            type="text"
            value={formData.last_name}
            onChange={(e) => setFormData({ ...formData, last_name: e.target.value })}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
          />
        </div>
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium text-gray-700">E-mailadres</label>
        <input
          type="email"
          value={formData.email}
          onChange={(e) => setFormData({ ...formData, email: e.target.value })}
          className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
        />
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium text-gray-700">Status</label>
        <select
          value={formData.status}
          onChange={(e) =>
            setFormData({
              ...formData,
              status: e.target.value as UserStatus,
            })
          }
          className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
        >
          <option value="active">Actief</option>
          <option value="inactive">Inactief</option>
          <option value="pending">In behandeling</option>
        </select>
      </div>
      <div className="flex space-x-3">
        <button
          onClick={onSave}
          disabled={saving}
          className="rounded-lg bg-yellow-400 px-4 py-2 text-white transition-colors hover:bg-yellow-500 disabled:opacity-50"
        >
          {saving ? 'Opslaan...' : 'Opslaan'}
        </button>
        <button
          onClick={onCancel}
          className="rounded-lg bg-gray-300 px-4 py-2 text-gray-700 transition-colors hover:bg-gray-400"
        >
          Annuleren
        </button>
      </div>
    </div>
  );
}

function PersonalInfoViewFields({ user }: { user: UserWithOrganization }) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <DataField label="Voornaam" value={user.first_name || '-'} />
        <DataField label="Achternaam" value={user.last_name || '-'} />
      </div>
      <DataField label="E-mailadres" value={user.email} />
      <div>
        <label className="mb-1 block text-sm font-medium text-gray-500">Status</label>
        <span
          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${getStatusColor(user.status)}`}
        >
          {user.status}
        </span>
      </div>
    </div>
  );
}

function SystemInfoSection({ user }: { user: UserWithOrganization }) {
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
      <SectionTitle title="Systeemgegevens" />
      <div className="space-y-4">
        <DataField label="Aanmaakdatum" value={formatDate(user.created_at)} />
        <DataField label="Aangemaakt door" value={getCreatedByDisplayName(user)} />
        <DataField
          label="Laatste activiteit"
          value={user.last_login ? formatDate(user.last_login) : 'Nog nooit ingelogd'}
        />
      </div>
    </div>
  );
}

function OrganizationSection({
  user,
  onNavigate,
}: {
  user: UserWithOrganization;
  onNavigate: (path: string) => void;
}) {
  if (!hasRole(user.role, 'organizer')) {
    return null;
  }

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
      <SectionTitle title="Organisatiegegevens" />
      <div className="space-y-4">
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-500">Organisatie</label>
          {user.organization?.company_name ? (
            <button
              onClick={() => onNavigate(`/dashboard/admin/organisaties/${user.organization?.id}`)}
              className="font-medium text-yellow-400 transition-colors hover:text-yellow-600"
            >
              {user.organization.company_name}
            </button>
          ) : (
            <p className="text-gray-900">Nog niet gekoppeld</p>
          )}
        </div>
      </div>
    </div>
  );
}

function GuideTripsInfo({ guideTrips }: { guideTrips: string[] }) {
  return (
    <div>
      <label className="mb-1 block text-sm font-medium text-gray-500">Reizen</label>
      {guideTrips.length > 0 ? (
        <ul className="space-y-1">
          {guideTrips.map((trip, index) => (
            <li key={index} className="text-gray-900">
              {trip}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-gray-900">Geen actieve reizen</p>
      )}
    </div>
  );
}

function PilgrimGroupInfo({
  groupName,
  guideName,
}: {
  groupName: string | null;
  guideName: string | null;
}) {
  return (
    <>
      <div>
        <label className="mb-1 block text-sm font-medium text-gray-500">Groep</label>
        <p className="text-gray-900">{groupName || 'Nog niet gekoppeld'}</p>
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium text-gray-500">Begeleider</label>
        <p className="text-gray-900">{guideName || 'Nog niet toegekend'}</p>
      </div>
    </>
  );
}

function TravelInfoSection({
  user,
  guideTrips,
  groupName,
  guideName,
}: {
  user: UserWithOrganization;
  guideTrips: string[];
  groupName: string | null;
  guideName: string | null;
}) {
  if (hasRole(user.role, 'admin') || hasRole(user.role, 'organizer')) {
    return null;
  }

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
      <SectionTitle title="Reisgegevens" />
      <div className="space-y-4">
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-500">Reisbureau</label>
          <p className="text-gray-900">{user.organization?.company_name || 'Nog niet gekoppeld'}</p>
        </div>
        {hasRole(user.role, 'guide') ? (
          <GuideTripsInfo guideTrips={guideTrips} />
        ) : (
          <PilgrimGroupInfo groupName={groupName} guideName={guideName} />
        )}
      </div>
    </div>
  );
}

function ActionsSection({ onDelete, deleting }: { onDelete: () => void; deleting: boolean }) {
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
      <SectionTitle title="Acties" />
      <div className="flex flex-wrap gap-3">
        <button className="rounded-lg bg-yellow-400 px-4 py-2 text-white transition-colors hover:bg-yellow-500">
          Uitnodiging versturen
        </button>
        <button className="rounded-lg bg-yellow-400 px-4 py-2 text-white transition-colors hover:bg-yellow-500">
          Wachtwoord resetten
        </button>
        <button
          onClick={onDelete}
          disabled={deleting}
          className="rounded-lg bg-red-500 px-4 py-2 text-white transition-colors hover:bg-red-600 disabled:opacity-50"
        >
          {deleting ? 'Verwijderen...' : 'Verwijder'}
        </button>
      </div>
    </div>
  );
}

function getDeleteConfirmMessage(user: UserWithOrganization): string {
  const prefix = hasRole(user.role, 'admin') ? 'deze admin' : 'deze gebruiker';
  return `Weet je zeker dat je ${prefix} wilt verwijderen? Deze actie kan niet ongedaan worden gemaakt. Typ 'verwijder' om te bevestigen.`;
}

/** Whether the profile's pilgrim/guide travel sections should be shown. */
function getUserRoleFlags(user: UserWithOrganization | undefined) {
  return {
    isPilgrim: !!user && hasRole(user.role, 'pilgrim'),
    isGuide: !!user && hasRole(user.role, 'guide'),
  };
}

/** Derives the group/guide display names from the raw query response shape. */
function deriveGroupGuideNames(groupGuideData: unknown) {
  const result = groupGuideData as
    | { groupName?: string | null; guideName?: string | null }
    | undefined;

  return {
    groupName: result?.groupName ?? null,
    guideName: result?.guideName ?? null,
  };
}

/** Normalizes the guide-trips query response into a plain string array. */
function deriveGuideTrips(guideTripsData: unknown): string[] {
  if (Array.isArray(guideTripsData)) {
    return guideTripsData as string[];
  }

  return (guideTripsData as { trips?: string[] } | undefined)?.trips ?? [];
}

export default function GebruikerProfielPage() {
  const router = useRouter();
  const params = useParams();
  const userId = params.id as string;

  const { data: user, isPending: loading } = useAdminUser(userId);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [formData, setFormData] = useState<PersonalInfoFormData>({
    first_name: '',
    last_name: '',
    email: '',
    status: 'active',
  });

  const { isPilgrim, isGuide } = getUserRoleFlags(user);
  const { data: groupGuideData } = useUserGroupGuide(isPilgrim ? userId : null);
  const { data: guideTripsData } = useUserGuideTrips(isGuide ? userId : null);

  const { groupName, guideName } = deriveGroupGuideNames(groupGuideData);
  const guideTrips = deriveGuideTrips(guideTripsData);

  const updateAdminUserMutation = useUpdateAdminUser();
  const deleteAdminUserMutation = useDeleteAdminUser();

  useEffect(() => {
    if (user && !editing) {
      setFormData({
        first_name: user.first_name || '',
        last_name: user.last_name || '',
        email: user.email,
        status: user.status,
      });
    }
  }, [user, editing]);

  const handleSave = async () => {
    if (!user) {
      return;
    }

    try {
      setError(null);
      await updateAdminUserMutation.mutateAsync({ userId: user.id, formData });
      setEditing(false);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Er is een fout opgetreden bij het opslaan van de gebruiker.',
      );
    }
  };
  const saving = updateAdminUserMutation.isPending;

  const handleCancel = () => {
    if (user) {
      setFormData({
        first_name: user.first_name || '',
        last_name: user.last_name || '',
        email: user.email,
        status: user.status,
      });
    }
    setEditing(false);
  };

  const handleDeleteConfirm = async () => {
    if (!user) {
      return;
    }

    setShowDeleteModal(false);
    setError(null);

    try {
      const result = (await deleteAdminUserMutation.mutateAsync(user.id)) as {
        warning?: string;
        details?: string;
      };

      if (result.warning) {
        setError(
          `Gebruiker verwijderd, maar auth user kon niet worden verwijderd: ${result.details}`,
        );
        return;
      }

      router.push('/dashboard/admin/gebruikers');
    } catch (err: unknown) {
      setError(
        `Er is een fout opgetreden bij het verwijderen van de gebruiker: ${err instanceof Error ? err.message : 'Onbekende fout'}`,
      );
    }
  };
  const deleting = deleteAdminUserMutation.isPending;

  if (loading) {
    return <GebruikerLoadingSkeleton />;
  }

  if (!user) {
    return <GebruikerNotFound onBack={() => router.push('/dashboard/admin/gebruikers')} />;
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <AdminHeader currentPage="gebruiker-profiel" />

      <PageContainer>
        <PageTitle title="Gebruikerprofiel" />

        {error && (
          <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-red-700">
            {error}
          </div>
        )}

        <div className="space-y-8">
          {/* Persoonsgegevens */}
          <div className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
            <div className="mb-6 flex items-center justify-between">
              <SectionTitle title="Persoonsgegevens" className="mb-0" />
              {!editing && (
                <button
                  onClick={() => setEditing(true)}
                  className="text-sm font-medium text-yellow-400 hover:text-yellow-600"
                >
                  Bewerken
                </button>
              )}
            </div>

            {editing ? (
              <PersonalInfoEditForm
                formData={formData}
                setFormData={setFormData}
                saving={saving}
                onSave={handleSave}
                onCancel={handleCancel}
              />
            ) : (
              <PersonalInfoViewFields user={user} />
            )}
          </div>

          <SystemInfoSection user={user} />
          <OrganizationSection user={user} onNavigate={(path) => router.push(path)} />
          <TravelInfoSection
            user={user}
            guideTrips={guideTrips}
            groupName={groupName}
            guideName={guideName}
          />
          <ActionsSection onDelete={() => setShowDeleteModal(true)} deleting={deleting} />
        </div>

        <ConfirmationModal
          isOpen={showDeleteModal}
          title="Gebruiker Verwijderen"
          message={getDeleteConfirmMessage(user)}
          confirmButtonText="Verwijderen"
          cancelButtonText="Annuleren"
          requireTextInput={true}
          confirmationText="verwijder"
          onConfirm={handleDeleteConfirm}
          onCancel={() => setShowDeleteModal(false)}
          isLoading={deleting}
        />
      </PageContainer>
    </div>
  );
}
