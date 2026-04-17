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

interface RawAlert {
  id: string;
  organisatie_id: string;
  category: string;
  urgency: AlertUrgency;
  message: string;
  action_link: string | null;
  is_resolved: boolean;
  resolved_at: string | null;
  resolved_by: string | null;
  created_at: string;
}

interface ResolvedByUser {
  auth_user_id: string;
  voornaam: string | null;
}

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

const VALID_CATEGORIES: AlertCategory[] = [
  'Financieel',
  'Operationeel',
  'Documentatie',
  'PaymentFailed',
];

const parseValidCategory = (param: string | null): AlertCategory | null => {
  if (!param) {
    return null;
  }
  return VALID_CATEGORIES.includes(param as AlertCategory) ? (param as AlertCategory) : null;
};

const mapRawAlertCategory = (rawCategory: string): AlertCategory => {
  if (rawCategory === 'payment_failed') {
    return 'PaymentFailed';
  }
  return (rawCategory.charAt(0).toUpperCase() +
    rawCategory.slice(1).toLowerCase()) as AlertCategory;
};

const transformRawAlerts = (
  rawAlerts: RawAlert[],
  userDataMap: Record<string, { voornaam: string | null }>,
): Alert[] => {
  return rawAlerts.map((rawAlert: RawAlert) => ({
    ...rawAlert,
    category: mapRawAlertCategory(rawAlert.category),
    resolved_by_user: rawAlert.resolved_by ? userDataMap[rawAlert.resolved_by] || null : null,
  }));
};

