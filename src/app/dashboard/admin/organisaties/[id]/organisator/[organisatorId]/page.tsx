'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';

import { organizerService } from '@/lib/database';
import { supabase } from '@/lib/supabase/client';
import AdminHeader from '@/components/layout/AdminHeader';
import Logo from '@/components/layout/Logo';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import SectionTitle from '@/components/layout/SectionTitle';

import type { Organizer, OrganizerFormData } from '@/lib/types';
import type { User } from '@supabase/supabase-js';

export default function EditOrganizerPage() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [organizer, setOrganizer] = useState<Organizer | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [formData, setFormData] = useState<OrganizerFormData>({
    first_name: '',
    last_name: '',
    email: '',
    mobile: '',
    status: 'active',
  });

  const router = useRouter();
  const params = useParams();
  const [organizationId, setOrganizationId] = useState<string>('');
  const [organizerId, setOrganizerId] = useState<string>('');

  useEffect(() => {
    const loadParams = async () => {
      const resolvedParams = await params;
      setOrganizationId(resolvedParams.id as string);
      setOrganizerId(resolvedParams.organizerId as string);
    };
    loadParams();
  }, [params]);

  useEffect(() => {
    const getUser = async () => {
      const {
        data: { user: authUser },
      } = await supabase.auth.getUser();
      setUser(authUser);
      setLoading(false);

      if (!authUser) {
        router.push('/login');
      }
    };

    getUser();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || !session) {
        router.push('/login');
      } else {
        setUser(session.user);
      }
    });

    return () => subscription.unsubscribe();
  }, [router]);

  useEffect(() => {
    const loadOrganizer = async () => {
      if (!organizerId) {
        return;
      }

      try {
        setLoading(true);

        const organizerData = await organizerService.getById(organizerId);

        if (organizerData) {
          setOrganizer(organizerData);
          setFormData({
            first_name: organizerData.first_name,
            last_name: organizerData.last_name,
            email: organizerData.email,
            mobile: organizerData.mobile || '',
            status: organizerData.status,
          });
        } else {
          setError('Organisator niet gevonden');
        }
      } catch (err: unknown) {
        console.error('Error loading organizer:', err);
        setError(
          err instanceof Error
            ? err.message
            : 'Er is een fout opgetreden bij het laden van de gegevens.',
        );
      } finally {
        setLoading(false);
      }
    };

    if (user) {
      loadOrganizer();
    }
  }, [user, organizerId]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSave = async () => {
    if (!organizer) {
      return;
    }

    try {
      setSaving(true);
      setError('');

      await organizerService.update(organizer.id, formData);

      router.push(`/dashboard/admin/organisaties/${organizationId}`);
    } catch (err: unknown) {
      console.error('Error saving organizer:', err);

      if (err instanceof Error && err.message.includes('subscription_plan')) {
        setError(err.message);
      } else {
        setError(
          `Er is een fout opgetreden bij het opslaan: ${err instanceof Error ? err.message : 'Onbekende fout'}`,
        );
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!organizer) {
      return;
    }

    if (!confirm('Weet je zeker dat je deze organisator wilt verwijderen?')) {
      return;
    }

    try {
      setSaving(true);
      setError('');

      const response = await fetch(`/api/organisatoren/${organizer.id}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to delete organizer');
      }

      await response.json();

      router.push(`/dashboard/admin/organisaties/${organizationId}`);
    } catch (err: unknown) {
      console.error('Error deleting organizer:', err);
      setError(
        `Er is een fout opgetreden bij het verwijderen: ${err instanceof Error ? err.message : 'Onbekende fout'}`,
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50">
        <div className="text-center">
          <Logo size="2xl" showTagline={true} className="mb-4" />
          <p className="text-gray-500">Laden...</p>
        </div>
      </div>
    );
  }

  if (!organizer) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50">
        <div className="text-center">
          <PageTitle title="Organisator niet gevonden" />
          <button
            onClick={() => router.push(`/dashboard/admin/organisaties/${organizationId}`)}
            className="rounded-md bg-yellow-400 px-4 py-2 text-white transition-colors hover:bg-yellow-500"
          >
            Terug naar organisatie
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <AdminHeader currentPage="organisator-profiel" />

      <PageContainer className="max-w-2xl">
        <div className="mb-8 text-center">
          <PageTitle title="Organisator bewerken" className="mb-0" />
        </div>

        <div className="rounded-lg border border-gray-200 bg-white p-8 shadow-sm">
          <SectionTitle title="Gegevens" className="mb-6" />

          {error && (
            <div className="mb-6 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700">Voornaam</label>
              <input
                type="text"
                name="first_name"
                value={formData.first_name}
                onChange={handleInputChange}
                className="w-full border-b border-gray-300 px-3 py-2 focus:border-yellow-400 focus:outline-none"
                placeholder="Voornaam"
              />
            </div>
            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700">Achternaam</label>
              <input
                type="text"
                name="last_name"
                value={formData.last_name}
                onChange={handleInputChange}
                className="w-full border-b border-gray-300 px-3 py-2 focus:border-yellow-400 focus:outline-none"
                placeholder="Achternaam"
              />
            </div>
            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700">E-mailadres</label>
              <input
                type="email"
                name="email"
                value={formData.email}
                onChange={handleInputChange}
                className="w-full border-b border-gray-300 px-3 py-2 focus:border-yellow-400 focus:outline-none"
                placeholder="E-mailadres"
              />
            </div>
            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700">Mobiel</label>
              <input
                type="tel"
                name="mobile"
                value={formData.mobile}
                onChange={handleInputChange}
                className="w-full border-b border-gray-300 px-3 py-2 focus:border-yellow-400 focus:outline-none"
                placeholder="Mobiel"
              />
            </div>
            <div className="md:col-span-2">
              <label className="mb-2 block text-sm font-medium text-gray-700">Status</label>
              <select
                name="status"
                value={formData.status}
                onChange={handleInputChange}
                className="w-full rounded-md border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400 focus:outline-none"
              >
                <option value="">Selecteer status</option>
                <option value="active">Actief</option>
                <option value="inactive">Inactief</option>
                <option value="pending">In behandeling</option>
              </select>
            </div>
          </div>

          <div className="mt-8 flex justify-between">
            <button
              onClick={handleDelete}
              disabled={saving}
              className="rounded-md bg-red-500 px-6 py-2 text-white transition-colors hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Verwijder
            </button>
            <div className="flex space-x-4">
              <button
                onClick={() => router.push(`/dashboard/admin/organisaties/${organizationId}`)}
                className="rounded-md border border-yellow-400 px-6 py-2 text-yellow-400 transition-colors hover:bg-yellow-50"
              >
                Annuleer
              </button>
              <button
                onClick={handleSave}
                disabled={saving}
                className="rounded-md bg-yellow-400 px-6 py-2 text-white transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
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
