'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

import { Check } from 'lucide-react';

import { checkUserRole } from '@/lib/auth-utils';
import { supabase } from '@/lib/supabase/client';
import DashboardTable, { type Column } from '@/components/ui/DashboardTable';
import OrganisatorHeader from '@/components/ui/OrganisatorHeader';
import PageContainer from '@/components/ui/PageContainer';
import PageTitle from '@/components/ui/PageTitle';

import type { UserWithOrganisatie } from '@/lib/types';
import type { User } from '@supabase/supabase-js';

type AlertCategory = 'Financieel' | 'Operationeel' | 'Documentatie' | 'PaymentFailed';
type AlertUrgency = 'hoog' | 'middel' | 'info';
type AlertTab = 'actueel' | 'historie';

interface Alert {
  id: string;
  organisatie_id: string;
  category: AlertCategory;
  urgency: AlertUrgency;
  message: string;
  action_link: string | null;
  is_resolved: boolean;
  resolved_at: string | null;
  resolved_by: string | null;
  resolved_by_user: {
    voornaam: string | null;
  } | null;
  created_at: string;
}

async function fetchOrganisatorUser(): Promise<UserWithOrganisatie | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return null;
  }
  return checkUserRole('organisator');
}

const emptyMessages: Record<AlertTab, string> = {
  actueel: 'Geen openstaande meldingen',
  historie: 'Geen meldingen in de historie',
};

const VALID_CATEGORIES: AlertCategory[] = [
  'Financieel',
  'Operationeel',
  'Documentatie',
  'PaymentFailed',
];

function parseCategory(param: string | null): AlertCategory | null {
  if (!param) {
    return null;
  }
  return VALID_CATEGORIES.includes(param as AlertCategory) ? (param as AlertCategory) : null;
}

