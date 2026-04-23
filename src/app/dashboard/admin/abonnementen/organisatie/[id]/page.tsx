'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';

import { organizationSubscriptionService, subscriptionPlanService } from '@/lib/database';
import AdminHeader from '@/components/layout/AdminHeader';
import DataField from '@/components/forms/DataField';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';

import type {
  OrganizationSubscriptionFormData,
  OrganizationSubscriptionWithDetails,
  SubscriptionPlan,
} from '@/lib/types';

function getStatusBadgeClass(status: string): string {
  const statusClasses: Record<string, string> = {
    actief: 'bg-green-100 text-green-800',
    verlopen: 'bg-red-100 text-red-800',
    geannuleerd: 'bg-gray-100 text-gray-800',
  };
  return statusClasses[status] || 'bg-yellow-100 text-yellow-800';
}

function formatDate(dateString: string) {
  return new Date(dateString).toLocaleDateString('nl-NL', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function formatDateForInput(dateString: string) {
  return new Date(dateString).toISOString().split('T')[0];
}

function formatPricePerPax(subscription: OrganizationSubscriptionWithDetails) {
  if (subscription.custom_price_per_pax !== null) {
    return `€${subscription.custom_price_per_pax.toFixed(2)} (Override)`;
  }
  if (subscription.plan?.price_per_pax !== undefined) {
    return `€${subscription.plan.price_per_pax.toFixed(2)} (Standaard)`;
  }
  return 'Niet ingesteld';
}

function SubscriptionLoadingSkeleton() {
  return (
    <div className="min-h-screen bg-gray-50">
      <AdminHeader currentPage="abonnement-profiel" />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="animate-pulse">
          <div className="mb-8 h-8 w-48 rounded bg-gray-200"></div>
          <div className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
            <div className="space-y-4">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="h-4 rounded bg-gray-200"></div>
              ))}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

function SubscriptionViewFields({
  subscription,
}: {
  subscription: OrganizationSubscriptionWithDetails;
}) {
  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
      <DataField label="Organisatie" value={subscription.organisatie?.bedrijfsnaam || 'Onbekend'} />
      <DataField label="Huidig plan" value={subscription.plan?.naam || 'Onbekend'} />
      <DataField label="Startdatum" value={formatDate(subscription.start_datum)} />
      <DataField label="Einddatum" value={formatDate(subscription.eind_datum)} />
      <DataField
        label="Status"
        value={
          <span
            className={`inline-flex rounded-full px-3 py-1 text-base font-medium ${getStatusBadgeClass(subscription.status)}`}
          >
            {subscription.status.charAt(0).toUpperCase() + subscription.status.slice(1)}
          </span>
        }
      />
      <DataField label="Prijs per pelgrim" value={formatPricePerPax(subscription)} />
    </div>
  );
}

type SubscriptionStatus = 'actief' | 'inactief' | 'verlopen' | 'geannuleerd';

