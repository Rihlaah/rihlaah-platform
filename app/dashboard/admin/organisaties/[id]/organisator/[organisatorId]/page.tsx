'use client';

import { useEffect, useState } from 'react';
import { useParams,useRouter } from 'next/navigation';

import { organisatorService } from '@/lib/database';
import { supabase } from '@/lib/supabase/client';
import AdminHeader from '@/components/layout/AdminHeader';
import Logo from '@/components/layout/Logo';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import SectionTitle from '@/components/layout/SectionTitle';

import type { Organisator, OrganisatorFormData } from '@/lib/types';
import type { User } from '@supabase/supabase-js';

export default function EditOrganisatorPage() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [organisator, setOrganisator] = useState<Organisator | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [formData, setFormData] = useState<OrganisatorFormData>({
    voornaam: '',
    achternaam: '',
    email: '',
    mobiel: '',
    status: 'actief',
  });

  const router = useRouter();
  const params = useParams();
  const [organisatieId, setOrganisatieId] = useState<string>('');
  const [organisatorId, setOrganisatorId] = useState<string>('');

  // Load params
  useEffect(() => {
    const loadParams = async () => {
      const resolvedParams = await params;
      setOrganisatieId(resolvedParams.id as string);
      setOrganisatorId(resolvedParams.organisatorId as string);
    };
    loadParams();
  }, [params]);

  useEffect(() => {
    const getUser = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      setUser(user);
      setLoading(false);

      if (!user) {
        router.push('/login');
      }
    };

    getUser();

    // Listen for auth changes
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

  // Load organisator data
  useEffect(() => {
    const loadOrganisator = async () => {
      if (!organisatorId) {return;}

      try {
        setLoading(true);
        console.log('Loading organisator with ID:', organisatorId);

        // Get organisator by ID using the service
        const organisatorData = await organisatorService.getById(organisatorId);

        console.log('Organisator data:', organisatorData);

        if (organisatorData) {
          setOrganisator(organisatorData);
          setFormData({
            voornaam: organisatorData.voornaam,
            achternaam: organisatorData.achternaam,
            email: organisatorData.email,
            mobiel: organisatorData.mobiel || '',
            status: organisatorData.status,
          });
        } else {
          setError('Organisator niet gevonden');
        }
      } catch (error) {
        console.error('Error loading organisator:', error);
        setError(
          error instanceof Error
            ? error.message
            : 'Er is een fout opgetreden bij het laden van de gegevens.',
        );
      } finally {
        setLoading(false);
      }
    };

    if (user) {
      loadOrganisator();
    }
  }, [user, organisatorId]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSave = async () => {
    if (!organisator) {return;}

    try {
      setSaving(true);
      setError('');

      console.log('Starting save process...');
      console.log('Form data:', formData);

      // Update organisator
      const result = await organisatorService.update(organisator.id, formData);

      console.log('Save successful:', result);

      // Redirect back to organisatie profile
      router.push(`/dashboard/admin/organisaties/${organisatieId}`);
    } catch (error) {
      console.error('Error saving organisator:', error);
      console.error('Error details:', {
        message: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        error: error,
      });

      // Check if it's a limit error
      if (error instanceof Error && error.message.includes('abonnementsplan')) {
        setError(error.message);
      } else {
        setError(
          `Er is een fout opgetreden bij het opslaan: ${error instanceof Error ? error.message : 'Onbekende fout'}`,
        );
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!organisator) {return;}

    if (!confirm('Weet je zeker dat je deze organisator wilt verwijderen?')) {return;}

    try {
      setSaving(true);
      setError('');

      // Call API route to delete organisator (uses Supabase admin client)
      const response = await fetch(`/api/organisatoren/${organisator.id}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to delete organisator');
      }

      const result = await response.json();
      console.log('Organisator deleted successfully:', result);

      // Redirect back to organisatie profile
      router.push(`/dashboard/admin/organisaties/${organisatieId}`);
    } catch (error) {
      console.error('Error deleting organisator:', error);
      setError(
        `Er is een fout opgetreden bij het verwijderen: ${error instanceof Error ? error.message : 'Onbekende fout'}`,
      );
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    router.push(`/dashboard/admin/organisaties/${organisatieId}`);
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

  if (!organisator) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50">
        <div className="text-center">
          <PageTitle title="Organisator niet gevonden" />
          <button
            onClick={() => router.push(`/dashboard/admin/organisaties/${organisatieId}`)}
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
        {/* Page Header */}
        <div className="mb-8 text-center">
          <PageTitle title="Organisator bewerken" className="mb-0" />
        </div>

        {/* Form Card */}
        <div className="rounded-lg border border-gray-200 bg-white p-8 shadow-sm">
          <SectionTitle title="Gegevens" className="mb-6" />

          {/* Error Message */}
          {error && (
            <div className="mb-6 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
              {error}
            </div>
          )}

          {/* Form Fields */}
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700">Voornaam</label>
              <input
                type="text"
                name="voornaam"
                value={formData.voornaam}
                onChange={handleInputChange}
                className="w-full border-b border-gray-300 px-3 py-2 focus:border-yellow-400 focus:outline-none"
                placeholder="Voornaam"
              />
            </div>
            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700">Achternaam</label>
              <input
                type="text"
                name="achternaam"
                value={formData.achternaam}
                onChange={handleInputChange}
                className="w-full border-b border-gray-300 px-3 py-2 focus:border-yellow-400 focus:outline-none"
                placeholder="Achternaam"
              />
            </div>
            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700">E-mail adres</label>
              <input
                type="email"
                name="email"
                value={formData.email}
                onChange={handleInputChange}
                className="w-full border-b border-gray-300 px-3 py-2 focus:border-yellow-400 focus:outline-none"
                placeholder="E-mail adres"
              />
            </div>
            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700">Mobiel</label>
              <input
                type="tel"
                name="mobiel"
                value={formData.mobiel}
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
                <option value="actief">Actief</option>
                <option value="inactief">Inactief</option>
                <option value="pending">Pending</option>
              </select>
            </div>
          </div>

          {/* Action Buttons */}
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
                onClick={handleCancel}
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
