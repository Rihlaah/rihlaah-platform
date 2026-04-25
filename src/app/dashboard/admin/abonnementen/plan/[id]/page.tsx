'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';

import { subscriptionPlanService } from '@/lib/database';
import DataField from '@/components/forms/DataField';
import AdminHeader from '@/components/layout/AdminHeader';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import StandardModal from '@/components/modals/StandardModal';

import type { SubscriptionPlan, SubscriptionPlanFormData } from '@/lib/types';

function PlanLoadingSkeleton() {
  return (
    <div className="min-h-screen bg-gray-50">
      <AdminHeader currentPage="plan-profiel" />
      <PageContainer>
        <div className="animate-pulse">
          <div className="mb-8 h-8 w-48 rounded bg-gray-200"></div>
          <div className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
            <div className="space-y-4">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} className="h-4 rounded bg-gray-200"></div>
              ))}
            </div>
          </div>
        </div>
      </PageContainer>
    </div>
  );
}

function PlanNotFound({ onBack }: { onBack: () => void }) {
  return (
    <div className="min-h-screen bg-gray-50">
      <AdminHeader currentPage="plan-profiel" />
      <PageContainer>
        <div className="text-center">
          <h1 className="mb-4 text-2xl font-bold text-gray-900">Plan niet gevonden</h1>
          <p className="mb-8 text-gray-600">Het opgevraagde plan kon niet worden gevonden.</p>
          <button
            onClick={onBack}
            className="rounded-lg bg-yellow-400 px-4 py-2 text-white transition-colors hover:bg-yellow-500"
          >
            Terug naar abonnementen
          </button>
        </div>
      </PageContainer>
    </div>
  );
}

async function getSessionToken() {
  const { supabase } = await import('@/lib/supabase/client');
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.access_token) {
    throw new Error('No session found');
  }
  return session.access_token;
}

