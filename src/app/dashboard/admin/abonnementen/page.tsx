'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

import { organizationSubscriptionService } from '@/lib/database';
import DashboardTable from '@/components/dashboard/DashboardTable';
import AdminHeader from '@/components/layout/AdminHeader';
import PageContainer from '@/components/layout/PageContainer';
import SectionTitle from '@/components/layout/SectionTitle';
import StandardModal from '@/components/modals/StandardModal';
import {
  useCreateOrganizationSubscription,
  useOrganizationsWithSubscriptions,
  usePlans,
  useUpdateOrganizationSubscription,
} from '@/hooks/queries/useSubscriptions';

import type {
  OrganizationSubscriptionFormData,
  OrganizationWithSubscription,
  SubscriptionPlan,
} from '@/lib/types';

type SubscriptionStatus = 'active' | 'inactive' | 'expired' | 'cancelled';

function formatSubscriptionStatusLabel(status: string): string {
  if (status === 'active') {
    return 'Actief';
  }
  if (status === 'inactive') {
    return 'Inactief';
  }
  if (status === 'expired') {
    return 'Verlopen';
  }
  if (status === 'cancelled') {
    return 'Geannuleerd';
  }
  return status;
}

interface SubscriptionUpdateResult {
  enforcementResult?: {
    deactivated: number;
    message: string;
  };
}

function getStatusBadgeClass(status: string): string {
  const statusClasses: Record<string, string> = {
    active: 'bg-green-100 text-green-800',
    expired: 'bg-red-100 text-red-800',
    cancelled: 'bg-gray-100 text-gray-800',
  };
  return statusClasses[status] || 'bg-yellow-100 text-yellow-800';
}

function formatPrice(price: number) {
  return `€${price.toFixed(0)}`;
}

