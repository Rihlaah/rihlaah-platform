'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

import { checkUserRole } from '@/lib/authUtils';
import { tripService, userService } from '@/lib/database';
import { supabase } from '@/lib/supabase/client';
import Logo from '@/components/ui/Logo';
import OrganisatorHeader from '@/components/ui/OrganisatorHeader';
import PageContainer from '@/components/ui/PageContainer';
import PageTitle from '@/components/ui/PageTitle';
import SectionTitle from '@/components/ui/SectionTitle';
import TripCard from '@/components/ui/TripCard';

import type { Trip } from '@/lib/types';
import type { User } from '@supabase/supabase-js';

type AlertCategory = 'Financieel' | 'Operationeel' | 'Documentatie' | 'Systeem';
type AlertUrgency = 'hoog' | 'middel' | 'info';

interface Alert {
  id: string;
  organisatie_id: string;
  category: AlertCategory;
  urgency: AlertUrgency;
  message: string;
  action_link: string | null;
  is_resolved: boolean;
  created_at: string;
}

export default function DashboardPage() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTrips, setActiveTrips] = useState<Trip[]>([]);
  const [upcomingTrips, setUpcomingTrips] = useState<Trip[]>([]);
  const [_organisatorUser, setOrganisatorUser] = useState<any>(null);
  const [weatherData, setWeatherData] = useState<{
    mekka: { temperature: number | null; time: string | null };
    medina: { temperature: number | null; time: string | null };
  }>(() => {
    // Load from localStorage on initialization
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('weatherData');
      if (saved) {
        try {
          return JSON.parse(saved);
        } catch (e) {
          console.error('Error parsing saved weather data:', e);
        }
      }
    }
    return {
      mekka: { temperature: null, time: null },
      medina: { temperature: null, time: null },
    };
  });
  const [hijriDate, setHijriDate] = useState<string>(() => {
    // Load from localStorage on initialization
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('hijriDate');
      return saved || '24 Safar 1447 AH';
    }
    return '24 Safar 1447 AH';
  });
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [loadingAlerts, setLoadingAlerts] = useState(false);
  const [totalAlertsCount, setTotalAlertsCount] = useState(0);
  const [categoryCounts, setCategoryCounts] = useState({
    Financieel: 0,
    Operationeel: 0,
    Documentatie: 0,
    PaymentFailed: 0,
  });
  const router = useRouter();

  const fetchWeatherData = async () => {
    try {
      const response = await fetch('/api/weather');
      const result = await response.json();

      if (result.success) {
        // Update weather data
        const weather = {
          mekka: { temperature: null, time: null },
          medina: { temperature: null, time: null },
        };

        result.data.weather.forEach((item: any) => {
          if (item.city === 'Mekka') {
            weather.mekka = { temperature: item.temperature, time: item.time };
          } else if (item.city === 'Medina') {
            weather.medina = { temperature: item.temperature, time: item.time };
          }
        });

        setWeatherData(weather);

        // Save weather data to localStorage
        localStorage.setItem('weatherData', JSON.stringify(weather));

        // Update Hijri date only if we have new data
        if (result.data.hijri && result.data.hijri.fullDate) {
          setHijriDate(result.data.hijri.fullDate);
          // Save Hijri date to localStorage
          localStorage.setItem('hijriDate', result.data.hijri.fullDate);
        }
      }
    } catch (error) {
      console.error('Error fetching weather data:', error);
    }
  };

  useEffect(() => {
    const getUser = async () => {
      console.log('Organisator Dashboard: Getting user...');

      try {
        const {
          data: { user },
          error,
        } = await supabase.auth.getUser();
        console.log('Organisator Dashboard: User data:', { user, error });

        setUser(user);
        setLoading(false);

        if (!user) {
          console.log('Organisator Dashboard: No user found, redirecting to login');
          router.push('/login');
          return;
        }

        // Check if user has organisator role
        console.log('Organisator Dashboard: Checking if user is organisator...');
        const organisatorUser = await checkUserRole('organisator');

        if (!organisatorUser) {
          console.log(
            'Organisator Dashboard: User is not organisator, redirecting to appropriate dashboard',
          );
          // Redirect to appropriate dashboard based on role
          const dbUser = await userService.getById(user.id);
          if (dbUser) {
            const { getPrimaryRole } = await import('@/lib/helpers/role-utils');
            const primaryRole = getPrimaryRole(dbUser.role);

            switch (primaryRole) {
              case 'admin':
                router.push('/dashboard/admin');
                break;
              case 'guide':
                router.push('/dashboard/guide');
                break;
              case 'pilgrim':
                router.push('/dashboard/pilgrim');
                break;
              default:
                router.push('/login');
            }
          } else {
            router.push('/login');
          }
          return;
        }

        console.log('Organisator Dashboard: User is organisator, access granted');
        setOrganisatorUser(organisatorUser);

        // Load trips for this organisator
        if (organisatorUser.organisatie_id) {
          await loadTrips(organisatorUser.organisatie_id);
        }

        // Load weather data
        await fetchWeatherData();

        // Load alerts
        if (organisatorUser.organisatie_id) {
          await loadAlerts(organisatorUser.organisatie_id);
        }
      } catch (err) {
        console.error('Organisator Dashboard: Error getting user:', err);
        setLoading(false);
        router.push('/login');
      }
    };

    getUser();

    // Listen for auth changes
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      console.log('Organisator Dashboard: Auth state change:', { event, session });

      if (event === 'SIGNED_OUT' || !session) {
        console.log('Organisator Dashboard: User signed out, redirecting to login');
        router.push('/login');
      } else {
        console.log('Organisator Dashboard: User session updated:', session.user);
        setUser(session.user);
      }
    });

    return () => subscription.unsubscribe();
  }, [router]);

  const loadTrips = async (organisatieId: string) => {
    try {
      console.log('Loading trips for organisation:', organisatieId);

      // Get all trips for this organisation
      const allTrips = await tripService.getByOrganisatieId(organisatieId);

      const today = new Date();
      today.setHours(0, 0, 0, 0); // Reset time to start of day

      // Filter active trips (status = 'op_reis' OR currently between start and end date)
      const active = allTrips.filter((trip) => {
        if (trip.status === 'op_reis') {
          return true;
        }

        // Also consider trips as active if they are currently between start and end date
        const startDate = new Date(trip.startdatum);
        const endDate = new Date(trip.einddatum);
        startDate.setHours(0, 0, 0, 0);
        endDate.setHours(0, 0, 0, 0);

        return today >= startDate && today <= endDate && trip.status !== 'gearchiveerd';
      });
      setActiveTrips(active);

      // Filter upcoming trips (status = 'gepland' AND start date is in the future)
      const upcoming = allTrips
        .filter((trip) => {
          if (trip.status === 'gearchiveerd') {
            return false;
          }

          const startDate = new Date(trip.startdatum);
          startDate.setHours(0, 0, 0, 0);

          // Only show as upcoming if start date is in the future and not already active
          return trip.status === 'gepland' && startDate > today;
        })
        .sort((a, b) => new Date(a.startdatum).getTime() - new Date(b.startdatum).getTime())
        .slice(0, 2); // Take only the 2 closest upcoming trips
      setUpcomingTrips(upcoming);

      console.log('Loaded trips:', { active: active.length, upcoming: upcoming.length });
    } catch (error) {
      console.error('Error loading trips:', error);
    }
  };

  const loadAlerts = async (organisatieId: string) => {
    setLoadingAlerts(true);
    try {
      const { data, error, count } = await supabase
        .from('org_alerts')
        .select('*', { count: 'exact' })
        .eq('organisatie_id', organisatieId)
        .eq('is_resolved', false)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error loading alerts:', error);
        return;
      }

      // Set total count
      if (count !== null) {
        setTotalAlertsCount(count);
      } else {
        setTotalAlertsCount(0);
      }

      // Calculate counts per category
      const counts = {
        Financieel: 0,
        Operationeel: 0,
        Documentatie: 0,
        PaymentFailed: 0,
      };

      // Map database categories (lowercase) to state keys (capitalized)
      const categoryMap: Record<string, keyof typeof counts> = {
        financieel: 'Financieel',
        operationeel: 'Operationeel',
        documentatie: 'Documentatie',
        payment_failed: 'PaymentFailed',
      };

      if (data) {
        data.forEach((alert: any) => {
          const dbCategory = alert.category?.toLowerCase() || '';
          const mappedCategory = categoryMap[dbCategory];
          if (mappedCategory) {
            counts[mappedCategory]++;
          }
        });
      }

      setCategoryCounts(counts);

      // Sort by urgency (hoog > middel > info), then by date (newest first)
      const urgencyOrder: Record<string, number> = {
        hoog: 1,
        middel: 2,
        info: 3,
      };

      const sortedAlerts = (data || []).sort((a, b) => {
        const urgencyDiff = urgencyOrder[a.urgency] - urgencyOrder[b.urgency];
        if (urgencyDiff !== 0) {
          return urgencyDiff;
        }
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      });

      setAlerts(sortedAlerts);
    } catch (error) {
      console.error('Error loading alerts:', error);
    } finally {
      setLoadingAlerts(false);
    }
  };

  const _handleResolveAlert = async (alertId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!user) {
      return;
    }

    try {
      const { error } = await supabase
        .from('org_alerts')
        .update({
          is_resolved: true,
          resolved_at: new Date().toISOString(),
          resolved_by: user.id,
        })
        .eq('id', alertId);

      if (error) {
        console.error('Error resolving alert:', error);
        return;
      }

      // Optimistic UI update: remove alert from list
      setAlerts(alerts.filter((alert) => alert.id !== alertId));
    } catch (error) {
      console.error('Error resolving alert:', error);
    }
  };

  const _handleSignOut = async () => {
    await supabase.auth.signOut();
    router.push('/login');
  };

  // Get current date and Islamic date
  const getCurrentDate = () => {
    const now = new Date();
    const days = ['Zondag', 'Maandag', 'Dinsdag', 'Woensdag', 'Donderdag', 'Vrijdag', 'Zaterdag'];
    const months = [
      'januari',
      'februari',
      'maart',
      'april',
      'mei',
      'juni',
      'juli',
      'augustus',
      'september',
      'oktober',
      'november',
      'december',
    ];

    const dayName = days[now.getDay()];
    const day = now.getDate();
    const month = months[now.getMonth()];

    return { dayName, day, month };
  };

  const { dayName, day, month } = getCurrentDate();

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
      <OrganisatorHeader currentPage="dashboard" />

      {/* Main Content */}
      <PageContainer as="main">
        <PageTitle title="Dashboard" />

        {/* Overview Cards */}
        <div className="mb-8 grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Date and Weather Card */}
          <div className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
            <div className="text-center">
              <h2 className="mb-1 text-2xl font-bold text-gray-800">{dayName}</h2>
              <p className="mb-4 text-xl text-gray-600">
                {day} {month}
              </p>
              <p className="mb-4 text-base text-gray-500">{hijriDate}</p>

              <div className="space-y-2">
                <div className="flex items-center justify-center space-x-2">
                  <svg className="h-5 w-5 text-yellow-400" fill="currentColor" viewBox="0 0 20 20">
                    <path
                      fillRule="evenodd"
                      d="M10 2a1 1 0 011 1v1a1 1 0 11-2 0V3a1 1 0 011-1zm4 8a4 4 0 11-8 0 4 4 0 018 0zm-.464 4.95l.707.707a1 1 0 001.414-1.414l-.707-.707a1 1 0 00-1.414 1.414zm2.12-10.607a1 1 0 010 1.414l-.706.707a1 1 0 11-1.414-1.414l.707-.707a1 1 0 011.414 0zM17 11a1 1 0 100-2h-1a1 1 0 100 2h1zm-7 4a1 1 0 011 1v1a1 1 0 11-2 0v-1a1 1 0 011-1zM5.05 6.464A1 1 0 106.465 5.05l-.708-.707a1 1 0 00-1.414 1.414l.707.707zm1.414 8.486l-.707.707a1 1 0 01-1.414-1.414l.707-.707a1 1 0 011.414 1.414zM4 11a1 1 0 100-2H3a1 1 0 000 2h1z"
                      clipRule="evenodd"
                    />
                  </svg>
                  <span className="text-base font-medium text-gray-800">
                    {weatherData.mekka.temperature !== null
                      ? `${weatherData.mekka.temperature}°C Mekka`
                      : 'Laden... Mekka'}
                  </span>
                </div>
                <div className="flex items-center justify-center space-x-2">
                  <svg className="h-5 w-5 text-yellow-400" fill="currentColor" viewBox="0 0 20 20">
                    <path
                      fillRule="evenodd"
                      d="M10 2a1 1 0 011 1v1a1 1 0 11-2 0V3a1 1 0 011-1zm4 8a4 4 0 11-8 0 4 4 0 018 0zm-.464 4.95l.707.707a1 1 0 001.414-1.414l-.707-.707a1 1 0 00-1.414 1.414zm2.12-10.607a1 1 0 010 1.414l-.706.707a1 1 0 11-1.414-1.414l.707-.707a1 1 0 011.414 0zM17 11a1 1 0 100-2h-1a1 1 0 100 2h1zm-7 4a1 1 0 011 1v1a1 1 0 11-2 0v-1a1 1 0 011-1zM5.05 6.464A1 1 0 106.465 5.05l-.708-.707a1 1 0 00-1.414 1.414l.707.707zm1.414 8.486l-.707.707a1 1 0 01-1.414-1.414l.707-.707a1 1 0 011.414 1.414zM4 11a1 1 0 100-2H3a1 1 0 000 2h1z"
                      clipRule="evenodd"
                    />
                  </svg>
                  <span className="text-base font-medium text-gray-800">
                    {weatherData.medina.temperature !== null
                      ? `${weatherData.medina.temperature}°C Medina`
                      : 'Laden... Medina'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Meldingen Card */}
          <div className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm lg:col-span-2">
            <SectionTitle title={`Meldingen (${totalAlertsCount})`} />
            {loadingAlerts ? (
              <div className="grid grid-cols-4 gap-4">
                {[...Array(4)].map((_, i) => (
                  <div
                    key={i}
                    className="flex flex-col items-center justify-center rounded-lg border border-gray-100 p-4"
                  >
                    <div className="mb-2 h-10 w-10 animate-pulse rounded bg-gray-200"></div>
                    <div className="mb-1 h-3 w-16 animate-pulse rounded bg-gray-200"></div>
                    <div className="h-6 w-8 animate-pulse rounded bg-gray-200"></div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-4 gap-4">
                {/* Financieel */}
                <div
                  onClick={() =>
                    router.push('/dashboard/organisator/meldingen?category=Financieel')
                  }
                  className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-gray-100 p-4 transition-colors hover:bg-gray-50"
                >
                  <img
                    src="/icons/finance_icon.png"
                    alt="Financieel"
                    className="mb-2 h-10 w-10 object-contain"
                  />
                  <span className="text-xs font-medium tracking-wide text-gray-500 uppercase">
                    Financieel
                  </span>
                  <span className="mt-1 text-2xl font-bold text-gray-900">
                    {categoryCounts.Financieel}
                  </span>
                </div>

                {/* Operationeel */}
                <div
                  onClick={() =>
                    router.push('/dashboard/organisator/meldingen?category=Operationeel')
                  }
                  className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-gray-100 p-4 transition-colors hover:bg-gray-50"
                >
                  <img
                    src="/icons/operations_icon.png"
                    alt="Operationeel"
                    className="mb-2 h-10 w-10 object-contain"
                  />
                  <span className="text-xs font-medium tracking-wide text-gray-500 uppercase">
                    Operationeel
                  </span>
                  <span className="mt-1 text-2xl font-bold text-gray-900">
                    {categoryCounts.Operationeel}
                  </span>
                </div>

                {/* Documentatie */}
                <div
                  onClick={() =>
                    router.push('/dashboard/organisator/meldingen?category=Documentatie')
                  }
                  className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-gray-100 p-4 transition-colors hover:bg-gray-50"
                >
                  <img
                    src="/icons/documentation_icon.png"
                    alt="Documentatie"
                    className="mb-2 h-10 w-10 object-contain"
                  />
                  <span className="text-xs font-medium tracking-wide text-gray-500 uppercase">
                    Documentatie
                  </span>
                  <span className="mt-1 text-2xl font-bold text-gray-900">
                    {categoryCounts.Documentatie}
                  </span>
                </div>

                {/* Mislukte betaling */}
                <div
                  onClick={() =>
                    router.push('/dashboard/organisator/meldingen?category=PaymentFailed')
                  }
                  className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-gray-100 p-4 transition-colors hover:bg-gray-50"
                >
                  <img
                    src="/icons/payment_failed_icon.png"
                    alt="Mislukte betaling"
                    className="mb-2 h-10 w-10 object-contain"
                    onError={(e) => {
                      // Fallback to Lucide icon if image not found
                      e.currentTarget.style.display = 'none';
                      const parent = e.currentTarget.parentElement;
                      if (parent && !parent.querySelector('.lucide-icon')) {
                        const icon = document.createElement('div');
                        icon.className =
                          'lucide-icon w-10 h-10 mb-2 flex items-center justify-center text-gray-500';
                        icon.innerHTML =
                          '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>';
                        parent.insertBefore(icon, e.currentTarget.nextSibling);
                      }
                    }}
                  />
                  <span className="text-xs font-medium tracking-wide text-gray-500 uppercase">
                    Mislukte betaling
                  </span>
                  <span
                    className={`mt-1 text-2xl font-bold ${categoryCounts.PaymentFailed > 0 ? 'text-red-600' : 'text-gray-900'}`}
                  >
                    {categoryCounts.PaymentFailed}
                  </span>
                </div>
              </div>
            )}
            <a
              href="/dashboard/organisator/meldingen"
              className="mt-4 block text-center text-base font-medium text-yellow-600 hover:text-yellow-700"
            >
              Alle meldingen
            </a>
          </div>
        </div>

        {/* Active Trips */}
        <div className="mb-8">
          <SectionTitle title="Actieve reizen" className="mb-6" />
          <div className="space-y-4">
            {activeTrips.length > 0 ? (
              activeTrips.map((trip) => <TripCard key={trip.id} trip={trip} showLocation={true} />)
            ) : (
              <div className="rounded-lg border border-gray-200 bg-white p-6 text-center shadow-sm">
                <p className="text-base font-medium text-gray-500">Geen actieve reizen gevonden</p>
              </div>
            )}
          </div>
        </div>

        {/* Upcoming Trips */}
        <div>
          <SectionTitle title="Komende reizen" className="mb-6" />
          <div className="space-y-4">
            {upcomingTrips.length > 0 ? (
              upcomingTrips.map((trip) => (
                <TripCard key={trip.id} trip={trip} showLocation={true} />
              ))
            ) : (
              <div className="rounded-lg border border-gray-200 bg-white p-6 text-center shadow-sm">
                <p className="text-base text-gray-500">Geen komende reizen gevonden</p>
              </div>
            )}
          </div>
        </div>
      </PageContainer>
    </div>
  );
}
