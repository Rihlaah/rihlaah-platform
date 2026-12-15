'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { Check } from 'lucide-react';

import {
  matchesSelectedCategories,
  normalizeCategory,
  VALID_CATEGORIES,
} from '@/lib/utils/alert-category-filter';
import { resolveAlertNavigationTarget } from '@/lib/visa/visa-alert-navigation';
import DashboardTable, { type Column } from '@/components/dashboard/DashboardTable';
import OrganizerHeader from '@/components/layout/OrganizerHeader';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import LocalDateTime from '@/components/time-zone/LocalDateTime';
import { useAlerts, useResolveAlert } from '@/hooks/queries/useAlerts';
import { useCurrentUser } from '@/hooks/queries/useCurrentUser';
import { useDashboardGuard } from '@/hooks/useDashboardGuard';

import type { Translate } from '@/lib/i18n/translate';
import type { UserWithOrganization } from '@/lib/types';
import type { AlertCategory } from '@/lib/utils/alert-category-filter';

type AlertUrgency = 'high' | 'medium' | 'info';
type AlertTab = 'actueel' | 'historie';

interface Alert {
  id: string;
  organization_id: string;
  category: AlertCategory;
  urgency: AlertUrgency;
  title?: string | null;
  trip_id?: string | null;
  pilgrim_id?: string | null;
  message: string;
  action_link: string | null;
  is_resolved: boolean;
  resolved_at: string | null;
  resolved_by: string | null;
  resolved_by_user: {
    first_name: string | null;
  } | null;
  created_at: string;
}

interface RawAlertRow {
  resolved_by?: string | null;
  category: string;
  [key: string]: unknown;
}

// The category codes are stored values (Dutch words); only the label shown is translated.
function getCategoryLabel(category: AlertCategory, translate: Translate): string {
  return VALID_CATEGORIES.includes(category) ? translate(`categories.${category}`) : category;
}

function sortByDate(
  alerts: Alert[],
  dateField: 'created_at' | 'resolved_at',
  direction: 'asc' | 'desc',
): Alert[] {
  return [...alerts].sort((alertA, alertB) => {
    const dateA = new Date(alertA[dateField] ?? 0).getTime();
    const dateB = new Date(alertB[dateField] ?? 0).getTime();
    return direction === 'asc' ? dateA - dateB : dateB - dateA;
  });
}

function sortByUrgencyThenDate(alerts: Alert[]): Alert[] {
  const urgencyOrder: Record<AlertUrgency, number> = { high: 1, medium: 2, info: 3 };
  return [...alerts].sort((alertA, alertB) => {
    const urgencyDiff = urgencyOrder[alertA.urgency] - urgencyOrder[alertB.urgency];
    if (urgencyDiff !== 0) {
      return urgencyDiff;
    }
    return new Date(alertB.created_at).getTime() - new Date(alertA.created_at).getTime();
  });
}

interface SortOptions {
  sortField: string | null;
  sortDirection: 'asc' | 'desc';
  activeTab: AlertTab;
}

function applyClientSideSort(alerts: Alert[], options: SortOptions): Alert[] {
  const { sortField, sortDirection, activeTab } = options;
  if (sortField === 'created_at' || sortField === 'resolved_at') {
    return sortByDate(alerts, sortField, sortDirection);
  }
  if (activeTab === 'actueel') {
    return sortByUrgencyThenDate(alerts);
  }
  return alerts;
}

function transformRawAlert(
  rawAlert: RawAlertRow,
  userDataMap: Record<string, { first_name: string | null }>,
): Alert {
  return {
    ...(rawAlert as unknown as Alert),
    category: normalizeCategory(rawAlert.category),
    resolved_by_user: rawAlert.resolved_by ? (userDataMap[rawAlert.resolved_by] ?? null) : null,
  };
}

interface AlertsTableProps {
  alerts: Alert[];
  columns: Column<Alert>[];
  loadingAlerts: boolean;
  activeTab: AlertTab;
  onSort: (field: string) => void;
  sortField: string | null;
  sortDirection: 'asc' | 'desc';
  onRowClick: (alert: Alert) => void;
}

function AlertsTable({
  alerts,
  columns,
  loadingAlerts,
  activeTab,
  onSort,
  sortField,
  sortDirection,
  onRowClick,
}: AlertsTableProps) {
  const translate = useTranslations('trips.notifications');
  if (loadingAlerts) {
    return <DashboardTable data={[]} columns={columns} loading={true} showActionColumn={true} />;
  }

  if (alerts.length === 0) {
    return (
      <div className="rounded-lg border border-gray-200 bg-white p-8 text-center shadow-sm">
        <p className="text-gray-500">
          {activeTab === 'actueel' ? translate('emptyCurrent') : translate('emptyHistory')}
        </p>
      </div>
    );
  }

  return (
    <DashboardTable
      maskRows
      data={alerts}
      columns={columns}
      loading={false}
      showActionColumn={true}
      onSort={onSort}
      sortField={sortField}
      sortDirection={sortDirection}
      onRowClick={onRowClick}
    />
  );
}