function formatDate(dateString: string | null): string {
  if (!dateString) {
    return '-';
  }
  return new Date(dateString).toLocaleDateString('nl-NL', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function buildAlertUpdateData(currentStatus: boolean, userId: string) {
  if (currentStatus) {
    return { is_resolved: false, resolved_at: null, resolved_by: null };
  }
  return {
    is_resolved: true,
    resolved_at: new Date().toISOString(),
    resolved_by: userId,
  };
}

const URGENCY_STYLES = {
  hoog: { bg: 'bg-red-100', text: 'text-red-700', label: 'Hoog' },
  middel: { bg: 'bg-orange-100', text: 'text-orange-700', label: 'Middel' },
  info: { bg: 'bg-blue-100', text: 'text-blue-700', label: 'Info' },
};

function getUrgencyBadge(urgency: AlertUrgency) {
  const style = URGENCY_STYLES[urgency] || URGENCY_STYLES.info;
  return (
    <div className="flex items-center justify-center">
      <span
        className={`w-fit rounded-full px-3 py-1.5 text-base font-medium ${style.bg} ${style.text}`}
      >
        {style.label}
      </span>
    </div>
  );
}

function mapDatabaseCategory(category: string): AlertCategory {
  if (category === 'payment_failed') {
    return 'PaymentFailed';
  }
  return (category.charAt(0).toUpperCase() + category.slice(1).toLowerCase()) as AlertCategory;
}

async function fetchResolvedByUsers(
  rawAlerts: Record<string, unknown>[],
): Promise<Record<string, { voornaam: string | null }>> {
  const resolvedByUserIds = [
    ...new Set(
      rawAlerts
        .filter((alert) => alert.resolved_by)
        .map((alert) => alert.resolved_by as string),
    ),
  ];

  if (resolvedByUserIds.length === 0) {
    return {};
  }

  const { data: usersData } = await supabase
    .from('users')
    .select('auth_user_id, voornaam')
    .in('auth_user_id', resolvedByUserIds);

  if (!usersData) {
    return {};
  }

  return usersData.reduce(
    (acc: Record<string, { voornaam: string | null }>, userData: Record<string, unknown>) => {
      acc[userData.auth_user_id as string] = { voornaam: userData.voornaam as string | null };
      return acc;
    },
    {},
  );
}

interface SortOptions {
  field: string | null;
  direction: 'asc' | 'desc';
  tab: AlertTab;
}

function sortAlertsByDate(alertsList: Alert[], options: SortOptions): Alert[] {
  const { field, direction, tab } = options;
  if (field === 'created_at' || field === 'resolved_at') {
    const dateKey = field;
    return [...alertsList].sort((alertA, alertB) => {
      const dateA = new Date(alertA[dateKey] || 0).getTime();
      const dateB = new Date(alertB[dateKey] || 0).getTime();
      return direction === 'asc' ? dateA - dateB : dateB - dateA;
    });
  }

  if (tab === 'actueel') {
    const urgencyOrder: Record<AlertUrgency, number> = { hoog: 1, middel: 2, info: 3 };
    return [...alertsList].sort((alertA, alertB) => {
      const urgencyDiff = urgencyOrder[alertA.urgency] - urgencyOrder[alertB.urgency];
      if (urgencyDiff !== 0) {
        return urgencyDiff;
      }
      return new Date(alertB.created_at).getTime() - new Date(alertA.created_at).getTime();
    });
  }

  return alertsList;
}

const CATEGORY_MAP: Record<string, string> = {
  Financieel: 'financieel',
  Operationeel: 'operationeel',
  Documentatie: 'documentatie',
  PaymentFailed: 'payment_failed',
};

function filterAlertsByCategories(
  alertsList: Alert[],
  selected: AlertCategory[],
): Alert[] {
  if (selected.length === 0) {
    return alertsList;
  }

  return alertsList.filter((alert) => {
    const dbCategory = CATEGORY_MAP[alert.category] || alert.category.toLowerCase();
    return selected.some((cat) => {
      const selectedDbCategory = CATEGORY_MAP[cat] || cat.toLowerCase();
      return selectedDbCategory === dbCategory;
    });
  });
}

function toggleInList(
  list: AlertCategory[],
  item: AlertCategory,
): AlertCategory[] {
  return list.includes(item)
    ? list.filter((cat) => cat !== item)
    : [...list, item];
}

async function updateAlertStatus(
  alertId: string,
  currentStatus: boolean,
  userId: string,
): Promise<boolean> {
  const updateData = buildAlertUpdateData(currentStatus, userId);
  const { error } = await supabase.from('org_alerts').update(updateData).eq('id', alertId);
  if (error) {
    console.error('Error toggling alert status:', error);
    return false;
  }
  return true;
}

function TabButton({
  label,
  isActive,
  onClick,
}: {
  label: string;
  isActive: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`border-b-2 px-1 py-4 text-base font-medium ${
        isActive
          ? 'border-yellow-500 text-yellow-600'
          : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700'
      }`}
    >
      {label}
    </button>
  );
}

function MeldingenContent() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [organisatorUser, setOrganisatorUser] = useState<UserWithOrganisatie | null>(null);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [loadingAlerts, setLoadingAlerts] = useState(false);
  const [activeTab, setActiveTab] = useState<AlertTab>('actueel');
  const [selectedCategories, setSelectedCategories] = useState<AlertCategory[]>([]);
  const [sortField, setSortField] = useState<string | null>(null);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');
  const router = useRouter();
  const searchParams = useSearchParams();

  // Read URL parameter and set filter
  useEffect(() => {
    const category = parseCategory(searchParams.get('category'));
    if (category) {
      setSelectedCategories([category]);
    }
  }, [searchParams]);

  // Reset sorting when tab changes
  useEffect(() => {
    const defaultField = activeTab === 'actueel' ? 'created_at' : 'resolved_at';
    setSortField(defaultField);
    setSortDirection('desc');
  }, [activeTab]);

  const handleSort = (field: string) => {
    const newDirection = sortField === field && sortDirection === 'desc' ? 'asc' : 'desc';
    setSortField(field);
    setSortDirection(newDirection);
  };

  // Statistics
  const totalOpen = alerts.filter((alert) => !alert.is_resolved).length;
  const highUrgency = alerts.filter((alert) => !alert.is_resolved && alert.urgency === 'hoog').length;

  const loadAlerts = useCallback(
    async (organisatieId: string) => {
      setLoadingAlerts(true);
      try {
        let query = supabase.from('org_alerts').select('*').eq('organisatie_id', organisatieId);

        if (activeTab === 'actueel') {
          query = query.eq('is_resolved', false);
        } else {
          const thirtyDaysAgo = new Date();
          thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
          query = query.eq('is_resolved', true).gte('resolved_at', thirtyDaysAgo.toISOString());
        }

        const { data, error } = await query;

        if (error) {
          console.error('Error loading alerts:', error);
          return;
        }

        const rawAlerts = (data || []) as Record<string, unknown>[];
        const userDataMap = await fetchResolvedByUsers(rawAlerts);

        let transformedAlerts: Alert[] = rawAlerts.map((alert) => ({
          ...(alert as unknown as Alert),
          category: mapDatabaseCategory(alert.category as string),
          resolved_by_user: alert.resolved_by
            ? userDataMap[alert.resolved_by as string] || null
            : null,
        }));

        transformedAlerts = filterAlertsByCategories(transformedAlerts, selectedCategories);
        transformedAlerts = sortAlertsByDate(transformedAlerts, { field: sortField, direction: sortDirection, tab: activeTab });
        setAlerts(transformedAlerts);
      } catch (err) {
        console.error('Error loading alerts:', err);
      } finally {
        setLoadingAlerts(false);
      }
    },
    [activeTab, selectedCategories, sortField, sortDirection],
  );

  useEffect(() => {
    const initUser = async () => {
      try {
        const orgUser = await fetchOrganisatorUser();
        const {
          data: { user: authUser },
        } = await supabase.auth.getUser();

        setUser(authUser);
        setLoading(false);

        if (!orgUser) {
          router.push('/login');
          return;
        }

        setOrganisatorUser(orgUser);
        if (orgUser.organisatie_id) {
          await loadAlerts(orgUser.organisatie_id);
        }
      } catch (err) {
        console.error('Error getting user:', err);
        setLoading(false);
        router.push('/login');
      }
    };

    initUser();
  }, [router, loadAlerts]);

  useEffect(() => {
    if (organisatorUser?.organisatie_id) {
      loadAlerts(organisatorUser.organisatie_id);
    }
  }, [activeTab, selectedCategories, sortField, sortDirection, organisatorUser, loadAlerts]);

  const toggleAlertStatus = async (alertId: string, currentStatus: boolean) => {
    if (!user) {
      return;
    }

    try {
      const success = await updateAlertStatus(alertId, currentStatus, user.id);
      if (success && organisatorUser?.organisatie_id) {
        await loadAlerts(organisatorUser.organisatie_id);
      }
    } catch (error) {
      console.error('Error toggling alert status:', error);
    }
  };

  const categories: AlertCategory[] = [
    'Financieel',
    'Operationeel',
    'Documentatie',
    'PaymentFailed',
  ];

  const isActueel = activeTab === 'actueel';
  const dateField = isActueel ? 'created_at' : 'resolved_at';

  const columns: Column<Alert>[] = [
    {
      header: 'Urgentie',
      render: (alert) => getUrgencyBadge(alert.urgency),
      className: 'w-20',
    },
    {
      header: 'Melding',
      render: (alert) => (
        <div className="text-left">
          <div className="text-base font-medium break-words whitespace-normal text-gray-900">
            {alert.message}
          </div>
          <div className="mt-1 text-base text-gray-500">
            {alert.category === 'PaymentFailed'
              ? 'Mislukte betaling'
              : alert.category.charAt(0).toUpperCase() + alert.category.slice(1).toLowerCase()}
          </div>
        </div>
      ),
      className: 'text-left whitespace-normal',
    },
    {
      header: 'Datum',
      field: dateField,
      sortable: true,
      render: (alert) => (
        <div>
          {formatDate(alert[dateField])}
        </div>
      ),
    },
    {
      header: '', // Lege header voor checkbox kolom
      render: (alert) => {
        const isResolved = alert.is_resolved;
        return (
          <div className="flex justify-end">
            <button
              onClick={(e) => {
                e.stopPropagation();
                toggleAlertStatus(alert.id, alert.is_resolved);
              }}
              className="rounded-full p-1 transition-colors hover:bg-gray-100 focus:ring-2 focus:ring-amber-500 focus:ring-offset-2 focus:outline-none"
              title={isResolved ? 'Heropen melding' : 'Markeer als afgehandeld'}
            >
              <div
                className={`flex h-6 w-6 items-center justify-center rounded border-2 transition-colors ${
                  isResolved
                    ? 'border-amber-500 bg-amber-500 hover:border-amber-600 hover:bg-amber-600'
                    : 'border-gray-300 bg-white hover:border-amber-500'
                }`}
              >
                {isResolved && <Check className="h-4 w-4 text-white" strokeWidth={3} />}
              </div>
            </button>
          </div>
        );
      },
      className: 'w-12',
    },
  ];

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50">
        <div className="text-center">
          <p className="text-gray-500">Laden...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganisatorHeader currentPage="dashboard" />

      <PageContainer as="main">
        <PageTitle title="Meldingen" />

        {/* Statistics */}
        <div className="mb-6 grid max-w-3xl grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-lg border border-gray-200 bg-white p-4 text-center shadow-sm">
            <div className="mb-1 text-base font-medium text-gray-600">Totaal openstaand</div>
            <div className="text-3xl font-bold text-gray-900">{totalOpen}</div>
          </div>
          <div className="rounded-lg border border-gray-200 bg-white p-4 text-center shadow-sm">
            <div className="mb-1 text-base font-medium text-gray-600">Hoog urgent</div>
            <div className="text-3xl font-bold text-red-600">{highUrgency}</div>
          </div>
        </div>

        {/* Tabs */}
        <div className="mb-6">
          <div className="border-b border-gray-200">
            <nav className="-mb-px flex space-x-8">
              <TabButton
                label="Actueel"
                isActive={isActueel}
                onClick={() => setActiveTab('actueel')}
              />
              <TabButton
                label="Historie"
                isActive={!isActueel}
                onClick={() => setActiveTab('historie')}
              />
            </nav>
          </div>
        </div>

        {/* Category Filters */}
        <div className="mb-6">
          <div className="flex flex-wrap gap-2">
            {categories.map((category) => (
              <button
                key={category}
                onClick={() => setSelectedCategories(toggleInList(selectedCategories, category))}
                className={`rounded-lg px-4 py-2 text-base font-medium transition-colors ${
                  selectedCategories.includes(category)
                    ? 'bg-yellow-500 text-white'
                    : 'border border-gray-300 bg-white text-gray-700 hover:bg-gray-50'
                }`}
              >
                {category === 'PaymentFailed' ? 'Mislukte betaling' : category}
              </button>
            ))}
            {selectedCategories.length > 0 && (
              <button
                onClick={() => setSelectedCategories([])}
                className="rounded-lg px-4 py-2 text-base font-medium text-gray-600 hover:text-gray-800"
              >
                Wis filters
              </button>
            )}
          </div>
        </div>

        {/* Table */}
        {loadingAlerts && (
          <DashboardTable data={[]} columns={columns} loading={true} showActionColumn={true} />
        )}
        {!loadingAlerts && alerts.length === 0 && (
          <div className="rounded-lg border border-gray-200 bg-white p-8 text-center shadow-sm">
            <p className="text-gray-500">{emptyMessages[activeTab]}</p>
          </div>
        )}
        {!loadingAlerts && alerts.length > 0 && (
          <DashboardTable
            data={alerts}
            columns={columns}
            loading={false}
            showActionColumn={true}
            onSort={handleSort}
            sortField={sortField}
            sortDirection={sortDirection}
            onRowClick={(alert) => {
              if (alert.action_link) {
                router.push(alert.action_link);
              }
            }}
          />
        )}
      </PageContainer>
    </div>
  );
}

export default function MeldingenPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-gray-900" />
        </div>
      }
    >
      <MeldingenContent />
    </Suspense>
  );
}
