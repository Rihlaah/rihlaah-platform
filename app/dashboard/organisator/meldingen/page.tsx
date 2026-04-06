'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

import { Check } from 'lucide-react';

import { checkUserRole } from '@/lib/authUtils';
import { supabase } from '@/lib/supabase/client';
import DashboardTable, { type Column } from '@/components/ui/DashboardTable';
import OrganisatorHeader from '@/components/ui/OrganisatorHeader';
import PageContainer from '@/components/ui/PageContainer';
import PageTitle from '@/components/ui/PageTitle';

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

function MeldingenContent() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [organisatorUser, setOrganisatorUser] = useState<any>(null);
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
    const categoryParam = searchParams.get('category');
    if (categoryParam) {
      // Validate that it's a valid category
      const validCategories: AlertCategory[] = [
        'Financieel',
        'Operationeel',
        'Documentatie',
        'PaymentFailed',
      ];
      if (validCategories.includes(categoryParam as AlertCategory)) {
        setSelectedCategories([categoryParam as AlertCategory]);
      }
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
    if (sortField === field) {
      // Toggle direction if same field
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      // Set new field with default direction desc (nieuw naar oud)
      setSortField(field);
      setSortDirection('desc');
    }
  };

  // Statistics
  const totalOpen = alerts.filter((a) => !a.is_resolved).length;
  const highUrgency = alerts.filter((a) => !a.is_resolved && a.urgency === 'hoog').length;

  useEffect(() => {
    const getUser = async () => {
      try {
        const {
          data: { user },
          _error,
        } = await supabase.auth.getUser();

        setUser(user);
        setLoading(false);

        if (!user) {
          router.push('/login');
          return;
        }

        // Check if user has organisator role
        const organisatorUser = await checkUserRole('organisator');

        if (!organisatorUser) {
          router.push('/login');
          return;
        }

        setOrganisatorUser(organisatorUser);
        if (organisatorUser.organisatie_id) {
          await loadAlerts(organisatorUser.organisatie_id);
        }
      } catch (err) {
        console.error('Error getting user:', err);
        setLoading(false);
        router.push('/login');
      }
    };

    getUser();
  }, [router]);

  useEffect(() => {
    if (organisatorUser) {
      loadAlerts(organisatorUser.organisatie_id);
    }
  }, [activeTab, selectedCategories, sortField, sortDirection, organisatorUser]);

  const loadAlerts = async (organisatieId: string) => {
    setLoadingAlerts(true);
    try {
      let query = supabase.from('org_alerts').select('*').eq('organisatie_id', organisatieId);

      // Filter by tab
      if (activeTab === 'actueel') {
        query = query.eq('is_resolved', false);
      } else {
        // Historie: resolved alerts from last 30 days
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
        query = query.eq('is_resolved', true).gte('resolved_at', thirtyDaysAgo.toISOString());
      }

      // Note: Category filtering will be done in JavaScript after fetching (case-insensitive)

      // Apply sorting based on sortField and sortDirection
      // Default sorting is handled in useEffect, but we apply it here if set
      if (sortField) {
        const sortAscending = sortDirection === 'asc';
        if (sortField === 'created_at' || sortField === 'resolved_at') {
          query = query.order(sortField, { ascending: sortAscending });
        }
      } else {
        // Fallback: default sorting if sortField not set yet
        if (activeTab === 'actueel') {
          query = query.order('created_at', { ascending: false }); // Nieuw naar oud
        } else {
          query = query.order('resolved_at', { ascending: false }); // Nieuw naar oud
        }
      }

      const { data, error } = await query;

      if (error) {
        console.error('Error loading alerts:', error);
        return;
      }

      // Get unique resolved_by user IDs
      const resolvedByUserIds = [
        ...new Set(
          (data || [])
            .filter((alert: any) => alert.resolved_by)
            .map((alert: any) => alert.resolved_by),
        ),
      ];

      // Fetch user data for resolved_by users
      let userDataMap: Record<string, { voornaam: string | null }> = {};
      if (resolvedByUserIds.length > 0) {
        const { data: usersData } = await supabase
          .from('users')
          .select('auth_user_id, voornaam')
          .in('auth_user_id', resolvedByUserIds);

        if (usersData) {
          userDataMap = usersData.reduce(
            (acc: Record<string, { voornaam: string | null }>, user: any) => {
              acc[user.auth_user_id] = { voornaam: user.voornaam };
              return acc;
            },
            {},
          );
        }
      }

      // Transform data to match Alert interface
      // Map database category 'payment_failed' to frontend 'PaymentFailed'
      let transformedAlerts: Alert[] = (data || []).map((alert: any) => ({
        ...alert,
        category:
          alert.category === 'payment_failed'
            ? 'PaymentFailed'
            : ((alert.category.charAt(0).toUpperCase() +
                alert.category.slice(1).toLowerCase()) as AlertCategory),
        resolved_by_user: alert.resolved_by ? userDataMap[alert.resolved_by] || null : null,
      }));

      // Filter by categories (case-insensitive)
      if (selectedCategories.length > 0) {
        transformedAlerts = transformedAlerts.filter((alert) => {
          // Map frontend category names to database category names
          const categoryMap: Record<string, string> = {
            Financieel: 'financieel',
            Operationeel: 'operationeel',
            Documentatie: 'documentatie',
            PaymentFailed: 'payment_failed',
          };
          const dbCategory = categoryMap[alert.category] || alert.category.toLowerCase();
          const matchesCategory = selectedCategories.some((cat) => {
            const selectedDbCategory = categoryMap[cat] || cat.toLowerCase();
            return selectedDbCategory === dbCategory;
          });
          return matchesCategory;
        });
      }

      // Apply client-side sorting
      if (sortField === 'created_at' || sortField === 'resolved_at') {
        // Sort by date field (user clicked on Datum column)
        transformedAlerts = transformedAlerts.sort((a, b) => {
          const dateField = sortField === 'created_at' ? 'created_at' : 'resolved_at';
          const dateA = new Date(a[dateField] || 0).getTime();
          const dateB = new Date(b[dateField] || 0).getTime();
          return sortDirection === 'asc' ? dateA - dateB : dateB - dateA;
        });
      } else if (activeTab === 'actueel') {
        // Default sorting for actueel tab: urgency first, then date (nieuw naar oud)
        const urgencyOrder: Record<AlertUrgency, number> = {
          hoog: 1,
          middel: 2,
          info: 3,
        };
        transformedAlerts = transformedAlerts.sort((a, b) => {
          const urgencyDiff = urgencyOrder[a.urgency] - urgencyOrder[b.urgency];
          if (urgencyDiff !== 0) {
            return urgencyDiff;
          }
          // Then sort by date (nieuw naar oud = desc)
          const dateA = new Date(a.created_at).getTime();
          const dateB = new Date(b.created_at).getTime();
          return dateB - dateA; // Nieuw naar oud
        });
      }

      setAlerts(transformedAlerts);
    } catch (error) {
      console.error('Error loading alerts:', error);
    } finally {
      setLoadingAlerts(false);
    }
  };

  const toggleAlertStatus = async (alertId: string, currentStatus: boolean) => {
    if (!user) {
      return;
    }

    try {
      const updateData = currentStatus
        ? {
            // Heropen: zet terug naar open
            is_resolved: false,
            resolved_at: null,
            resolved_by: null,
          }
        : {
            // Sluit: markeer als afgehandeld
            is_resolved: true,
            resolved_at: new Date().toISOString(),
            resolved_by: user.id,
          };

      const { error } = await supabase.from('org_alerts').update(updateData).eq('id', alertId);

      if (error) {
        console.error('Error toggling alert status:', error);
        return;
      }

      // Reload alerts
      if (organisatorUser) {
        if (organisatorUser.organisatie_id) {
          await loadAlerts(organisatorUser.organisatie_id);
        }
      }
    } catch (error) {
      console.error('Error toggling alert status:', error);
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

  const categories: AlertCategory[] = [
    'Financieel',
    'Operationeel',
    'Documentatie',
    'PaymentFailed',
  ];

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
                      setSelectedCategories(selectedCategories.filter((c) => c !== category));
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
        {loadingAlerts ? (
          <DashboardTable data={[]} columns={columns} loading={true} showActionColumn={true} />
        ) : alerts.length === 0 ? (
          <div className="rounded-lg border border-gray-200 bg-white p-8 text-center shadow-sm">
            <p className="text-gray-500">
              {activeTab === 'actueel'
                ? 'Geen openstaande meldingen'
                : 'Geen meldingen in de historie'}
            </p>
          </div>
        ) : (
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