// --- Derived-state helpers (kept outside the component to stay out of its
// own complexity budget — see .claude/rules/clean-code.md) ---

function resolveOrganizationId(
  currentUser: UserWithOrganization | null | undefined,
): string | null {
  return currentUser?.organization_id ?? null;
}

function resolveIsOrganizer(currentUser: UserWithOrganization | null | undefined): boolean {
  return currentUser?.role?.includes('organizer') ?? false;
}

function MeldingenContent() {
  const translate = useTranslations('trips.notifications');
  const [activeTab, setActiveTab] = useState<AlertTab>('actueel');
  const [selectedCategories, setSelectedCategories] = useState<AlertCategory[]>([]);
  const [sortField, setSortField] = useState<string | null>(null);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');
  const router = useRouter();
  const searchParams = useSearchParams();

  const { data: currentUser, isPending: isUserPending } = useCurrentUser();
  const organizationId = resolveOrganizationId(currentUser);

  useDashboardGuard(resolveIsOrganizer(currentUser));

  const isHistorieTab = activeTab === 'historie';
  const alertsQuery = useAlerts(organizationId, isHistorieTab);

  useEffect(() => {
    const categoryParam = searchParams.get('category');
    if (!categoryParam) {
      return;
    }
    const categoriesFromUrl = categoryParam
      .split(',')
      .filter((value): value is AlertCategory => VALID_CATEGORIES.includes(value as AlertCategory));
    if (categoriesFromUrl.length > 0) {
      setSelectedCategories(categoriesFromUrl);
    }
  }, [searchParams]);

  // Keep the filter in `?category=a,b` so it survives reloads and can be linked.
  const changeSelectedCategories = (nextCategories: AlertCategory[]) => {
    setSelectedCategories(nextCategories);
    const nextParams = new URLSearchParams(searchParams.toString());
    if (nextCategories.length > 0) {
      nextParams.set('category', nextCategories.join(','));
    } else {
      nextParams.delete('category');
    }
    const queryString = nextParams.toString();
    router.replace(queryString ? `?${queryString}` : '?', { scroll: false });
  };

  useEffect(() => {
    if (activeTab === 'actueel') {
      setSortField('created_at');
      setSortDirection('desc');
    } else {
      setSortField('resolved_at');
      setSortDirection('desc');
    }
  }, [activeTab]);

  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('desc');
    }
  };

  const alerts = useMemo(() => {
    if (!alertsQuery.data) {
      return [];
    }
    let transformedAlerts = alertsQuery.data.alerts.map((rawAlert) =>
      transformRawAlert(rawAlert as unknown as RawAlertRow, alertsQuery.data.resolvedByUserMap),
    );

    // KNOWN GAP vs the old server-side query: useAlerts only filters on
    // organization_id + is_resolved, so the historie tab's 30-day
    // resolved_at window is re-applied here client-side.
    if (isHistorieTab) {
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
      transformedAlerts = transformedAlerts.filter(
        (alert) => alert.resolved_at && new Date(alert.resolved_at) >= thirtyDaysAgo,
      );
    }

    transformedAlerts = transformedAlerts.filter((alert) =>
      matchesSelectedCategories(alert, selectedCategories),
    );

    return applyClientSideSort(transformedAlerts, { sortField, sortDirection, activeTab });
  }, [alertsQuery.data, isHistorieTab, selectedCategories, sortField, sortDirection, activeTab]);

  const loadingAlerts = alertsQuery.isPending;

  const totalOpen = alerts.filter((alert) => !alert.is_resolved).length;
  const highUrgency = alerts.filter(
    (alert) => !alert.is_resolved && alert.urgency === 'high',
  ).length;

  const resolveAlertMutation = useResolveAlert();

  const toggleAlertStatus = async (alertId: string, currentStatus: boolean) => {
    if (!currentUser) {
      return;
    }

    try {
      await resolveAlertMutation.mutateAsync({
        alertId,
        currentStatus,
        userId: currentUser.auth_user_id,
      });
    } catch {
      // intentionally ignored
    }
  };

  const getUrgencyBadge = (urgency: AlertUrgency) => {
    const styles = {
      high: { bg: 'bg-red-100', text: 'text-red-700', label: translate('urgency.high') },
      medium: { bg: 'bg-orange-100', text: 'text-orange-700', label: translate('urgency.medium') },
      info: { bg: 'bg-blue-100', text: 'text-blue-700', label: translate('urgency.info') },
    };
    const style = styles[urgency] ?? styles.info;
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

  const categories: AlertCategory[] = [
    'Financieel',
    'Operationeel',
    'Documentatie',
    'PaymentFailed',
  ];

  const columns: Column<Alert>[] = [
    {
      header: translate('columns.urgency'),
      render: (alert) => getUrgencyBadge(alert.urgency),
      className: 'w-20',
    },
    {
      header: translate('columns.notification'),
      render: (alert) => (
        <div className="text-start">
          <div
            dir="auto"
            className="text-base font-medium break-words whitespace-normal text-gray-900"
          >
            {alert.message}
          </div>
          <div className="mt-1 text-base text-gray-500">
            {getCategoryLabel(alert.category, translate)}
          </div>
        </div>
      ),
      className: 'text-start whitespace-normal',
    },
    {
      header: translate('columns.date'),
      field: activeTab === 'actueel' ? 'created_at' : 'resolved_at',
      sortable: true,
      render: (alert) => (
        <div>
          <LocalDateTime
            value={activeTab === 'actueel' ? alert.created_at : alert.resolved_at}
            fallback="-"
          />
        </div>
      ),
    },
    {
      header: '',
      render: (alert) => {
        const isResolved = alert.is_resolved;
        return (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                toggleAlertStatus(alert.id, alert.is_resolved);
              }}
              className="rounded-full p-1 transition-colors hover:bg-gray-100 focus:ring-2 focus:ring-amber-500 focus:ring-offset-2 focus:outline-none"
              title={isResolved ? translate('reopen') : translate('markResolved')}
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

  if (isUserPending) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50">
        <div className="text-center">
          <p className="text-gray-500">{translate('loading')}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader currentPage="dashboard" />

      <PageContainer as="main">
        <PageTitle title={translate('title')} />

        {/* Statistics */}
        <div className="mb-6 grid max-w-3xl grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-lg border border-gray-200 bg-white p-4 text-center shadow-sm">
            <div className="mb-1 text-base font-medium text-gray-600">{translate('totalOpen')}</div>
            <div className="text-3xl font-bold text-gray-900">{totalOpen}</div>
          </div>
          <div className="rounded-lg border border-gray-200 bg-white p-4 text-center shadow-sm">
            <div className="mb-1 text-base font-medium text-gray-600">
              {translate('highUrgency')}
            </div>
            <div className="text-3xl font-bold text-red-600">{highUrgency}</div>
          </div>
        </div>

        {/* Tabs */}
        <div className="mb-6">
          <div className="border-b border-gray-200">
            <nav className="-mb-px flex space-x-8 rtl:space-x-reverse">
              <button
                type="button"
                onClick={() => setActiveTab('actueel')}
                className={`border-b-2 px-1 py-4 text-base font-medium ${
                  activeTab === 'actueel'
                    ? 'text-brand-text border-yellow-500'
                    : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700'
                }`}
              >
                {translate('tabs.current')}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('historie')}
                className={`border-b-2 px-1 py-4 text-base font-medium ${
                  activeTab === 'historie'
                    ? 'text-brand-text border-yellow-500'
                    : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700'
                }`}
              >
                {translate('tabs.history')}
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
                  type="button"
                  key={category}
                  onClick={() => {
                    if (isSelected) {
                      changeSelectedCategories(
                        selectedCategories.filter((cat) => cat !== category),
                      );
                    } else {
                      changeSelectedCategories([...selectedCategories, category]);
                    }
                  }}
                  className={`rounded-lg px-4 py-2 text-base font-medium transition-colors ${
                    isSelected
                      ? 'text-on-brand bg-yellow-500'
                      : 'border border-gray-300 bg-white text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  {translate(`categories.${category}`)}
                </button>
              );
            })}
            {selectedCategories.length > 0 && (
              <button
                type="button"
                onClick={() => changeSelectedCategories([])}
                className="rounded-lg px-4 py-2 text-base font-medium text-gray-600 hover:text-gray-800"
              >
                {translate('clearFilters')}
              </button>
            )}
          </div>
        </div>

        {/* Table */}
        <AlertsTable
          alerts={alerts}
          columns={columns}
          loadingAlerts={loadingAlerts}
          activeTab={activeTab}
          onSort={handleSort}
          sortField={sortField}
          sortDirection={sortDirection}
          onRowClick={(alert) => {
            const target = resolveAlertNavigationTarget(alert);
            if (target) {
              router.push(target);
            }
          }}
        />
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