async function updatePlanViaApi(planId: string, formData: SubscriptionPlanFormData) {
  const accessToken = await getSessionToken();

  const response = await fetch(`/api/subscription-plans/${planId}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(formData),
  });

  if (!response.ok) {
    const errorData = await response.json();
    return { ok: false as const, errorData };
  }

  await response.json();
  return { ok: true as const };
}

function formatUnlimitedCount(count: number) {
  return count === -1 ? 'Onbeperkt' : count.toString();
}

function PlanViewFields({ plan }: { plan: SubscriptionPlan }) {
  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
      <DataField label="Naam" value={plan.naam} />
      <DataField label="Prijs" value={`€${plan.prijs.toFixed(0)}`} />
      <DataField label="Prijs per pelgrim" value={`€${plan.price_per_pax?.toFixed(2) || '0.00'}`} />
      <DataField label="Organisatoren" value={formatUnlimitedCount(plan.organisatoren)} />
      <DataField label="Actieve reizen" value={formatUnlimitedCount(plan.actieve_reizen)} />
      <DataField label="E-mail support" value={plan.email_support} />
      <DataField label="24/7 Support" value={plan.support_24_7 ? 'Ja' : 'Nee'} />
    </div>
  );
}

function PlanEditForm({
  formData,
  setFormData,
  saving,
  onSave,
  onCancel,
}: {
  formData: SubscriptionPlanFormData;
  setFormData: (data: SubscriptionPlanFormData) => void;
  saving: boolean;
  onSave: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div>
          <label className="mb-2 block text-sm font-medium text-gray-700">Naam</label>
          <input
            type="text"
            value={formData.naam}
            onChange={(e) => setFormData({ ...formData, naam: e.target.value })}
            className="w-full rounded-md border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400 focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-2 block text-sm font-medium text-gray-700">Prijs (€)</label>
          <input
            type="number"
            step="0.01"
            value={formData.prijs}
            onChange={(e) => setFormData({ ...formData, prijs: parseFloat(e.target.value) || 0 })}
            className="w-full rounded-md border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400 focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-2 block text-sm font-medium text-gray-700">
            Prijs per pelgrim (€) *
          </label>
          <input
            type="number"
            step="0.01"
            min="0"
            value={formData.price_per_pax}
            onChange={(e) => {
              const value = parseFloat(e.target.value) || 0;
              if (value >= 0) {
                setFormData({ ...formData, price_per_pax: value });
              }
            }}
            required
            className="w-full rounded-md border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400 focus:outline-none"
            placeholder="0.00"
          />
        </div>
        <div>
          <label className="mb-2 block text-sm font-medium text-gray-700">
            Organisatoren (-1 voor onbeperkt)
          </label>
          <input
            type="number"
            min="-1"
            value={formData.organisatoren}
            onChange={(e) => {
              const value = parseInt(e.target.value);
              setFormData({ ...formData, organisatoren: isNaN(value) ? -1 : value });
            }}
            className="w-full rounded-md border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400 focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-2 block text-sm font-medium text-gray-700">
            Actieve reizen (-1 voor onbeperkt)
          </label>
          <input
            type="number"
            min="-1"
            value={formData.actieve_reizen}
            onChange={(e) => {
              const value = parseInt(e.target.value);
              setFormData({ ...formData, actieve_reizen: isNaN(value) ? -1 : value });
            }}
            className="w-full rounded-md border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400 focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-2 block text-sm font-medium text-gray-700">E-mail support</label>
          <input
            type="text"
            value={formData.email_support}
            onChange={(e) => setFormData({ ...formData, email_support: e.target.value })}
            className="w-full rounded-md border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400 focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-2 block text-sm font-medium text-gray-700">24/7 Support</label>
          <div className="flex items-center space-x-4">
            <label className="flex items-center">
              <input
                type="radio"
                name="support_24_7"
                checked={formData.support_24_7 === true}
                onChange={() => setFormData({ ...formData, support_24_7: true })}
                className="mr-2"
              />
              Ja
            </label>
            <label className="flex items-center">
              <input
                type="radio"
                name="support_24_7"
                checked={formData.support_24_7 === false}
                onChange={() => setFormData({ ...formData, support_24_7: false })}
                className="mr-2"
              />
              Nee
            </label>
          </div>
        </div>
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

export default function PlanProfielPage() {
  const router = useRouter();
  const params = useParams();
  const planId = params.id as string;

  const [plan, setPlan] = useState<SubscriptionPlan | null>(null);
  const [formData, setFormData] = useState<SubscriptionPlanFormData>({
    naam: '',
    prijs: 0,
    price_per_pax: 0,
    organisatoren: 1,
    actieve_reizen: 1,
    email_support: '',
    support_24_7: false,
  });
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [showLimitModal, setShowLimitModal] = useState(false);
  const [conflictingOrganisations, setConflictingOrganisations] = useState<
    Array<{ organisatieId: string; bedrijfsnaam: string; actieveReizen: number }>
  >([]);

  useEffect(() => {
    const loadPlan = async () => {
      if (!planId) {
        return;
      }

      try {
        setLoading(true);
        setError('');

        const data = await subscriptionPlanService.getById(planId);
        setPlan(data);
        setFormData({
          naam: data.naam,
          prijs: data.prijs,
          price_per_pax: data.price_per_pax || 0,
          organisatoren: data.organisatoren,
          actieve_reizen: data.actieve_reizen,
          email_support: data.email_support,
          support_24_7: data.support_24_7,
        });
      } catch (err) {
        console.error('Error loading plan:', err);
        setError('Er is een fout opgetreden bij het laden van het plan.');
      } finally {
        setLoading(false);
      }
    };

    loadPlan();
  }, [planId]);

  const handleTripLimitError = (errorData: {
    error?: string;
    conflictingOrganisations?: Array<{
      organisatieId: string;
      bedrijfsnaam: string;
      actieveReizen: number;
    }>;
    message?: string;
  }) => {
    if (errorData.error === 'TRIP_LIMIT_REDUCTION_BLOCKED' && errorData.conflictingOrganisations) {
      setConflictingOrganisations(errorData.conflictingOrganisations);
      setShowLimitModal(true);
      setError('');
      return true;
    }
    return false;
  };

  const handleSave = async () => {
    if (!plan) {
      return;
    }

    try {
      setSaving(true);
      setError('');
      setSuccess('');

      const result = await updatePlanViaApi(plan.id, formData);

      if (!result.ok) {
        if (handleTripLimitError(result.errorData)) {
          return;
        }
        throw new Error(
          result.errorData.message || 'Er is een fout opgetreden bij het opslaan van het plan.',
        );
      }

      const reloadedPlan = await subscriptionPlanService.getById(plan.id);
      setPlan(reloadedPlan);
      setEditing(false);
      setSuccess('Plan succesvol bijgewerkt.');
    } catch (err: unknown) {
      console.error('Error saving plan:', err);
      const message =
        err instanceof Error
          ? err.message
          : 'Er is een fout opgetreden bij het opslaan van het plan.';
      setError(message);
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    if (plan) {
      setFormData({
        naam: plan.naam,
        prijs: plan.prijs,
        price_per_pax: plan.price_per_pax || 0,
        organisatoren: plan.organisatoren,
        actieve_reizen: plan.actieve_reizen,
        email_support: plan.email_support,
        support_24_7: plan.support_24_7,
      });
    }
    setEditing(false);
    setError('');
    setSuccess('');
  };

  const handleDelete = async () => {
    if (!plan) {
      return;
    }

    if (
      !confirm(
        'Weet je zeker dat je dit plan wilt verwijderen? Deze actie kan niet ongedaan worden gemaakt.',
      )
    ) {
      return;
    }

    try {
      setSaving(true);
      setError('');

      await subscriptionPlanService.delete(plan.id);

      // Redirect to plans list
      router.push('/dashboard/admin/abonnementen');
    } catch (err) {
      console.error('Error deleting plan:', err);
      setError('Er is een fout opgetreden bij het verwijderen van het plan.');
    } finally {
      setSaving(false);
    }
  };

  const navigateToAbonnementen = () => router.push('/dashboard/admin/abonnementen');

  if (loading) {
    return <PlanLoadingSkeleton />;
  }

  if (!plan) {
    return <PlanNotFound onBack={navigateToAbonnementen} />;
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <AdminHeader currentPage="plan-profiel" />

      <PageContainer>
        <PageTitle title={plan.naam} />

        {error && (
          <div className="mb-6 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-red-600">
            {error}
          </div>
        )}

        {success && (
          <div className="mb-6 rounded-md border border-green-200 bg-green-50 px-4 py-3 text-green-600">
            {success}
          </div>
        )}

        <div className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
          {editing ? (
            <PlanEditForm
              formData={formData}
              setFormData={setFormData}
              saving={saving}
              onSave={handleSave}
              onCancel={handleCancel}
            />
          ) : (
            <div className="space-y-6">
              <PlanViewFields plan={plan} />
              <div className="flex space-x-3">
                <button
                  onClick={() => setEditing(true)}
                  className="rounded-lg bg-yellow-400 px-4 py-2 text-white transition-colors hover:bg-yellow-500"
                >
                  Bewerken
                </button>
                <button
                  onClick={handleDelete}
                  disabled={saving}
                  className="rounded-lg bg-red-500 px-4 py-2 text-white transition-colors hover:bg-red-600 disabled:opacity-50"
                >
                  {saving ? 'Verwijderen...' : 'Verwijderen'}
                </button>
              </div>
            </div>
          )}
        </div>
      </PageContainer>

      {/* Trip Limit Reduction Modal */}
      <StandardModal
        isOpen={showLimitModal}
        onClose={() => setShowLimitModal(false)}
        title="Maximum aantal reizen wijzigen niet mogelijk"
      >
        <div className="space-y-4">
          <p className="text-center text-gray-600">
            Maximum aantal reizen wijzigen voor dit plan is niet mogelijk. Onderstaande organisaties
            met dit abonnementsplan hebben meer actieve reizen dan het nieuwe aantal.
          </p>
          <div className="mt-6">
            <ul className="list-inside list-disc space-y-2 text-gray-700">
              {conflictingOrganisations.map((org) => (
                <li key={org.organisatieId}>
                  {org.bedrijfsnaam} ({org.actieveReizen} actieve reizen)
                </li>
              ))}
            </ul>
          </div>
        </div>
      </StandardModal>
    </div>
  );
}
