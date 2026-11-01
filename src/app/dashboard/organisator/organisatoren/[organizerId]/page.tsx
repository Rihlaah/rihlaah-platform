'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';

import OrganizerHeader from '@/components/layout/OrganizerHeader';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import SectionTitle from '@/components/layout/SectionTitle';
import { useCurrentUser } from '@/hooks/queries/useCurrentUser';
import {
  DeleteRefusedError,
  useDeleteOrganizer,
  useOrganizer,
  useUpdateOrganizer,
} from '@/hooks/queries/useOrganizations';
import { useDashboardGuard } from '@/hooks/useDashboardGuard';

import type { Organizer, UserWithOrganization } from '@/lib/types';

interface OrganizerFormData {
  first_name: string;
  last_name: string;
  email: string;
  mobile: string;
  status: 'active' | 'inactive' | 'pending';
}

function extractErrorMessage(err: unknown): string {
  if (err instanceof Error) {
    return err.message;
  }
  if (typeof err === 'string') {
    return err;
  }
  if (err && typeof err === 'object' && 'message' in err) {
    return String((err as Record<string, unknown>).message);
  }
  return 'Er is een fout opgetreden bij het opslaan van de organisator';
}

function resolveLoadError(
  organizer: Organizer | null | undefined,
  organizerIsError: boolean,
  user: UserWithOrganization | null | undefined,
): string {
  if (organizerIsError) {
    return 'Er is een fout opgetreden bij het laden van de gegevens';
  }
  if (!organizer) {
    return 'Organisator niet gevonden';
  }
  if (user && organizer.organization_id !== user.organization_id) {
    return 'Je hebt geen toegang tot deze organisator';
  }
  return '';
}

// --- Derived-state helpers (kept outside the component to stay out of its
// own complexity budget — see .claude/rules/clean-code.md) ---

function computeIsLoading(userPending: boolean, organizerPending: boolean): boolean {
  return userPending || organizerPending;
}

function computeIsSaving(updating: boolean, deleting: boolean): boolean {
  return updating || deleting;
}

interface PageErrorParams {
  loading: boolean;
  organizer: Organizer | null | undefined;
  organizerIsError: boolean;
  user: UserWithOrganization | null | undefined;
  actionError: string;
}

function resolvePageError({
  loading,
  organizer,
  organizerIsError,
  user,
  actionError,
}: PageErrorParams): string {
  if (loading) {
    return '';
  }
  return resolveLoadError(organizer, organizerIsError, user) || actionError;
}

function shouldBlockOnLoadError(
  pageError: string,
  organizer: Organizer | null | undefined,
): boolean {
  return !!pageError && !organizer;
}

function resolveSaveButtonLabel(saving: boolean): string {
  return saving ? 'Opslaan...' : 'Opslaan';
}

function ErrorBanner({ message }: { message: string }) {
  if (!message) {
    return null;
  }
  return (
    <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4">
      <p className="text-red-600">{message}</p>
    </div>
  );
}

function SuccessBanner({ message }: { message: string }) {
  if (!message) {
    return null;
  }
  return (
    <div className="mb-6 rounded-lg border border-green-200 bg-green-50 p-4">
      <p className="text-green-600">{message}</p>
    </div>
  );
}