function formatDate(dateString: string) {
  return new Date(dateString).toLocaleDateString('nl-NL', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function formatUnlimitedCount(count: number) {
  return count === -1 ? 'Onbeperkt' : count.toString();
}

function formatDateForInput(dateString: string) {
  return new Date(dateString).toISOString().split('T')[0];
}

const planColumns = [
  {
    header: 'Naam',
    render: (item: SubscriptionPlan) => (
      <span className="font-medium text-gray-900">{item.name}</span>
    ),
  },
  {
    header: 'Prijs',
    render: (item: SubscriptionPlan) => (
      <span className="text-gray-900">{formatPrice(item.price)}</span>
    ),
  },
  {
    header: 'Prijs per pelgrim',
    render: (item: SubscriptionPlan) => (
      <span className="text-gray-900">€{item.price_per_pax?.toFixed(2) || '0.00'}</span>
    ),
  },
  {
    header: 'Organisators',
    render: (item: SubscriptionPlan) => (
      <span className="text-gray-900">{formatUnlimitedCount(item.organizers)}</span>
    ),
  },
  {
    header: 'Actieve reizen',
    render: (item: SubscriptionPlan) => (
      <span className="text-gray-900">{formatUnlimitedCount(item.active_trips)}</span>
    ),
  },
  {
    header: 'E-mail support',
    render: (item: SubscriptionPlan) => <span className="text-gray-900">{item.email_support}</span>,
  },
  {
    header: '24/7 support',
    render: (item: SubscriptionPlan) => (
      <span className="text-gray-900">{item.support_24_7 ? 'Ja' : 'Nee'}</span>
    ),
  },
];

function renderSubscriptionStatus(item: OrganizationWithSubscription) {
  if (!item.subscription) {
    return (
      <span className="inline-flex rounded-full bg-gray-100 px-3 py-1 text-base font-medium text-gray-800">
        Geen abonnement
      </span>
    );
  }
  return (
    <span
      className={`inline-flex rounded-full px-3 py-1 text-base font-medium ${getStatusBadgeClass(item.subscription.status)}`}
    >
      {formatSubscriptionStatusLabel(item.subscription.status)}
    </span>
  );
}

function renderSubscriptionPrice(item: OrganizationWithSubscription) {
  if (!item.subscription?.plan) {
    return <span className="text-gray-400">-</span>;
  }
  if (item.subscription.custom_price_per_pax !== null) {
    return (
      <>
        €{item.subscription.custom_price_per_pax.toFixed(2)}
        <span className="ml-1 text-xs text-gray-500">(Override)</span>
      </>
    );
  }
  return <>€{item.subscription.plan.price_per_pax.toFixed(2)}</>;
}

const orgColumns = [
  {
    header: 'Organisatie',
    render: (item: OrganizationWithSubscription) => (
      <span className="font-medium text-gray-900">{item.organization.company_name}</span>
    ),
    className: 'text-left',
  },
  {
    header: 'Plan',
    render: (item: OrganizationWithSubscription) => (
      <span className="text-gray-900">{item.subscription?.plan?.name || 'Geen abonnement'}</span>
    ),
    className: 'text-left',
  },
  {
    header: 'Status',
    render: renderSubscriptionStatus,
    className: 'text-left',
  },
  {
    header: 'Looptijd',
    render: (item: OrganizationWithSubscription) =>
      item.subscription ? (
        <span className="text-gray-900">
          {formatDate(item.subscription.start_date)} - {formatDate(item.subscription.end_date)}
        </span>
      ) : (
        <span className="text-gray-400">-</span>
      ),
    className: 'text-left',
  },
  {
    header: 'Prijs',
    render: renderSubscriptionPrice,
    className: 'text-left',
  },
];

function buildModalFormData(
  organization: OrganizationWithSubscription,
): OrganizationSubscriptionFormData {
  if (!organization.subscription) {
    return {
      plan_id: '',
      start_date: '',
      end_date: '',
      status: 'active',
      custom_price_per_pax: null,
    };
  }
  const sub = organization.subscription;
  return {
    plan_id: sub.plan_id,
    start_date: sub.start_date,
    end_date: sub.end_date,
    status: sub.status,
    custom_price_per_pax: sub.custom_price_per_pax,
  };
}

function getCustomPriceInput(organization: OrganizationWithSubscription): string {
  return organization.subscription?.custom_price_per_pax?.toString() || '';
}

function isInvalidCustomPrice(price: number | null): boolean {
  return price !== null && price < 0;
}

function parseCustomPriceInput(input: string): number | null {
  const trimmed = input.trim();
  if (trimmed === '') {
    return null;
  }
  return parseFloat(trimmed) || null;
}

function buildSuccessMessage(enforcementResult: SubscriptionUpdateResult['enforcementResult']) {
  let message = 'Abonnement succesvol bijgewerkt.';
  if (enforcementResult && enforcementResult.deactivated > 0) {
    message += ` ${enforcementResult.message}`;
  }
  return message;
}

function EmptyState({ icon, title, subtitle }: { icon: string; title: string; subtitle: string }) {
  const iconPaths: Record<string, string> = {
    document:
      'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z',
    building:
      'M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4',
  };
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-12 text-center text-gray-500 shadow-sm">
      <div className="flex flex-col items-center">
        <svg
          className="mb-4 h-12 w-12 text-gray-300"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={iconPaths[icon]} />
        </svg>
        <p className="mb-2 text-lg font-medium">{title}</p>
        <p className="text-sm">{subtitle}</p>
      </div>
    </div>
  );
}

function PlansSection({
  plans,
  loading,
  onRowClick,
  onNewPlan,
}: {
  plans: SubscriptionPlan[];
  loading: boolean;
  onRowClick: (item: SubscriptionPlan) => void;
  onNewPlan: () => void;
}) {
  return (
    <div className="mb-12">
      <div className="mb-8 flex items-center justify-between">
        <SectionTitle title="Plannen" className="mb-0" />
        <button
          onClick={onNewPlan}
          className="rounded-lg bg-yellow-400 px-4 py-2 text-white transition-colors hover:bg-yellow-500"
        >
          Nieuw plan
        </button>
      </div>
      {plans.length === 0 ? (
        <EmptyState
          icon="document"
          title="Geen plannen gevonden"
          subtitle="Er zijn nog geen abonnementsplannen aangemaakt."
        />
      ) : (
        <DashboardTable
          data={plans}
          columns={planColumns}
          loading={loading}
          onRowClick={onRowClick}
          getRowId={(item) => item.id}
        />
      )}
    </div>
  );
}

function OrganizationsSection({
  organizations,
  loading,
  onRowClick,
}: {
  organizations: OrganizationWithSubscription[];
  loading: boolean;
  onRowClick: (item: OrganizationWithSubscription) => void;
}) {
  return (
    <div>
      <SectionTitle title="Lopende abonnementen" className="mb-8" />
      {organizations.length === 0 ? (
        <EmptyState
          icon="building"
          title="Geen organisaties gevonden"
          subtitle="Er zijn nog geen organisaties aangemaakt."
        />
      ) : (
        <DashboardTable
          data={organizations}
          columns={orgColumns}
          onRowClick={onRowClick}
          loading={loading}
          getRowId={(item) => item.organization.id}
        />
      )}
    </div>
  );
}

function SubscriptionModalContent({
  plans,
  modalFormData,
  setModalFormData,
  customPricePerPaxInput,
  setCustomPricePerPaxInput,
  modalError,
  modalSuccess,
  saving,
  onSave,
  onClose,
}: {
  plans: SubscriptionPlan[];
  modalFormData: OrganizationSubscriptionFormData;
  setModalFormData: (data: OrganizationSubscriptionFormData) => void;
  customPricePerPaxInput: string;
  setCustomPricePerPaxInput: (value: string) => void;
  modalError: string;
  modalSuccess: string;
  saving: boolean;
  onSave: () => void;
  onClose: () => void;
}) {
  const handleStartDateChange = (startDate: string) => {
    if (!startDate) {
      setModalFormData({ ...modalFormData, start_date: startDate });
      return;
    }
    const start = new Date(startDate);
    const end = new Date(start);
    end.setFullYear(end.getFullYear() + 1);
    setModalFormData({
      ...modalFormData,
      start_date: startDate,
      end_date: end.toISOString().split('T')[0],
    });
  };

  return (
    <>
      {modalError && (
        <div className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
          {modalError}
        </div>
      )}

      {modalSuccess && (
        <div className="mb-4 rounded-md border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-600">
          {modalSuccess}
        </div>
      )}

      <div className="space-y-4">
        <div>
          <label className="mb-2 block text-sm font-medium text-gray-700">Plan</label>
          <div className="space-y-2">
            {plans.map((plan) => (
              <label key={plan.id} className="flex items-center">
                <input
                  type="radio"
                  name="plan"
                  value={plan.id}
                  checked={modalFormData.plan_id === plan.id}
                  onChange={(e) => setModalFormData({ ...modalFormData, plan_id: e.target.value })}
                  className="mr-2"
                />
                <span className="text-sm">{plan.name}</span>
              </label>
            ))}
          </div>
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium text-gray-700">Startdatum</label>
          <input
            type="date"
            value={modalFormData.start_date ? formatDateForInput(modalFormData.start_date) : ''}
            onChange={(e) => handleStartDateChange(e.target.value)}
            className="w-full rounded-md border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400 focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium text-gray-700">Einddatum</label>
          <input
            type="date"
            value={modalFormData.end_date ? formatDateForInput(modalFormData.end_date) : ''}
            onChange={(e) => setModalFormData({ ...modalFormData, end_date: e.target.value })}
            className="w-full rounded-md border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400 focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium text-gray-700">Status</label>
          <select
            value={modalFormData.status}
            onChange={(e) =>
              setModalFormData({
                ...modalFormData,
                status: e.target.value as SubscriptionStatus,
              })
            }
            className="w-full rounded-md border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400 focus:outline-none"
          >
            <option value="active">Actief</option>
            <option value="inactive">Inactief</option>
            <option value="expired">Verlopen</option>
            <option value="cancelled">Geannuleerd</option>
          </select>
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

      <div className="mt-6 flex justify-end space-x-3">
        <button
          onClick={onClose}
          className="rounded-md bg-gray-300 px-4 py-2 text-gray-700 transition-colors hover:bg-gray-400"
        >
          Annuleren
        </button>
        <button
          onClick={onSave}
          disabled={saving}
          className="rounded-md bg-yellow-400 px-4 py-2 text-white transition-colors hover:bg-yellow-500 disabled:opacity-50"
        >
          {saving ? 'Opslaan...' : 'Opslaan'}
        </button>
      </div>
    </>
  );
}

/** Display name for the organization currently open in the subscription modal. */
function getSelectedOrganizationName(
  selectedOrganization: OrganizationWithSubscription | null,
): string {
  return selectedOrganization?.organization.company_name || '';
}

/** Whether the subscription modal should be rendered as open. */
function isSubscriptionModalOpen(
  showModal: boolean,
  selectedOrganization: OrganizationWithSubscription | null,
): boolean {
  return showModal && selectedOrganization !== null;
}

function AbonnementenLoadingSkeleton() {
  return (
    <div className="min-h-screen bg-gray-50">
      <AdminHeader currentPage="abonnementen" />
      <PageContainer>
        <div className="animate-pulse">
          <div className="mb-8 h-8 w-48 rounded bg-gray-200"></div>
          <div className="mb-8 rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
            <div className="mb-4 h-6 w-32 rounded bg-gray-200"></div>
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-4 rounded bg-gray-200"></div>
              ))}
            </div>
          </div>
        </div>
      </PageContainer>
    </div>
  );
}