function SubscriptionEditForm({
  formData,
  setFormData,
  plans,
  customPricePerPaxInput,
  setCustomPricePerPaxInput,
  saving,
  onSave,
  onCancel,
}: {
  formData: OrganizationSubscriptionFormData;
  setFormData: (data: OrganizationSubscriptionFormData) => void;
  plans: SubscriptionPlan[];
  customPricePerPaxInput: string;
  setCustomPricePerPaxInput: (value: string) => void;
  saving: boolean;
  onSave: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div>
          <label className="mb-2 block text-sm font-medium text-gray-700">Plan</label>
          <select
            value={formData.plan_id}
            onChange={(e) => setFormData({ ...formData, plan_id: e.target.value })}
            className="w-full rounded-md border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400 focus:outline-none"
          >
            <option value="">Selecteer een plan</option>
            {plans.map((plan) => (
              <option key={plan.id} value={plan.id}>
                {plan.naam} - €{plan.prijs.toFixed(0)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-2 block text-sm font-medium text-gray-700">Status</label>
          <select
            value={formData.status}
            onChange={(e) =>
              setFormData({
                ...formData,
                status: e.target.value as SubscriptionStatus,
              })
            }
            className="w-full rounded-md border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400 focus:outline-none"
          >
            <option value="actief">Actief</option>
            <option value="inactief">Inactief</option>
            <option value="verlopen">Verlopen</option>
            <option value="geannuleerd">Geannuleerd</option>
          </select>
        </div>
        <div>
          <label className="mb-2 block text-sm font-medium text-gray-700">Startdatum</label>
          <input
            type="date"
            value={formatDateForInput(formData.start_datum)}
            onChange={(e) => setFormData({ ...formData, start_datum: e.target.value })}
            className="w-full rounded-md border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400 focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-2 block text-sm font-medium text-gray-700">Einddatum</label>
          <input
            type="date"
            value={formatDateForInput(formData.eind_datum)}
            onChange={(e) => setFormData({ ...formData, eind_datum: e.target.value })}
            className="w-full rounded-md border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400 focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-2 block text-sm font-medium text-gray-700">
            Prijs per pelgrim (Override) (€)
          </label>
          <input
            type="number"
            step="0.01"
            min="0"
            value={customPricePerPaxInput}
            onChange={(e) => setCustomPricePerPaxInput(e.target.value)}
            className="w-full rounded-md border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400 focus:outline-none"
            placeholder="Laat leeg om de standaard plan-prijs te gebruiken"
          />
          <p className="mt-1 text-xs text-gray-500">
            Laat leeg om de standaard plan-prijs te gebruiken
          </p>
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

export default function AbonnementProfielPage() {
  const router = useRouter();
  const params = useParams();
  const subscriptionId = params.id as string;

  const [subscription, setSubscription] = useState<OrganizationSubscriptionWithDetails | null>(
    null,
  );
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [formData, setFormData] = useState<OrganizationSubscriptionFormData>({
    plan_id: '',
    start_datum: '',
    eind_datum: '',
    status: 'actief',
    custom_price_per_pax: null,
  });
  // Use string value for custom_price_per_pax input to allow clearing
  const [customPricePerPaxInput, setCustomPricePerPaxInput] = useState<string>('');
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    const loadData = async () => {
      if (!subscriptionId) {
        return;
      }

      try {
        setLoading(true);
        setError('');

        const [subscriptionData, plansData] = await Promise.all([
          organizationSubscriptionService.getById(subscriptionId),
          subscriptionPlanService.getAll(),
        ]);

        setSubscription(subscriptionData);
        setPlans(plansData);
        setFormData({
          plan_id: subscriptionData.plan_id,
          start_datum: subscriptionData.start_datum,
          eind_datum: subscriptionData.eind_datum,
          status: subscriptionData.status,
          custom_price_per_pax: subscriptionData.custom_price_per_pax,
        });
        setCustomPricePerPaxInput(subscriptionData.custom_price_per_pax?.toString() || '');
      } catch (err) {
        console.error('Error loading subscription:', err);
        setError('Er is een fout opgetreden bij het laden van het abonnement.');
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [subscriptionId]);

  const handleSave = async () => {
    if (!subscription) {
      return;
    }

    try {
      setSaving(true);
      setError('');
      setSuccess('');

      // Convert custom_price_per_pax input to number or null
      const customPricePerPax =
        customPricePerPaxInput.trim() === '' ? null : parseFloat(customPricePerPaxInput) || null;

      if (customPricePerPax !== null && customPricePerPax < 0) {
        setError('Prijs per pelgrim (Override) moet een positief getal zijn of leeg blijven.');
        setSaving(false);
        return;
      }

      const submitData: OrganizationSubscriptionFormData = {
        ...formData,
        custom_price_per_pax: customPricePerPax,
      };

      await organizationSubscriptionService.update(subscription.id, submitData);

      // Reload subscription data
      const updatedSubscription = await organizationSubscriptionService.getById(subscription.id);
      setSubscription(updatedSubscription);
      setEditing(false);
      setSuccess('Abonnement succesvol bijgewerkt.');
    } catch (err) {
      console.error('Error saving subscription:', err);
      setError('Er is een fout opgetreden bij het opslaan van het abonnement.');
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    if (subscription) {
      setFormData({
        plan_id: subscription.plan_id,
        start_datum: subscription.start_datum,
        eind_datum: subscription.eind_datum,
        status: subscription.status,
        custom_price_per_pax: subscription.custom_price_per_pax,
      });
      setCustomPricePerPaxInput(subscription.custom_price_per_pax?.toString() || '');
    }
    setEditing(false);
    setError('');
    setSuccess('');
  };

  if (loading) {
    return <SubscriptionLoadingSkeleton />;
  }

  if (!subscription) {
    return (
      <div className="min-h-screen bg-gray-50">
        <AdminHeader currentPage="abonnement-profiel" />
        <PageContainer>
          <div className="text-center">
            <PageTitle title="Abonnement niet gevonden" />
            <p className="mb-8 text-gray-600">
              Het opgevraagde abonnement kon niet worden gevonden.
            </p>
            <button
              onClick={() => router.push('/dashboard/admin/abonnementen')}
              className="rounded-lg bg-yellow-400 px-4 py-2 text-white transition-colors hover:bg-yellow-500"
            >
              Terug naar abonnementen
            </button>
          </div>
        </PageContainer>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <AdminHeader currentPage="abonnement-profiel" />

      <PageContainer>
        <div className="mb-8">
          <button
            onClick={() => router.push('/dashboard/admin/abonnementen')}
            className="mb-4 text-gray-600 transition-colors hover:text-gray-800"
          >
            ← Terug naar abonnementen
          </button>
          <PageTitle title={subscription.organisatie?.bedrijfsnaam || 'Onbekende organisatie'} />
        </div>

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
            <SubscriptionEditForm
              formData={formData}
              setFormData={setFormData}
              plans={plans}
              customPricePerPaxInput={customPricePerPaxInput}
              setCustomPricePerPaxInput={setCustomPricePerPaxInput}
              saving={saving}
              onSave={handleSave}
              onCancel={handleCancel}
            />
          ) : (
            <div className="space-y-6">
              <SubscriptionViewFields subscription={subscription} />
              <div className="flex space-x-3">
                <button
                  onClick={() => setEditing(true)}
                  className="rounded-lg bg-yellow-400 px-4 py-2 text-white transition-colors hover:bg-yellow-500"
                >
                  Bewerken
                </button>
              </div>
            </div>
          )}
        </div>
      </PageContainer>
    </div>
  );
}