export default function EditOrganizerPage() {
  const router = useRouter();
  const params = useParams();
  const organizerId = params.organizerId as string;

  const { data: user, isPending: userPending } = useCurrentUser();
  const {
    data: organizer,
    isPending: organizerPending,
    isError: organizerIsError,
  } = useOrganizer(organizerId);
  const updateOrganizerMutation = useUpdateOrganizer();
  const deleteOrganizerMutation = useDeleteOrganizer();

  const loading = computeIsLoading(userPending, organizerPending);
  const saving = computeIsSaving(
    updateOrganizerMutation.isPending,
    deleteOrganizerMutation.isPending,
  );

  const [actionError, setActionError] = useState('');
  const [success, setSuccess] = useState('');

  const [formData, setFormData] = useState<OrganizerFormData>({
    first_name: '',
    last_name: '',
    email: '',
    mobile: '',
    status: 'active',
  });

  useDashboardGuard();

  useEffect(() => {
    if (organizer) {
      setFormData({
        first_name: organizer.first_name,
        last_name: organizer.last_name,
        email: organizer.email,
        mobile: organizer.mobile,
        status: organizer.status as 'active' | 'inactive' | 'pending',
      });
    }
  }, [organizer]);

  const pageError = resolvePageError({ loading, organizer, organizerIsError, user, actionError });

  const handleInputChange = (field: string, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleSave = async () => {
    if (!organizer) {
      return;
    }

    setActionError('');
    setSuccess('');

    try {
      await updateOrganizerMutation.mutateAsync({
        organizerId: organizer.id,
        organizationId: organizer.organization_id,
        formData,
      });
      setSuccess('Organisator succesvol bijgewerkt');
      router.push('/dashboard/organisator/mijn-organisatie?reload=' + Date.now());
    } catch (err: unknown) {
      setActionError(extractErrorMessage(err));
    }
  };

  const handleDelete = async () => {
    if (!organizer) {
      return;
    }

    const confirmed = window.confirm(
      `Weet je zeker dat je ${organizer.first_name} ${organizer.last_name} wilt verwijderen? Deze actie kan niet ongedaan worden gemaakt.`,
    );

    if (!confirmed) {
      return;
    }

    setActionError('');

    try {
      await deleteOrganizerMutation.mutateAsync({
        organizerId: organizer.id,
        organizationId: organizer.organization_id,
      });
      setSuccess('Organisator succesvol verwijderd');
      router.push('/dashboard/organisator/mijn-organisatie?reload=' + Date.now());
    } catch (err: unknown) {
      setActionError(
        err instanceof DeleteRefusedError
          ? err.message
          : 'Er is een fout opgetreden bij het verwijderen van de organisator',
      );
    }
  };

  const handleCancel = () => {
    router.push('/dashboard/organisator/mijn-organisatie');
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganizerHeader />
        <div className="mx-auto max-w-4xl px-4 py-8">
          <div className="rounded-lg bg-white p-8 shadow">
            <div className="animate-pulse">
              <div className="mb-6 h-8 w-1/3 rounded bg-gray-200"></div>
              <div className="space-y-4">
                <div className="h-4 w-1/4 rounded bg-gray-200"></div>
                <div className="h-10 rounded bg-gray-200"></div>
                <div className="h-4 w-1/4 rounded bg-gray-200"></div>
                <div className="h-10 rounded bg-gray-200"></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (shouldBlockOnLoadError(pageError, organizer)) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganizerHeader />
        <PageContainer className="max-w-4xl">
          <div className="rounded-lg bg-white p-8 shadow">
            <div className="text-center">
              <PageTitle title="Fout" />
              <p className="mb-6 text-red-600">{pageError}</p>
              <button
                type="button"
                onClick={() => router.push('/dashboard/organisator/mijn-organisatie')}
                className="rounded-lg bg-yellow-400 px-6 py-2 text-gray-800 transition-colors hover:bg-yellow-500"
              >
                Terug naar Mijn Organisatie
              </button>
            </div>
          </div>
        </PageContainer>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader />

      <PageContainer className="max-w-4xl">
        <PageTitle title="Organisator bewerken" className="mb-8" />

        <div className="rounded-lg bg-white p-8 shadow">
          <SectionTitle title="Gegevens" className="mb-6" />

          <ErrorBanner message={pageError} />

          <SuccessBanner message={success} />

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700">Voornaam</label>
              <input
                type="text"
                value={formData.first_name}
                onChange={(e) => handleInputChange('first_name', e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                disabled={saving}
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700">Achternaam</label>
              <input
                type="text"
                value={formData.last_name}
                onChange={(e) => handleInputChange('last_name', e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                disabled={saving}
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700">E-mailadres</label>
              <input
                type="email"
                value={formData.email}
                onChange={(e) => handleInputChange('email', e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                disabled={saving}
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700">Mobiel</label>
              <input
                type="tel"
                value={formData.mobile}
                onChange={(e) => handleInputChange('mobile', e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                disabled={saving}
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700">Status</label>
              <select
                value={formData.status}
                onChange={(e) => handleInputChange('status', e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                disabled={saving}
              >
                <option value="active">Actief</option>
                <option value="inactive">Inactief</option>
                <option value="pending">In behandeling</option>
              </select>
            </div>
          </div>

          <div className="mt-8 flex items-center justify-between">
            <button
              type="button"
              onClick={handleDelete}
              disabled={saving}
              className="rounded-lg bg-red-600 px-6 py-2 text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Verwijder
            </button>

            <div className="flex space-x-4">
              <button
                type="button"
                onClick={handleCancel}
                disabled={saving}
                className="rounded-lg border border-yellow-400 bg-white px-6 py-2 text-yellow-400 transition-colors hover:bg-yellow-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Annuleer
              </button>

              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="rounded-lg bg-yellow-400 px-6 py-2 text-gray-800 transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {resolveSaveButtonLabel(saving)}
              </button>
            </div>
          </div>
        </div>
      </PageContainer>
    </div>
  );
}
