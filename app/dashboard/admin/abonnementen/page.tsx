'use client';

import { useEffect,useState } from 'react';
import { useRouter } from 'next/navigation';

import { organizationSubscriptionService,subscriptionPlanService } from '@/lib/database';
import AdminHeader from '@/components/layout/AdminHeader';
import DashboardTable from '@/components/dashboard/DashboardTable';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import SectionTitle from '@/components/layout/SectionTitle';
import StandardModal from '@/components/modals/StandardModal';

import type {
  OrganizationSubscriptionFormData,
  OrganizationSubscriptionWithDetails,
  OrganizationWithSubscription,
  SubscriptionPlan,
} from '@/lib/types';

export default function AbonnementenPage() {
  const router = useRouter();
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [organizations, setOrganizations] = useState<OrganizationWithSubscription[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Modal state
  const [showModal, setShowModal] = useState(false);
  const [selectedOrganization, setSelectedOrganization] =
    useState<OrganizationWithSubscription | null>(null);
  const [modalFormData, setModalFormData] = useState<OrganizationSubscriptionFormData>({
    plan_id: '',
    start_datum: '',
    eind_datum: '',
    status: 'actief',
    custom_price_per_pax: null,
  });
  // Use string value for custom_price_per_pax input to allow clearing
  const [customPricePerPaxInput, setCustomPricePerPaxInput] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState('');
  const [modalSuccess, setModalSuccess] = useState('');

  useEffect(() => {
    const loadData = async () => {
      try {
        setLoading(true);
        setError('');

        console.log('Loading subscription data...');

        // Load subscription plans
        const plansData = await subscriptionPlanService.getAll();
        console.log('Plans loaded:', plansData);
        setPlans(plansData);

        // Load organizations with subscriptions
        const organizationsData =
          await organizationSubscriptionService.getAllOrganizationsWithSubscriptions();
        console.log('Organizations with subscriptions loaded:', organizationsData);
        setOrganizations(organizationsData);
      } catch (err) {
        console.error('Error loading subscription data:', err);
        setError('Er is een fout opgetreden bij het laden van de abonnementsgegevens.');
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, []);

  const formatPrice = (price: number) => {
    return `€${price.toFixed(0)}`;
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('nl-NL', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  };

  const formatOrganisatoren = (count: number) => {
    return count === -1 ? 'Onbeperkt' : count.toString();
  };

  const formatActieveReizen = (count: number) => {
    return count === -1 ? 'Onbeperkt' : count.toString();
  };

  const planColumns = [
    {
      header: 'Naam',
      render: (item: SubscriptionPlan) => (
        <span className="font-medium text-gray-900">{item.naam}</span>
      ),
    },
    {
      header: 'Prijs',
      render: (item: SubscriptionPlan) => (
        <span className="text-gray-900">{formatPrice(item.prijs)}</span>
      ),
    },
    {
      header: 'Prijs per pelgrim',
      render: (item: SubscriptionPlan) => (
        <span className="text-gray-900">€{item.price_per_pax?.toFixed(2) || '0.00'}</span>
      ),
    },
    {
      header: 'Organisatoren',
      render: (item: SubscriptionPlan) => (
        <span className="text-gray-900">{formatOrganisatoren(item.organisatoren)}</span>
      ),
    },
    {
      header: 'Actieve reizen',
      render: (item: SubscriptionPlan) => (
        <span className="text-gray-900">{formatActieveReizen(item.actieve_reizen)}</span>
      ),
    },
    {
      header: 'E-mail support',
      render: (item: SubscriptionPlan) => (
        <span className="text-gray-900">{item.email_support}</span>
      ),
    },
    {
      header: '24/7 support',
      render: (item: SubscriptionPlan) => (
        <span className="text-gray-900">{item.support_24_7 ? 'Ja' : 'Nee'}</span>
      ),
    },
  ];

  const handlePlanRowClick = (item: SubscriptionPlan) => {
    router.push(`/dashboard/admin/abonnementen/plan/${item.id}`);
  };

  const openModal = (organization: OrganizationWithSubscription) => {
    setSelectedOrganization(organization);
    setModalFormData({
      plan_id: organization.subscription?.plan_id || '',
      start_datum: organization.subscription?.start_datum || '',
      eind_datum: organization.subscription?.eind_datum || '',
      status: organization.subscription?.status || 'actief',
      custom_price_per_pax: organization.subscription?.custom_price_per_pax || null,
    });
    setCustomPricePerPaxInput(organization.subscription?.custom_price_per_pax?.toString() || '');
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
    if (!selectedOrganization) {return;}

    try {
      setSaving(true);
      setModalError('');
      setModalSuccess('');

      // Convert custom_price_per_pax input to number or null
      const customPricePerPax =
        customPricePerPaxInput.trim() === '' ? null : parseFloat(customPricePerPaxInput) || null;

      if (customPricePerPax !== null && customPricePerPax < 0) {
        setModalError('Prijs per pelgrim (Override) moet een positief getal zijn of leeg blijven.');
        setSaving(false);
        return;
      }

      const submitData: OrganizationSubscriptionFormData = {
        ...modalFormData,
        custom_price_per_pax: customPricePerPax,
      };

      let enforcementResult = null;

      if (selectedOrganization.subscription) {
        // Update existing subscription
        const result = (await organizationSubscriptionService.update(
          selectedOrganization.subscription.id,
          submitData,
        )) as any;
        enforcementResult = result.enforcementResult;
      } else {
        // Check if subscription already exists for this organization and plan
        const existingSubscription = await organizationSubscriptionService.getByOrganisatieId(
          selectedOrganization.organisatie.id,
        );

        if (
          existingSubscription &&
          existingSubscription.plan_id === submitData.plan_id &&
          existingSubscription.start_datum === submitData.start_datum
        ) {
          // Update existing subscription instead of creating new one
          const result = (await organizationSubscriptionService.update(
            existingSubscription.id,
            submitData,
          )) as any;
          enforcementResult = result.enforcementResult;
        } else {
          // Create new subscription
          await organizationSubscriptionService.create(
            submitData,
            selectedOrganization.organisatie.id,
          );
        }
      }

      // Reload data
      const organizationsData =
        await organizationSubscriptionService.getAllOrganizationsWithSubscriptions();
      setOrganizations(organizationsData);

      // Show success message with enforcement info if applicable
      let successMessage = 'Abonnement succesvol bijgewerkt.';
      if (enforcementResult && enforcementResult.deactivated > 0) {
        successMessage += ` ${enforcementResult.message}`;
      }

      setModalSuccess(successMessage);
      setTimeout(() => {
        closeModal();
      }, 3000); // Give more time to read the enforcement message
    } catch (err) {
      console.error('Error saving subscription:', err);
      setModalError('Er is een fout opgetreden bij het opslaan van het abonnement.');
    } finally {
      setSaving(false);
    }
  };

  const formatDateForInput = (dateString: string) => {
    return new Date(dateString).toISOString().split('T')[0];
  };

  const columns = [
    {
      header: 'Organisatie',
      render: (item: OrganizationWithSubscription) => (
        <span className="font-medium text-gray-900">{item.organisatie.bedrijfsnaam}</span>
      ),
      className: 'text-left',
    },
    {
      header: 'Plan',
      render: (item: OrganizationWithSubscription) => (
        <span className="text-gray-900">{item.subscription?.plan?.naam || 'Geen abonnement'}</span>
      ),
      className: 'text-left',
    },
    {
      header: 'Status',
      render: (item: OrganizationWithSubscription) =>
        item.subscription ? (
          <span
            className={`inline-flex rounded-full px-3 py-1 text-base font-medium ${
              item.subscription.status === 'actief'
                ? 'bg-green-100 text-green-800'
                : item.subscription.status === 'verlopen'
                  ? 'bg-red-100 text-red-800'
                  : item.subscription.status === 'geannuleerd'
                    ? 'bg-gray-100 text-gray-800'
                    : 'bg-yellow-100 text-yellow-800'
            }`}
          >
            {item.subscription.status.charAt(0).toUpperCase() + item.subscription.status.slice(1)}
          </span>
        ) : (
          <span className="inline-flex rounded-full bg-gray-100 px-3 py-1 text-base font-medium text-gray-800">
            Geen abonnement
          </span>
        ),
      className: 'text-left',
    },
    {
      header: 'Looptijd',
      render: (item: OrganizationWithSubscription) =>
        item.subscription ? (
          <span className="text-gray-900">
            {formatDate(item.subscription.start_datum)} - {formatDate(item.subscription.eind_datum)}
          </span>
        ) : (
          <span className="text-gray-400">-</span>
        ),
      className: 'text-left',
    },
    {
      header: 'Prijs',
      render: (item: OrganizationWithSubscription) =>
        item.subscription?.plan ? (
          <>
            {item.subscription.custom_price_per_pax !== null ? (
              <>
                €{item.subscription.custom_price_per_pax.toFixed(2)}
                <span className="ml-1 text-xs text-gray-500">(Override)</span>
              </>
            ) : (
              <>€{item.subscription.plan.price_per_pax.toFixed(2)}</>
            )}
          </>
        ) : (
          <span className="text-gray-400">-</span>
        ),
      className: 'text-left',
    },
  ];

  const handleRowClick = (item: OrganizationWithSubscription) => {
    openModal(item);
  };

  if (loading) {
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

  return (
    <div className="min-h-screen bg-gray-50">
      <AdminHeader currentPage="abonnementen" />

      <PageContainer>
        {error && (
          <div className="mb-6 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-red-600">
            {error}
          </div>
        )}

        {/* Plannen Section */}
        <div className="mb-12">
          <div className="mb-8 flex items-center justify-between">
            <SectionTitle title="Plannen" className="mb-0" />
            <button
              onClick={() => router.push('/dashboard/admin/abonnementen/plan/nieuw')}
              className="rounded-lg bg-yellow-400 px-4 py-2 text-white transition-colors hover:bg-yellow-500"
            >
              Nieuw plan
            </button>
          </div>

          {plans.length === 0 ? (
            <div className="rounded-lg border border-gray-200 bg-white p-12 text-center text-gray-500 shadow-sm">
              <div className="flex flex-col items-center">
                <svg
                  className="mb-4 h-12 w-12 text-gray-300"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                  />
                </svg>
                <p className="mb-2 text-lg font-medium">Geen plannen gevonden</p>
                <p className="text-sm">Er zijn nog geen abonnementsplannen aangemaakt.</p>
              </div>
            </div>
          ) : (
            <DashboardTable
              data={plans}
              columns={planColumns}
              loading={loading}
              onRowClick={handlePlanRowClick}
              getRowId={(item) => item.id}
            />
          )}
        </div>

        {/* Abonnementsbeheer voor organisaties Section */}
        <div>
          <SectionTitle title="Lopende abonnementen" className="mb-8" />

          {organizations.length === 0 ? (
            <div className="rounded-lg border border-gray-200 bg-white p-12 text-center text-gray-500 shadow-sm">
              <div className="flex flex-col items-center">
                <svg
                  className="mb-4 h-12 w-12 text-gray-300"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"
                  />
                </svg>
                <p className="mb-2 text-lg font-medium">Geen organisaties gevonden</p>
                <p className="text-sm">Er zijn nog geen organisaties aangemaakt.</p>
              </div>
            </div>
          ) : (
            <DashboardTable
              data={organizations}
              columns={columns}
              onRowClick={handleRowClick}
              loading={loading}
              getRowId={(item) => item.organisatie.id}
            />
          )}
        </div>
      </PageContainer>

      {/* Modal */}
      <StandardModal
        isOpen={showModal && selectedOrganization !== null}
        title={selectedOrganization?.organisatie.bedrijfsnaam || ''}
        onClose={closeModal}
        showCloseButton={false}
        maxWidth="md"
      >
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
                    onChange={(e) =>
                      setModalFormData({ ...modalFormData, plan_id: e.target.value })
                    }
                    className="mr-2"
                  />
                  <span className="text-sm">{plan.naam}</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-gray-700">Startdatum</label>
            <input
              type="date"
              value={modalFormData.start_datum ? formatDateForInput(modalFormData.start_datum) : ''}
              onChange={(e) => {
                const startDate = e.target.value;
                if (startDate) {
                  // Calculate end date (1 year later)
                  const start = new Date(startDate);
                  const end = new Date(start);
                  end.setFullYear(end.getFullYear() + 1);

                  setModalFormData({
                    ...modalFormData,
                    start_datum: startDate,
                    eind_datum: end.toISOString().split('T')[0],
                  });
                } else {
                  setModalFormData({ ...modalFormData, start_datum: startDate });
                }
              }}
              className="w-full rounded-md border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-gray-700">Einddatum</label>
            <input
              type="date"
              value={modalFormData.eind_datum ? formatDateForInput(modalFormData.eind_datum) : ''}
              onChange={(e) => setModalFormData({ ...modalFormData, eind_datum: e.target.value })}
              className="w-full rounded-md border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-gray-700">Status</label>
            <select
              value={modalFormData.status}
              onChange={(e) =>
                setModalFormData({ ...modalFormData, status: e.target.value as any })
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
            onClick={closeModal}
            className="rounded-md bg-gray-300 px-4 py-2 text-gray-700 transition-colors hover:bg-gray-400"
          >
            Annuleren
          </button>
          <button
            onClick={handleModalSave}
            disabled={saving}
            className="rounded-md bg-yellow-400 px-4 py-2 text-white transition-colors hover:bg-yellow-500 disabled:opacity-50"
          >
            {saving ? 'Opslaan...' : 'Opslaan'}
          </button>
        </div>
      </StandardModal>
    </div>
  );
}