const buildAlertUpdateData = (isCurrentlyResolved: boolean, userId: string) => {
  if (isCurrentlyResolved) {
    return { is_resolved: false, resolved_at: null, resolved_by: null };
  }
  return {
    is_resolved: true,
    resolved_at: new Date().toISOString(),
    resolved_by: userId,
  };
};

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
    const validCategory = parseValidCategory(searchParams.get('category'));
    if (validCategory) {
      setSelectedCategories([validCategory]);
    }
  }, [searchParams]);

  // Reset sorting when tab changes
  useEffect(() => {
    // Set default sort field based on active tab
    if (activeTab === 'actueel') {
      setSortField('created_at');
      setSortDirection('desc'); // Nieuw naar oud
    } else {
      setSortField('resolved_at');
      setSortDirection('desc'); // Nieuw naar oud
    }
  }, [activeTab]);

  const handleSort = (field: string) => {
    const isSameField = sortField === field;
    const newDirection = isSameField && sortDirection === 'asc' ? 'desc' : 'asc';

    setSortField(field);
    setSortDirection(isSameField ? newDirection : 'desc');
  };

  // Statistics
  const totalOpen = alerts.filter((alert) => !alert.is_resolved).length;
  const highUrgency = alerts.filter(
    (alert) => !alert.is_resolved && alert.urgency === 'hoog',
  ).length;

  const buildAlertsQuery = useCallback(
    (organisatieId: string) => {
      let query = supabase.from('org_alerts').select('*').eq('organisatie_id', organisatieId);

      if (activeTab === 'actueel') {
        query = query.eq('is_resolved', false);
      } else {
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
        query = query.eq('is_resolved', true).gte('resolved_at', thirtyDaysAgo.toISOString());
      }

      if (sortField && (sortField === 'created_at' || sortField === 'resolved_at')) {
        query = query.order(sortField, { ascending: sortDirection === 'asc' });
      } else if (activeTab === 'actueel') {
        query = query.order('created_at', { ascending: false });
      } else {
        query = query.order('resolved_at', { ascending: false });
      }

      return query;
    },
    [activeTab, sortField, sortDirection],
  );

  const fetchResolvedByUserMap = async (
    rawAlerts: RawAlert[],
  ): Promise<Record<string, { voornaam: string | null }>> => {
    const resolvedByUserIds = [
      ...new Set(
        rawAlerts
          .filter((alert: RawAlert) => alert.resolved_by)
          .map((alert: RawAlert) => alert.resolved_by),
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
      (acc: Record<string, { voornaam: string | null }>, resolvedUser: ResolvedByUser) => {
        acc[resolvedUser.auth_user_id] = { voornaam: resolvedUser.voornaam };
        return acc;
      },
      {},
    );
  };

  const filterBySelectedCategories = useCallback(
    (alertsToFilter: Alert[]): Alert[] => {
      if (selectedCategories.length === 0) {
        return alertsToFilter;
      }

      const categoryMap: Record<string, string> = {
        Financieel: 'financieel',
        Operationeel: 'operationeel',
        Documentatie: 'documentatie',
        PaymentFailed: 'payment_failed',
      };

      return alertsToFilter.filter((alert) => {
        const dbCategory = categoryMap[alert.category] || alert.category.toLowerCase();
        return selectedCategories.some((cat) => {
          const selectedDbCategory = categoryMap[cat] || cat.toLowerCase();
          return selectedDbCategory === dbCategory;
        });
      });
    },
    [selectedCategories],
  );

  const sortAlerts = useCallback(
    (alertsToSort: Alert[]): Alert[] => {
      if (sortField === 'created_at' || sortField === 'resolved_at') {
        const dateField = sortField;
        return [...alertsToSort].sort((alertA, alertB) => {
          const dateA = new Date(alertA[dateField] || 0).getTime();
          const dateB = new Date(alertB[dateField] || 0).getTime();
          return sortDirection === 'asc' ? dateA - dateB : dateB - dateA;
        });
      }

      if (activeTab !== 'actueel') {
        return alertsToSort;
      }

      const urgencyOrder: Record<AlertUrgency, number> = {
        hoog: 1,
        middel: 2,
        info: 3,
      };

      return [...alertsToSort].sort((alertA, alertB) => {
        const urgencyDiff = urgencyOrder[alertA.urgency] - urgencyOrder[alertB.urgency];
        if (urgencyDiff !== 0) {
          return urgencyDiff;
        }
        const dateA = new Date(alertA.created_at).getTime();
        const dateB = new Date(alertB.created_at).getTime();
        return dateB - dateA;
      });
    },
    [sortField, sortDirection, activeTab],
  );

  const loadAlerts = useCallback(
    async (organisatieId: string) => {
      setLoadingAlerts(true);
      try {
        const query = buildAlertsQuery(organisatieId);
        const { data, error } = await query;

        if (error) {
          console.error('Error loading alerts:', error);
          return;
        }

        const rawAlerts = (data || []) as RawAlert[];
        const userDataMap = await fetchResolvedByUserMap(rawAlerts);
        const transformed = transformRawAlerts(rawAlerts, userDataMap);
        const filtered = filterBySelectedCategories(transformed);
        const sorted = sortAlerts(filtered);

        setAlerts(sorted);
      } catch (loadError) {
        console.error('Error loading alerts:', loadError);
      } finally {
        setLoadingAlerts(false);
      }
    },
    [buildAlertsQuery, filterBySelectedCategories, sortAlerts],
  );

  useEffect(() => {
    const getUser = async () => {
      try {
        const {
          data: { user },
          error: _error,
        } = await supabase.auth.getUser();

        setUser(user);
        setLoading(false);

        if (!user) {
          router.push('/login');
          return;
        }

        const organisatorUser = await checkUserRole('organisator');

        if (!organisatorUser) {
          router.push('/login');
          return;
        }

        setOrganisatorUser(organisatorUser);
        await loadAlerts(organisatorUser.organisatie_id!);
      } catch (err) {
        console.error('Error getting user:', err);
        setLoading(false);
        router.push('/login');
      }
    };

    getUser();
  }, [router, loadAlerts]);

  useEffect(() => {
    if (organisatorUser?.organisatie_id) {
      loadAlerts(organisatorUser.organisatie_id);
    }
  }, [organisatorUser, loadAlerts]);

  const toggleAlertStatus = async (alertId: string, currentStatus: boolean) => {
    if (!user) {
      return;
    }

    try {
      const updateData = buildAlertUpdateData(currentStatus, user.id);
      const { error } = await supabase.from('org_alerts').update(updateData).eq('id', alertId);

      if (error) {
        console.error('Error toggling alert status:', error);
        return;
      }

      if (organisatorUser?.organisatie_id) {
        await loadAlerts(organisatorUser.organisatie_id);
      }
    } catch (toggleError) {
      console.error('Error toggling alert status:', toggleError);
    }
  };

  const getUrgencyBadge = (urgency: AlertUrgency) => {
    const styles = {
      hoog: { bg: 'bg-red-100', text: 'text-red-700', label: 'Hoog' },
      middel: { bg: 'bg-orange-100', text: 'text-orange-700', label: 'Middel' },
      info: { bg: 'bg-blue-100', text: 'text-blue-700', label: 'Info' },
    };
    const style = styles[urgency] || styles.info;
    return (
      <div className="flex items-center justify-center">
        <span
          className={`w-fit rounded-full px-3 py-1.5 text-base font-medium ${style.bg} ${style.text}`}
        >
          {style.label}
        </span>
      </div>
    );
  };

  const formatDate = (dateString: string | null) => {
    if (!dateString) {
      return '-';
    }
    const date = new Date(dateString);
    return date.toLocaleDateString('nl-NL', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const categories = VALID_CATEGORIES;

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
      field: activeTab === 'actueel' ? 'created_at' : 'resolved_at',
      sortable: true,
      render: (alert) => (
        <div>
          {activeTab === 'actueel' ? formatDate(alert.created_at) : formatDate(alert.resolved_at)}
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

  const renderAlertTable = () => {
    if (loadingAlerts) {
      return <DashboardTable data={[]} columns={columns} loading={true} showActionColumn={true} />;
    }

    if (alerts.length === 0) {
      const emptyMessage =
        activeTab === 'actueel' ? 'Geen openstaande meldingen' : 'Geen meldingen in de historie';
      return (
        <div className="rounded-lg border border-gray-200 bg-white p-8 text-center shadow-sm">
          <p className="text-gray-500">{emptyMessage}</p>
        </div>
      );
    }

    return (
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
    );
  };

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
              <button
                onClick={() => setActiveTab('actueel')}
                className={`border-b-2 px-1 py-4 text-base font-medium ${
                  activeTab === 'actueel'
                    ? 'border-yellow-500 text-yellow-600'
                    : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700'
                }`}
              >
                Actueel
              </button>
              <button
                onClick={() => setActiveTab('historie')}
                className={`border-b-2 px-1 py-4 text-base font-medium ${
                  activeTab === 'historie'
                    ? 'border-yellow-500 text-yellow-600'
                    : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700'
                }`}
              >
                Historie
              </button>
            </nav>
          </div>
        </div>

        {/* Category Filters */}
        <div className="mb-6">
          <div className="flex flex-wrap gap-2">
            {categories.map((category) => {
              const isSelected = selectedCategories.includes(category);
              return (
                <button
                  key={category}
                  onClick={() => {
                    if (isSelected) {
                      setSelectedCategories(selectedCategories.filter((cat) => cat !== category));
                    } else {
                      setSelectedCategories([...selectedCategories, category]);
                    }
                  }}
                  className={`rounded-lg px-4 py-2 text-base font-medium transition-colors ${
                    isSelected
                      ? 'bg-yellow-500 text-white'
                      : 'border border-gray-300 bg-white text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  {category === 'PaymentFailed' ? 'Mislukte betaling' : category}
                </button>
              );
            })}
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
        {renderAlertTable()}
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
