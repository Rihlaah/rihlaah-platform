'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';

import { organisatorService, userService } from '@/lib/database';
import { supabase } from '@/lib/supabase/client';
import OrganisatorHeader from '@/components/layout/OrganisatorHeader';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import SectionTitle from '@/components/layout/SectionTitle';

import type { Organisator, UserWithOrganisatie } from '@/lib/types';

interface OrganisatorFormData {
  voornaam: string;
  achternaam: string;
  email: string;
  mobiel: string;
  status: 'actief' | 'inactief' | 'pending';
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

export default function EditOrganisatorPage() {
  const router = useRouter();
  const params = useParams();
  const organisatorId = params.organisatorId as string;

  const [_user, setUser] = useState<UserWithOrganisatie | null>(null);
  const [organisator, setOrganisator] = useState<Organisator | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pageError, setPageError] = useState('');
  const [success, setSuccess] = useState('');

  const [formData, setFormData] = useState<OrganisatorFormData>({
    voornaam: '',
    achternaam: '',
    email: '',
    mobiel: '',
    status: 'actief',
  });

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setPageError('');

      const {
        data: { user: authUser },
      } = await supabase.auth.getUser();
      if (!authUser) {
        router.push('/login');
        return;
      }

      const userData = await userService.getById(authUser.id);
      if (!userData) {
        setPageError('Gebruiker niet gevonden');
        return;
      }

      setUser(userData as UserWithOrganisatie);

      const organisatorData = await organisatorService.getById(organisatorId);
      if (!organisatorData) {
        setPageError('Organisator niet gevonden');
        return;
      }

      if (organisatorData.organisatie_id !== userData.organisatie_id) {
        setPageError('Je hebt geen toegang tot deze organisator');
        return;
      }

      setOrganisator(organisatorData);
      setFormData({
        voornaam: organisatorData.voornaam,
        achternaam: organisatorData.achternaam,
        email: organisatorData.email,
        mobiel: organisatorData.mobiel,
        status: organisatorData.status as 'actief' | 'inactief' | 'pending',
      });
    } catch (err: unknown) {
      console.error('Error loading data:', err);
      setPageError('Er is een fout opgetreden bij het laden van de gegevens');
    } finally {
      setLoading(false);
    }
  }, [organisatorId, router]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleInputChange = (field: string, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      setPageError('');
      setSuccess('');

      if (!organisator) {
        return;
      }

      await organisatorService.update(organisator.id, formData);
      setSuccess('Organisator succesvol bijgewerkt');
      router.push('/dashboard/organisator/mijn-organisatie?reload=' + Date.now());
    } catch (err: unknown) {
      console.error('Error saving organisator:', err);
      setPageError(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!organisator) {
      return;
    }

    const confirmed = window.confirm(
      `Weet je zeker dat je ${organisator.voornaam} ${organisator.achternaam} wilt verwijderen? Deze actie kan niet ongedaan worden gemaakt.`,
    );

    if (!confirmed) {
      return;
    }

    try {
      setSaving(true);
      setPageError('');

      const response = await fetch(`/api/organisatoren/${organisator.id}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        const errorData = (await response.json()) as { error?: string };
        throw new Error(errorData.error ?? 'Failed to delete organisator');
      }

      setSuccess('Organisator succesvol verwijderd');
      router.push('/dashboard/organisator/mijn-organisatie?reload=' + Date.now());
    } catch (err: unknown) {
      console.error('Error deleting organisator:', err);
      setPageError('Er is een fout opgetreden bij het verwijderen van de organisator');
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    router.push('/dashboard/organisator/mijn-organisatie');
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader />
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

  if (pageError && !organisator) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader />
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
      <OrganisatorHeader />

      <PageContainer className="max-w-4xl">
        <PageTitle title="Organisator bewerken" className="mb-8" />

        <div className="rounded-lg bg-white p-8 shadow">
          <SectionTitle title="Gegevens" className="mb-6" />

          {pageError && (
            <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4">
              <p className="text-red-600">{pageError}</p>
            </div>
          )}

          {success && (
            <div className="mb-6 rounded-lg border border-green-200 bg-green-50 p-4">
              <p className="text-green-600">{success}</p>
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700">Voornaam</label>
              <input
                type="text"
                value={formData.voornaam}
                onChange={(e) => handleInputChange('voornaam', e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                disabled={saving}
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700">Achternaam</label>
              <input
                type="text"
                value={formData.achternaam}
                onChange={(e) => handleInputChange('achternaam', e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                disabled={saving}
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700">E-mail adres</label>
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
                value={formData.mobiel}
                onChange={(e) => handleInputChange('mobiel', e.target.value)}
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
                <option value="actief">Actief</option>
                <option value="inactief">Inactief</option>
                <option value="pending">Pending</option>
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
                {saving ? 'Opslaan...' : 'Opslaan'}
              </button>
            </div>
          </div>
        </div>
      </PageContainer>
    </div>
  );
}