export default function AbonnementenPage() {
  const router = useRouter();
  const plansQuery = usePlans();
  const organizationsQuery = useOrganizationsWithSubscriptions();
  const updateSubscription = useUpdateOrganizationSubscription();
  const createSubscription = useCreateOrganizationSubscription();
  const plans = plansQuery.data ?? [];
  const organizations = organizationsQuery.data ?? [];
  const loading = plansQuery.isPending || organizationsQuery.isPending;
  const error =
    plansQuery.error || organizationsQuery.error
      ? 'Er is een fout opgetreden bij het laden van de abonnementsgegevens.'
      : '';

  // Modal state
  const [showModal, setShowModal] = useState(false);
  const [selectedOrganization, setSelectedOrganization] =
    useState<OrganizationWithSubscription | null>(null);
  const [modalFormData, setModalFormData] = useState<OrganizationSubscriptionFormData>({
    plan_id: '',
    start_date: '',
    end_date: '',
    status: 'active',
    custom_price_per_pax: null,
  });
  // Use string value for custom_price_per_pax input to allow clearing
  const [customPricePerPaxInput, setCustomPricePerPaxInput] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState('');
  const [modalSuccess, setModalSuccess] = useState('');

  const handlePlanRowClick = (item: SubscriptionPlan) => {
    router.push(`/dashboard/admin/abonnementen/plan/${item.id}`);
  };

  const openModal = (organization: OrganizationWithSubscription) => {
    setSelectedOrganization(organization);
    setModalFormData(buildModalFormData(organization));
    setCustomPricePerPaxInput(getCustomPriceInput(organization));
    setModalError('');
    setModalSuccess('');
    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    setSelectedOrganization(null);
    setCustomPricePerPaxInput('');
    setModalError('');
    setModalSuccess('');
  };

  const handleModalSave = async () => {
    if (!selectedOrganization) {
      return;
    }

    const customPricePerPax = parseCustomPriceInput(customPricePerPaxInput);
    if (isInvalidCustomPrice(customPricePerPax)) {
      setModalError('Prijs per pelgrim (Override) moet een positief getal zijn of leeg blijven.');
      return;
    }

    try {
      setSaving(true);
      setModalError('');
      setModalSuccess('');

      const submitData: OrganizationSubscriptionFormData = {
        ...modalFormData,
        custom_price_per_pax: customPricePerPax,
      };

      const organizationId = selectedOrganization.organization.id;
      let enforcementResult: SubscriptionUpdateResult['enforcementResult'];

      if (selectedOrganization.subscription) {
        const result = (await updateSubscription.mutateAsync({
          subscriptionId: selectedOrganization.subscription.id,
          organizationId,
          formData: submitData,
        })) as SubscriptionUpdateResult;
        enforcementResult = result.enforcementResult;
      } else {
        const existing = await organizationSubscriptionService.getByOrganizationId(organizationId);
        const isDuplicate =
          existing &&
          existing.plan_id === submitData.plan_id &&
          existing.start_date === submitData.start_date;

        if (isDuplicate) {
          const result = (await updateSubscription.mutateAsync({
            subscriptionId: existing.id,
            organizationId,
            formData: submitData,
          })) as SubscriptionUpdateResult;
          enforcementResult = result.enforcementResult;
        } else {
          await createSubscription.mutateAsync({ organizationId, formData: submitData });
        }
      }

      setModalSuccess(buildSuccessMessage(enforcementResult));
      setTimeout(() => closeModal(), 3000);
    } catch {
      setModalError('Er is een fout opgetreden bij het opslaan van het abonnement.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <AbonnementenLoadingSkeleton />;
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <AdminHeader currentPage="abonnementen" />

      <PageContainer>
        {error && (
          <div className="mb-6 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-red-600">
            {error}
          </div>
        )}

        <PlansSection
          plans={plans}
          loading={loading}
          onRowClick={handlePlanRowClick}
          onNewPlan={() => router.push('/dashboard/admin/abonnementen/plan/nieuw')}
        />

        <OrganizationsSection
          organizations={organizations}
          loading={loading}
          onRowClick={openModal}
        />
      </PageContainer>

      <StandardModal
        isOpen={isSubscriptionModalOpen(showModal, selectedOrganization)}
        title={getSelectedOrganizationName(selectedOrganization)}
        onClose={closeModal}
        showCloseButton={false}
        maxWidth="md"
      >
        <SubscriptionModalContent
          plans={plans}
          modalFormData={modalFormData}
          setModalFormData={setModalFormData}
          customPricePerPaxInput={customPricePerPaxInput}
          setCustomPricePerPaxInput={setCustomPricePerPaxInput}
          modalError={modalError}
          modalSuccess={modalSuccess}
          saving={saving}
          onSave={handleModalSave}
          onClose={closeModal}
        />
      </StandardModal>
    </div>
  );
}
