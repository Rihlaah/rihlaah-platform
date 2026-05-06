'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

import {
  organizationWithOrganizersService,
  subscriptionPlanService,
  userService,
} from '@/lib/database';
import { supabase } from '@/lib/supabase/client';
import AdminHeader from '@/components/layout/AdminHeader';
import Logo from '@/components/layout/Logo';
import PageContainer from '@/components/layout/PageContainer';

import type { OrganizerFormData, SubscriptionPlan } from '@/lib/types';
import type { User } from '@supabase/supabase-js';

interface DatabaseUser {
  id: string;
}

function validateRequiredFields(formData: {
  company_name: string;
  email: string;
  city: string;
}): boolean {
  return Boolean(formData.company_name && formData.email && formData.city);
}

function validateOrganizers(organizers: OrganizerFormData[]): boolean {
  return organizers.every((org) => org.first_name && org.last_name && org.email);
}

export default function NewOrganizationPage() {
  const [user, setUser] = useState<User | null>(null);
  const [dbUser, setDbUser] = useState<DatabaseUser | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  const [formData, setFormData] = useState({
    company_name: '',
    address: '',
    email: '',
    postal_code: '',
    phone: '',
    city: '',
    mobile: '',
    status: '',
    contactFirstName: '',
    contactLastName: '',
    contactMobile: '',
    contactEmail: '',
    iban: '',
    btwNummer: '',
    facturatieEmail: '',
    kvkNummer: '',
    subscription_plan: '',
  });

  const [organizers, setOrganizers] = useState<OrganizerFormData[]>([]);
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

  const addOrganizer = () => {
    const newOrganizer: OrganizerFormData = {
      first_name: '',
      last_name: '',
      email: '',
      mobile: '',
      status: 'active',
    };
    setOrganizers((prev) => [...prev, newOrganizer]);
  };

  const removeOrganizer = (index: number) => {
    setOrganizers((prev) => prev.filter((_, idx) => idx !== index));
  };

  const updateOrganizer = (index: number, field: keyof OrganizerFormData, value: string) => {
    setOrganizers((prev) =>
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

      if (!validateOrganizers(organizers)) {
        setError('Vul alle verplichte velden in voor de organizers');
        return;
      }

      await organizationWithOrganizersService.createOrganizationWithOrganizersAndUsers(
        formData,
        organizers,
        dbUser?.id ?? undefined,
      );

      router.push('/dashboard/admin/organisaties');
    } catch (err: unknown) {
      console.error('Error saving organization:', err);
      setError(
        err instanceof Error
          ? `Er is een fout opgetreden bij het opslaan: ${err.message}`
          : 'Er is een onbekende fout opgetreden bij het opslaan van de organization.',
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
      <AdminHeader currentPage="nieuwe-organization" />

      <PageContainer>
        <div className="mb-8 text-center">
          <h1 className="text-3xl font-bold text-yellow-400">Organization toevoegen</h1>
        </div>

        <div className="rounded-lg border border-gray-200 bg-white p-8 shadow-sm">
          {/* Organizationgegevens Section */}
          <div className="mb-8">
            <h2 className="mb-6 text-xl font-bold text-gray-800">Organizationgegevens</h2>
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">CompanyName</label>
                <input
                  type="text"
                  name="company_name"
                  value={formData.company_name}
                  onChange={handleInputChange}
                  className="w-full border-b border-gray-300 px-3 py-2 focus:border-yellow-400 focus:outline-none"
                  placeholder="CompanyName"
                />
              </div>
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">Address</label>
                <input
                  type="text"
                  name="address"
                  value={formData.address}
                  onChange={handleInputChange}
                  className="w-full border-b border-gray-300 px-3 py-2 focus:border-yellow-400 focus:outline-none"
                  placeholder="Address"
                />
              </div>
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">
                  E-mail address
                </label>
                <input
                  type="email"
                  name="email"
                  value={formData.email}
                  onChange={handleInputChange}
                  className="w-full border-b border-gray-300 px-3 py-2 focus:border-yellow-400 focus:outline-none"
                  placeholder="E-mail address"
                />
              </div>
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">PostalCode</label>
                <input
                  type="text"
                  name="postal_code"
                  value={formData.postal_code}
                  onChange={handleInputChange}
                  className="w-full border-b border-gray-300 px-3 py-2 focus:border-yellow-400 focus:outline-none"
                  placeholder="PostalCode"
                />
              </div>
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">Phone</label>
                <input
                  type="tel"
                  name="phone"
                  value={formData.phone}
                  onChange={handleInputChange}
                  className="w-full border-b border-gray-300 px-3 py-2 focus:border-yellow-400 focus:outline-none"
                  placeholder="Phone"
                />
              </div>
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">City</label>
                <input
                  type="text"
                  name="city"
                  value={formData.city}
                  onChange={handleInputChange}
                  className="w-full border-b border-gray-300 px-3 py-2 focus:border-yellow-400 focus:outline-none"
                  placeholder="City"
                />
              </div>
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">Mobile</label>
                <input
                  type="tel"
                  name="mobile"
                  value={formData.mobile}
                  onChange={handleInputChange}
                  className="w-full border-b border-gray-300 px-3 py-2 focus:border-yellow-400 focus:outline-none"
                  placeholder="Mobile"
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
                  <option value="active">Actief</option>
                  <option value="inactive">Inactief</option>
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
                <label className="mb-2 block text-sm font-medium text-gray-700">FirstName</label>
                <input
                  type="text"
                  name="contactFirstName"
                  value={formData.contactFirstName}
                  onChange={handleInputChange}
                  className="w-full border-b border-gray-300 px-3 py-2 focus:border-yellow-400 focus:outline-none"
                  placeholder="FirstName"
                />
              </div>
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">LastName</label>
                <input
                  type="text"
                  name="contactLastName"
                  value={formData.contactLastName}
                  onChange={handleInputChange}
                  className="w-full border-b border-gray-300 px-3 py-2 focus:border-yellow-400 focus:outline-none"
                  placeholder="LastName"
                />
              </div>
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">Mobile</label>
                <input
                  type="tel"
                  name="contactMobile"
                  value={formData.contactMobile}
                  onChange={handleInputChange}
                  className="w-full border-b border-gray-300 px-3 py-2 focus:border-yellow-400 focus:outline-none"
                  placeholder="Mobile"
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
                  placeholder="E-mail address"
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
                <label className="mb-2 block text-sm font-medium text-gray-700">
                  E-mail address
                </label>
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

          {/* SubscriptionPlan Section */}
          <div className="mb-8">
            <h2 className="mb-6 text-xl font-bold text-gray-800">SubscriptionPlan</h2>
            <div className="max-w-md">
              <label className="mb-2 block text-sm font-medium text-gray-700">
                Selecteer subscription_plan
              </label>
              <select
                name="subscription_plan"
                value={formData.subscription_plan}
                onChange={handleInputChange}
                className="w-full border-b border-gray-300 px-3 py-2 focus:border-yellow-400 focus:outline-none"
              >
                <option value="">Selecteer subscription_plan</option>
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
                onClick={addOrganizer}
                className="rounded-md bg-yellow-400 px-4 py-2 font-medium text-white transition-colors hover:bg-yellow-500"
              >
                Toevoegen
              </button>
            </div>

            {organizers.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-gray-200">
                      <th className="px-4 py-3 text-left font-medium text-gray-800">FirstName</th>
                      <th className="px-4 py-3 text-left font-medium text-gray-800">LastName</th>
                      <th className="px-4 py-3 text-left font-medium text-gray-800">
                        E-mail address
                      </th>
                      <th className="px-4 py-3 text-left font-medium text-gray-800">Mobile</th>
                      <th className="px-4 py-3 text-left font-medium text-gray-800">Status</th>
                      <th className="px-4 py-3 text-left font-medium text-gray-800"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {organizers.map((organizer, index) => (
                      <tr key={index} className="border-b border-gray-100">
                        <td className="px-4 py-3">
                          <input
                            type="text"
                            value={organizer.first_name}
                            onChange={(e) => updateOrganizer(index, 'first_name', e.target.value)}
                            className="w-full border-b border-gray-300 px-2 py-1 focus:border-yellow-400 focus:outline-none"
                            placeholder="FirstName"
                          />
                        </td>
                        <td className="px-4 py-3">
                          <input
                            type="text"
                            value={organizer.last_name}
                            onChange={(e) => updateOrganizer(index, 'last_name', e.target.value)}
                            className="w-full border-b border-gray-300 px-2 py-1 focus:border-yellow-400 focus:outline-none"
                            placeholder="LastName"
                          />
                        </td>
                        <td className="px-4 py-3">
                          <input
                            type="email"
                            value={organizer.email}
                            onChange={(e) => updateOrganizer(index, 'email', e.target.value)}
                            className="w-full border-b border-gray-300 px-2 py-1 focus:border-yellow-400 focus:outline-none"
                            placeholder="E-mail"
                          />
                        </td>
                        <td className="px-4 py-3">
                          <input
                            type="tel"
                            value={organizer.mobile}
                            onChange={(e) => updateOrganizer(index, 'mobile', e.target.value)}
                            className="w-full border-b border-gray-300 px-2 py-1 focus:border-yellow-400 focus:outline-none"
                            placeholder="Mobile"
                          />
                        </td>
                        <td className="px-4 py-3">
                          <select
                            value={organizer.status}
                            onChange={(e) => updateOrganizer(index, 'status', e.target.value)}
                            className="w-full border-b border-gray-300 px-2 py-1 focus:border-yellow-400 focus:outline-none"
                          >
                            <option value="">Selecteer status</option>
                            <option value="active">Actief</option>
                            <option value="inactive">Inactief</option>
                            <option value="pending">Pending</option>
                          </select>
                        </td>
                        <td className="px-4 py-3">
                          <button
                            onClick={() => removeOrganizer(index)}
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
