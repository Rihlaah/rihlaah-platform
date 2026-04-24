'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

import {
  organisatieWithOrganisatorsService,
  subscriptionPlanService,
  userService,
} from '@/lib/database';
import { supabase } from '@/lib/supabase/client';
import AdminHeader from '@/components/layout/AdminHeader';
import Logo from '@/components/layout/Logo';
import PageContainer from '@/components/layout/PageContainer';

import type { OrganisatorFormData, SubscriptionPlan } from '@/lib/types';
import type { User } from '@supabase/supabase-js';

interface DatabaseUser {
  id: string;
}

function validateRequiredFields(formData: {
  bedrijfsnaam: string;
  email: string;
  plaats: string;
}): boolean {
  return Boolean(formData.bedrijfsnaam && formData.email && formData.plaats);
}

function validateOrganisators(organisators: OrganisatorFormData[]): boolean {
  return organisators.every((org) => org.voornaam && org.achternaam && org.email);
}

export default function NewOrganisatiePage() {
  const [user, setUser] = useState<User | null>(null);
  const [dbUser, setDbUser] = useState<DatabaseUser | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  const [formData, setFormData] = useState({
    bedrijfsnaam: '',
    adres: '',
    email: '',
    postcode: '',
    telefoon: '',
    plaats: '',
    mobiel: '',
    status: '',
    contactVoornaam: '',
    contactAchternaam: '',
    contactMobiel: '',
    contactEmail: '',
    iban: '',
    btwNummer: '',
    facturatieEmail: '',
    kvkNummer: '',
    abonnementsplan: '',
  });

  const [organisators, setOrganisators] = useState<OrganisatorFormData[]>([]);
  const [subscriptionPlans, setSubscriptionPlans] = useState<SubscriptionPlan[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const getUser = async () => {
      const {
        data: { user: authUser },
      } = await supabase.auth.getUser();
      setUser(authUser);

      if (!authUser) {
        router.push('/login');
        setLoading(false);
        return;
      }

      try {
        const dbUserData = await userService.getById(authUser.id);
        setDbUser(dbUserData);
      } catch (err: unknown) {
        console.error('Error fetching database user:', err);
      }

      setLoading(false);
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
    const loadSubscriptionPlans = async () => {
      try {
        const plans = await subscriptionPlanService.getAll();
        setSubscriptionPlans(plans);
      } catch (err: unknown) {
        console.error('Error loading subscription plans:', err);
      }
    };

    if (user) {
      loadSubscriptionPlans();
    }
  }, [user]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const addOrganisator = () => {
    const newOrganisator: OrganisatorFormData = {
      voornaam: '',
      achternaam: '',
      email: '',
      mobiel: '',
      status: 'actief',
    };
    setOrganisators((prev) => [...prev, newOrganisator]);
  };

  const removeOrganisator = (index: number) => {
    setOrganisators((prev) => prev.filter((_, idx) => idx !== index));
  };

  const updateOrganisator = (index: number, field: keyof OrganisatorFormData, value: string) => {
    setOrganisators((prev) =>
      prev.map((org, idx) => (idx === index ? { ...org, [field]: value } : org)),
    );
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      setError('');

      if (!validateRequiredFields(formData)) {
        setError('Vul alle verplichte velden in');
        return;
      }

      if (!validateOrganisators(organisators)) {
        setError('Vul alle verplichte velden in voor de organisators');
        return;
      }

      await organisatieWithOrganisatorsService.createOrganisatieWithOrganisatorsAndUsers(
        formData,
        organisators,
        dbUser?.id ?? undefined,
      );

      router.push('/dashboard/admin/organisaties');
    } catch (err: unknown) {
      console.error('Error saving organisatie:', err);
      setError(
        err instanceof Error
          ? `Er is een fout opgetreden bij het opslaan: ${err.message}`
          : 'Er is een onbekende fout opgetreden bij het opslaan van de organisatie.',
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <div className="text-center">
          <Logo size="2xl" showTagline={true} className="mb-4" />
          <p className="text-gray-500">Laden...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <AdminHeader currentPage="nieuwe-organisatie" />

      <PageContainer>
        <div className="mb-8 text-center">
          <h1 className="text-3xl font-bold text-yellow-400">Organisatie toevoegen</h1>
        </div>

        <div className="rounded-lg border border-gray-200 bg-white p-8 shadow-sm">
          {/* Organisatiegegevens Section */}
          <div className="mb-8">
            <h2 className="mb-6 text-xl font-bold text-gray-800">Organisatiegegevens</h2>
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">Bedrijfsnaam</label>
                <input
                  type="text"
                  name="bedrijfsnaam"
                  value={formData.bedrijfsnaam}
                  onChange={handleInputChange}
                  className="w-full border-b border-gray-300 px-3 py-2 focus:border-yellow-400 focus:outline-none"
                  placeholder="Bedrijfsnaam"
                />
              </div>
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">Adres</label>
                <input
                  type="text"
                  name="adres"
                  value={formData.adres}
                  onChange={handleInputChange}
                  className="w-full border-b border-gray-300 px-3 py-2 focus:border-yellow-400 focus:outline-none"
                  placeholder="Adres"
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
                <label className="mb-2 block text-sm font-medium text-gray-700">Postcode</label>
                <input
                  type="text"
                  name="postcode"
                  value={formData.postcode}
                  onChange={handleInputChange}
                  className="w-full border-b border-gray-300 px-3 py-2 focus:border-yellow-400 focus:outline-none"
                  placeholder="Postcode"
                />
              </div>
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">Telefoon</label>
                <input
                  type="tel"
                  name="telefoon"
                  value={formData.telefoon}
                  onChange={handleInputChange}
                  className="w-full border-b border-gray-300 px-3 py-2 focus:border-yellow-400 focus:outline-none"
                  placeholder="Telefoon"
                />
              </div>
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">Plaats</label>
                <input
                  type="text"
                  name="plaats"
                  value={formData.plaats}
                  onChange={handleInputChange}
                  className="w-full border-b border-gray-300 px-3 py-2 focus:border-yellow-400 focus:outline-none"
                  placeholder="Plaats"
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
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">Status</label>
                <select
                  name="status"
                  value={formData.status}
                  onChange={handleInputChange}
                  className="w-full border-b border-gray-300 px-3 py-2 focus:border-yellow-400 focus:outline-none"
                >
                  <option value="">Selecteer status</option>
                  <option value="actief">Actief</option>
                  <option value="inactief">Inactief</option>
                  <option value="pending">Pending</option>
                </select>
              </div>
            </div>
          </div>

          {/* Contactpersoon Section */}
          <div className="mb-8">
            <h2 className="mb-6 text-xl font-bold text-gray-800">Contactpersoon</h2>
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">Voornaam</label>
                <input
                  type="text"
                  name="contactVoornaam"
                  value={formData.contactVoornaam}
                  onChange={handleInputChange}
                  className="w-full border-b border-gray-300 px-3 py-2 focus:border-yellow-400 focus:outline-none"
                  placeholder="Voornaam"
                />
              </div>
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">Achternaam</label>
                <input
                  type="text"
                  name="contactAchternaam"
                  value={formData.contactAchternaam}
                  onChange={handleInputChange}
                  className="w-full border-b border-gray-300 px-3 py-2 focus:border-yellow-400 focus:outline-none"
                  placeholder="Achternaam"
                />
              </div>
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">Mobiel</label>
                <input
                  type="tel"
                  name="contactMobiel"
                  value={formData.contactMobiel}
                  onChange={handleInputChange}
                  className="w-full border-b border-gray-300 px-3 py-2 focus:border-yellow-400 focus:outline-none"
                  placeholder="Mobiel"
                />
              </div>
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">E-mailadres</label>
                <input
                  type="email"
                  name="contactEmail"
                  value={formData.contactEmail}
                  onChange={handleInputChange}
                  className="w-full border-b border-gray-300 px-3 py-2 focus:border-yellow-400 focus:outline-none"
                  placeholder="E-mail adres"
                />
              </div>
            </div>
          </div>

          {/* Facturatiegegevens Section */}
          <div className="mb-8">
            <h2 className="mb-6 text-xl font-bold text-gray-800">Facturatiegegevens</h2>
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">IBAN</label>
                <input
                  type="text"
                  name="iban"
                  value={formData.iban}
                  onChange={handleInputChange}
                  className="w-full border-b border-gray-300 px-3 py-2 focus:border-yellow-400 focus:outline-none"
                  placeholder="IBAN"
                />
              </div>
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">BTW-nummer</label>
                <input
                  type="text"
                  name="btwNummer"
                  value={formData.btwNummer}
                  onChange={handleInputChange}
                  className="w-full border-b border-gray-300 px-3 py-2 focus:border-yellow-400 focus:outline-none"
                  placeholder="BTW-nummer"
                />
              </div>
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">E-mail adres</label>
                <input
                  type="email"
                  name="facturatieEmail"
                  value={formData.facturatieEmail}
                  onChange={handleInputChange}
                  className="w-full border-b border-gray-300 px-3 py-2 focus:border-yellow-400 focus:outline-none"
                  placeholder="Facturatie e-mail"
                />
              </div>
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">KVK-nummer</label>
                <input
                  type="text"
                  name="kvkNummer"
                  value={formData.kvkNummer}
                  onChange={handleInputChange}
                  className="w-full border-b border-gray-300 px-3 py-2 focus:border-yellow-400 focus:outline-none"
                  placeholder="KVK-nummer"
                />
              </div>
            </div>
          </div>

          {/* Abonnementsplan Section */}
          <div className="mb-8">
            <h2 className="mb-6 text-xl font-bold text-gray-800">Abonnementsplan</h2>
            <div className="max-w-md">
              <label className="mb-2 block text-sm font-medium text-gray-700">
                Selecteer abonnementsplan
              </label>
              <select
                name="abonnementsplan"
                value={formData.abonnementsplan}
                onChange={handleInputChange}
                className="w-full border-b border-gray-300 px-3 py-2 focus:border-yellow-400 focus:outline-none"
              >
                <option value="">Selecteer abonnementsplan</option>
                {subscriptionPlans.map((plan) => (
                  <option key={plan.id} value={plan.id}>
                    {plan.naam} - &euro;{plan.prijs.toFixed(2)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Administrator Section */}
          <div className="mb-8">
            <div className="mb-6 flex items-center justify-between">
              <h2 className="text-xl font-bold text-gray-800">Administrator</h2>
              <button
                onClick={addOrganisator}
                className="rounded-md bg-yellow-400 px-4 py-2 font-medium text-white transition-colors hover:bg-yellow-500"
              >
                Toevoegen
              </button>
            </div>

            {organisators.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-gray-200">
                      <th className="px-4 py-3 text-left font-medium text-gray-800">Voornaam</th>
                      <th className="px-4 py-3 text-left font-medium text-gray-800">Achternaam</th>
                      <th className="px-4 py-3 text-left font-medium text-gray-800">
                        E-mail adres
                      </th>
                      <th className="px-4 py-3 text-left font-medium text-gray-800">Mobiel</th>
                      <th className="px-4 py-3 text-left font-medium text-gray-800">Status</th>
                      <th className="px-4 py-3 text-left font-medium text-gray-800"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {organisators.map((organisator, index) => (
                      <tr key={index} className="border-b border-gray-100">
                        <td className="px-4 py-3">
                          <input
                            type="text"
                            value={organisator.voornaam}
                            onChange={(e) => updateOrganisator(index, 'voornaam', e.target.value)}
                            className="w-full border-b border-gray-300 px-2 py-1 focus:border-yellow-400 focus:outline-none"
                            placeholder="Voornaam"
                          />
                        </td>
                        <td className="px-4 py-3">
                          <input
                            type="text"
                            value={organisator.achternaam}
                            onChange={(e) => updateOrganisator(index, 'achternaam', e.target.value)}
                            className="w-full border-b border-gray-300 px-2 py-1 focus:border-yellow-400 focus:outline-none"
                            placeholder="Achternaam"
                          />
                        </td>
                        <td className="px-4 py-3">
                          <input
                            type="email"
                            value={organisator.email}
                            onChange={(e) => updateOrganisator(index, 'email', e.target.value)}
                            className="w-full border-b border-gray-300 px-2 py-1 focus:border-yellow-400 focus:outline-none"
                            placeholder="E-mail"
                          />
                        </td>
                        <td className="px-4 py-3">
                          <input
                            type="tel"
                            value={organisator.mobiel}
                            onChange={(e) => updateOrganisator(index, 'mobiel', e.target.value)}
                            className="w-full border-b border-gray-300 px-2 py-1 focus:border-yellow-400 focus:outline-none"
                            placeholder="Mobiel"
                          />
                        </td>
                        <td className="px-4 py-3">
                          <select
                            value={organisator.status}
                            onChange={(e) => updateOrganisator(index, 'status', e.target.value)}
                            className="w-full border-b border-gray-300 px-2 py-1 focus:border-yellow-400 focus:outline-none"
                          >
                            <option value="">Selecteer status</option>
                            <option value="actief">Actief</option>
                            <option value="inactief">Inactief</option>
                            <option value="pending">Pending</option>
                          </select>
                        </td>
                        <td className="px-4 py-3">
                          <button
                            onClick={() => removeOrganisator(index)}
                            className="text-red-500 transition-colors hover:text-red-700"
                          >
                            <svg
                              className="h-5 w-5"
                              fill="none"
                              stroke="currentColor"
                              viewBox="0 0 24 24"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                              />
                            </svg>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="py-8 text-center text-gray-500">
                <p>
                  Nog geen administrators toegevoegd. Klik op &quot;Toevoegen&quot; om er een toe te
                  voegen.
                </p>
              </div>
            )}
          </div>
        </div>

        {error && (
          <div className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
            {error}
          </div>
        )}

        <div className="mt-8 flex justify-end space-x-4">
          <button
            onClick={() => router.push('/dashboard/admin/organisaties')}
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
      </PageContainer>
    </div>
  );
}
