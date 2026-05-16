'use client';

import { useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';

import { checkUserRole } from '@/lib/auth-utils';
import { userService } from '@/lib/database';
import { supabase } from '@/lib/supabase/client';
import Logo from '@/components/layout/Logo';
import OrganizerHeader from '@/components/layout/OrganizerHeader';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import SectionTitle from '@/components/layout/SectionTitle';
import TripCard from '@/components/ui/TripCard';

import type { Trip } from '@/lib/types';
import type { User } from '@supabase/supabase-js';

type AlertCategory = 'Financieel' | 'Operationeel' | 'Documentatie' | 'Systeem';
type AlertUrgency = 'high' | 'medium' | 'info';

interface Alert {
  id: string;
  organization_id: string;
  category: AlertCategory;
  urgency: AlertUrgency;
  message: string;
  action_link: string | null;
  is_resolved: boolean;
  created_at: string;
}

interface OrganizerUser {
  organization_id: string;
}

interface WeatherItem {
  city: string;
  temperature: number;
  time: string;
}

interface WeatherState {
  mekka: { temperature: number | null; time: string | null };
  medina: { temperature: number | null; time: string | null };
}

type CategoryCounts = {
  Financieel: number;
  Operationeel: number;
  Documentatie: number;
  PaymentFailed: number;
};

function loadSavedWeatherData(): WeatherState {
  if (typeof window === 'undefined') {
    return { mekka: { temperature: null, time: null }, medina: { temperature: null, time: null } };
  }
  const saved = localStorage.getItem('weatherData');
  if (!saved) {
    return { mekka: { temperature: null, time: null }, medina: { temperature: null, time: null } };
  }
  try {
    return JSON.parse(saved) as WeatherState;
  } catch (err: unknown) {
    console.error('Error parsing saved weather data:', err);
    return { mekka: { temperature: null, time: null }, medina: { temperature: null, time: null } };
  }
}

function loadSavedHijriDate(): string {
  if (typeof window === 'undefined') {
    return '24 Safar 1447 AH';
  }
  return localStorage.getItem('hijriDate') ?? '24 Safar 1447 AH';
}

function buildWeatherFromItems(items: WeatherItem[]): WeatherState {
  const weather: WeatherState = {
    mekka: { temperature: null, time: null },
    medina: { temperature: null, time: null },
  };
  items.forEach((item) => {
    if (item.city === 'Mekka') {
      weather.mekka = { temperature: item.temperature, time: item.time };
    } else if (item.city === 'Medina') {
      weather.medina = { temperature: item.temperature, time: item.time };
    }
  });
  return weather;
}

function filterActiveTrips(allTrips: Trip[], today: Date): Trip[] {
  return allTrips.filter((trip) => {
    if (trip.status === 'on_trip') {
      return true;
    }
    const startDate = new Date(trip.start_date);
    const endDate = new Date(trip.end_date);
    startDate.setHours(0, 0, 0, 0);
    endDate.setHours(0, 0, 0, 0);
    return today >= startDate && today <= endDate && trip.status !== 'archived';
  });
}

function filterUpcomingTrips(allTrips: Trip[], today: Date): Trip[] {
  return allTrips
    .filter((trip) => {
      if (trip.status === 'archived') {
        return false;
      }
      const startDate = new Date(trip.start_date);
      startDate.setHours(0, 0, 0, 0);
      return trip.status === 'planned' && startDate > today;
    })
    .sort(
      (tripA, tripB) => new Date(tripA.start_date).getTime() - new Date(tripB.start_date).getTime(),
    )
    .slice(0, 2);
}

function buildCategoryCountsFromAlerts(data: Alert[]): CategoryCounts {
  const counts: CategoryCounts = {
    Financieel: 0,
    Operationeel: 0,
    Documentatie: 0,
    PaymentFailed: 0,
  };
  const categoryMap: Record<string, keyof CategoryCounts> = {
    financial: 'Financieel',
    operational: 'Operationeel',
    documentation: 'Documentatie',
    payment_failed: 'PaymentFailed',
  };
  data.forEach((alert) => {
    const dbCategory = alert.category?.toLowerCase() ?? '';
    const mappedCategory = categoryMap[dbCategory];
    if (mappedCategory) {
      counts[mappedCategory]++;
    }
  });
  return counts;
}

function getCurrentDate() {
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
  return { dayName: days[now.getDay()], day: now.getDate(), month: months[now.getMonth()] };
}

async function redirectByRole(userId: string, router: ReturnType<typeof useRouter>) {
  const dbUser = await userService.getById(userId);
  if (!dbUser) {
    router.push('/login');
    return;
  }
  const { getPrimaryRole } = await import('@/lib/helpers/role-utils');
  const primaryRole = getPrimaryRole(dbUser.role);
  const roleRoutes: Record<string, string> = {
    admin: '/dashboard/admin',
    guide: '/dashboard/guide',
    pilgrim: '/dashboard/pilgrim',
  };
  router.push((primaryRole && roleRoutes[primaryRole]) ?? '/login');
}

function LoadingScreen() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-white">
      <div className="text-center">
        <Logo size="2xl" showTagline={true} className="mb-4" />
        <p className="text-gray-500">Laden...</p>
      </div>
    </div>
  );
}

interface DateWeatherCardProps {
  dayName: string;
  day: number;
  month: string;
  hijriDate: string;
  weatherData: WeatherState;
}

function SunIcon() {
  return (
    <svg className="h-5 w-5 text-yellow-400" fill="currentColor" viewBox="0 0 20 20">
      <path
        fillRule="evenodd"
        d="M10 2a1 1 0 011 1v1a1 1 0 11-2 0V3a1 1 0 011-1zm4 8a4 4 0 11-8 0 4 4 0 018 0zm-.464 4.95l.707.707a1 1 0 001.414-1.414l-.707-.707a1 1 0 00-1.414 1.414zm2.12-10.607a1 1 0 010 1.414l-.706.707a1 1 0 11-1.414-1.414l.707-.707a1 1 0 011.414 0zM17 11a1 1 0 100-2h-1a1 1 0 100 2h1zm-7 4a1 1 0 011 1v1a1 1 0 11-2 0v-1a1 1 0 011-1zM5.05 6.464A1 1 0 106.465 5.05l-.708-.707a1 1 0 00-1.414 1.414l.707.707zm1.414 8.486l-.707.707a1 1 0 01-1.414-1.414l.707-.707a1 1 0 011.414 1.414zM4 11a1 1 0 100-2H3a1 1 0 000 2h1z"
        clipRule="evenodd"
      />
    </svg>
  );
}

function WeatherRow({ temperature, city }: { temperature: number | null; city: string }) {
  const label = temperature !== null ? `${temperature}°C ${city}` : `Laden... ${city}`;
  return (
    <div className="flex items-center justify-center space-x-2">
      <SunIcon />
      <span className="text-base font-medium text-gray-800">{label}</span>
    </div>
  );
}

function DateWeatherCard({ dayName, day, month, hijriDate, weatherData }: DateWeatherCardProps) {
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
      <div className="text-center">
        <h2 className="mb-1 text-2xl font-bold text-gray-800">{dayName}</h2>
        <p className="mb-4 text-xl text-gray-600">
          {day} {month}
        </p>
        <p className="mb-4 text-base text-gray-500">{hijriDate}</p>
        <div className="space-y-2">
          <WeatherRow temperature={weatherData.mekka.temperature} city="Mekka" />
          <WeatherRow temperature={weatherData.medina.temperature} city="Medina" />
        </div>
      </div>
    </div>
  );
}

function AlertCategorySkeletons() {
  return (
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
  );
}

function PaymentFailedIcon() {
  const [hasError, setHasError] = useState(false);

  if (hasError) {
    return (
      <div className="mb-2 flex h-10 w-10 items-center justify-center text-gray-500">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="12" cy="12" r="10" />
          <line x1="12" y1="8" x2="12" y2="12" />
          <line x1="12" y1="16" x2="12.01" y2="16" />
        </svg>
      </div>
    );
  }

  return (
    <Image
      src="/icons/payment_failed_icon.png"
      alt="Mislukte betaling"
      width={40}
      height={40}
      className="mb-2 object-contain"
      onError={() => setHasError(true)}
    />
  );
}

interface AlertCategoryGridProps {
  categoryCounts: CategoryCounts;
  onNavigate: (path: string) => void;
}

function AlertCategoryGrid({ categoryCounts, onNavigate }: AlertCategoryGridProps) {
  const paymentCountClass = categoryCounts.PaymentFailed > 0 ? 'text-red-600' : 'text-gray-900';
  return (
    <div className="grid grid-cols-4 gap-4">
      <div
        onClick={() => onNavigate('/dashboard/organisator/meldingen?category=Financieel')}
        className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-gray-100 p-4 transition-colors hover:bg-gray-50"
      >
        <Image
          src="/icons/finance_icon.png"
          alt="Financieel"
          width={40}
          height={40}
          className="mb-2 object-contain"
        />
        <span className="text-xs font-medium tracking-wide text-gray-500 uppercase">
          Financieel
        </span>
        <span className="mt-1 text-2xl font-bold text-gray-900">{categoryCounts.Financieel}</span>
      </div>
      <div
        onClick={() => onNavigate('/dashboard/organisator/meldingen?category=Operationeel')}
        className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-gray-100 p-4 transition-colors hover:bg-gray-50"
      >
        <Image
          src="/icons/operations_icon.png"
          alt="Operationeel"
          width={40}
          height={40}
          className="mb-2 object-contain"
        />
        <span className="text-xs font-medium tracking-wide text-gray-500 uppercase">
          Operationeel
        </span>
        <span className="mt-1 text-2xl font-bold text-gray-900">{categoryCounts.Operationeel}</span>
      </div>
      <div
        onClick={() => onNavigate('/dashboard/organisator/meldingen?category=Documentatie')}
        className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-gray-100 p-4 transition-colors hover:bg-gray-50"
      >
        <Image
          src="/icons/documentation_icon.png"
          alt="Documentatie"
          width={40}
          height={40}
          className="mb-2 object-contain"
        />
        <span className="text-xs font-medium tracking-wide text-gray-500 uppercase">
          Documentatie
        </span>
        <span className="mt-1 text-2xl font-bold text-gray-900">{categoryCounts.Documentatie}</span>
      </div>
      <div
        onClick={() => onNavigate('/dashboard/organisator/meldingen?category=PaymentFailed')}
        className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-gray-100 p-4 transition-colors hover:bg-gray-50"
      >
        <PaymentFailedIcon />
        <span className="text-xs font-medium tracking-wide text-gray-500 uppercase">
          Mislukte betaling
        </span>
        <span className={`mt-1 text-2xl font-bold ${paymentCountClass}`}>
          {categoryCounts.PaymentFailed}
        </span>
      </div>
    </div>
  );
}

interface MeldingenCardProps {
  totalAlertsCount: number;
  loadingAlerts: boolean;
  categoryCounts: CategoryCounts;
  onNavigate: (path: string) => void;
}

function MeldingenCard({
  totalAlertsCount,
  loadingAlerts,
  categoryCounts,
  onNavigate,
}: MeldingenCardProps) {
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm lg:col-span-2">
      <SectionTitle title={`Meldingen (${totalAlertsCount})`} />
      {loadingAlerts ? (
        <AlertCategorySkeletons />
      ) : (
        <AlertCategoryGrid categoryCounts={categoryCounts} onNavigate={onNavigate} />
      )}
      <a
        href="/dashboard/organisator/meldingen"
        className="mt-4 block text-center text-base font-medium text-yellow-600 hover:text-yellow-700"
      >
        Alle meldingen
      </a>
    </div>
  );
}

interface ActiveTripsSectionProps {
  activeTrips: Trip[];
}

function ActiveTripsSection({ activeTrips }: ActiveTripsSectionProps) {
  return (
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
  );
}

interface UpcomingTripsSectionProps {
  upcomingTrips: Trip[];
}

function UpcomingTripsSection({ upcomingTrips }: UpcomingTripsSectionProps) {
  return (
    <div>
      <SectionTitle title="Komende reizen" className="mb-6" />
      <div className="space-y-4">
        {upcomingTrips.length > 0 ? (
          upcomingTrips.map((trip) => <TripCard key={trip.id} trip={trip} showLocation={true} />)
        ) : (
          <div className="rounded-lg border border-gray-200 bg-white p-6 text-center shadow-sm">
            <p className="text-base text-gray-500">Geen komende reizen gevonden</p>
          </div>
        )}
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const [loading, setLoading] = useState(true);
  const [activeTrips, setActiveTrips] = useState<Trip[]>([]);
  const [upcomingTrips, setUpcomingTrips] = useState<Trip[]>([]);
  const [weatherData, setWeatherData] = useState<WeatherState>(loadSavedWeatherData);
  const [hijriDate, setHijriDate] = useState<string>(loadSavedHijriDate);
  const [loadingAlerts, setLoadingAlerts] = useState(false);
  const [totalAlertsCount, setTotalAlertsCount] = useState(0);
  const [categoryCounts, setCategoryCounts] = useState<CategoryCounts>({
    Financieel: 0,
    Operationeel: 0,
    Documentatie: 0,
    PaymentFailed: 0,
  });
  const router = useRouter();

  const fetchWeatherData = useCallback(async () => {
    try {
      const response = await fetch('/api/weather');
      const result = await response.json();
      if (!result.success) {
        return;
      }
      const weather = buildWeatherFromItems(result.data.weather as WeatherItem[]);
      setWeatherData(weather);
      localStorage.setItem('weatherData', JSON.stringify(weather));
      if (result.data.hijri?.fullDate) {
        setHijriDate(result.data.hijri.fullDate);
        localStorage.setItem('hijriDate', result.data.hijri.fullDate);
      }
    } catch (err: unknown) {
      console.error('Error fetching weather data:', err);
    }
  }, []);

  const loadTrips = useCallback(async (_organizationId: string) => {
    try {
      // Perf: fetch via /api/organizer/dashboard-trips. The route runs the
      // summary query with the service-role client, skipping per-row RLS
      // evaluation that was dominating cold-cache latency.
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) {
        return;
      }
      const response = await fetch('/api/organizer/dashboard-trips', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) {
        console.error('Error loading trips: HTTP', response.status);
        return;
      }
      const allTrips = (await response.json()) as Trip[];
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      setActiveTrips(filterActiveTrips(allTrips, today));
      setUpcomingTrips(filterUpcomingTrips(allTrips, today));
    } catch (err: unknown) {
      console.error('Error loading trips:', err);
    }
  }, []);

  const loadAlerts = useCallback(async (organizationId: string) => {
    setLoadingAlerts(true);
    try {
      const {
        data,
        error: supabaseError,
        count,
      } = await supabase
        .from('org_alerts')
        // Perf: 'estimated' avoids a full Seq Scan to compute the exact count.
        // The dashboard badge does not need single-row accuracy; an estimate
        // is fine for a "you have N alerts" indicator and is dramatically
        // faster on large alert tables.
        .select('*', { count: 'estimated' })
        .eq('organization_id', organizationId)
        .eq('is_resolved', false)
        .order('created_at', { ascending: false });

      if (supabaseError) {
        console.error('Error loading alerts:', supabaseError);
        return;
      }

      setTotalAlertsCount(count ?? 0);

      const alertData = (data ?? []) as Alert[];
      setCategoryCounts(buildCategoryCountsFromAlerts(alertData));
    } catch (err: unknown) {
      console.error('Error loading alerts:', err);
    } finally {
      setLoadingAlerts(false);
    }
  }, []);

  const handleAccessGranted = useCallback(
    async (resolvedOrganizerUser: OrganizerUser) => {
      // Perf: trips/weather/alerts are independent. Run them concurrently so
      // the dashboard paints after the slowest of the three rather than the
      // sum (~150–400 ms saved on warm cache, more on cold cache).
      await Promise.all([
        loadTrips(resolvedOrganizerUser.organization_id),
        fetchWeatherData(),
        loadAlerts(resolvedOrganizerUser.organization_id),
      ]);
    },
    [loadTrips, fetchWeatherData, loadAlerts],
  );

  const verifyOrganizerAccess = useCallback(
    async (authenticatedUser: User) => {
      const resolvedOrganizerUser = await checkUserRole('organizer');
      if (!resolvedOrganizerUser) {
        await redirectByRole(authenticatedUser.id, router);
        return;
      }
      await handleAccessGranted(resolvedOrganizerUser as OrganizerUser);
    },
    [router, handleAccessGranted],
  );

  useEffect(() => {
    const getUser = async () => {
      try {
        const {
          data: { user: authenticatedUser },
          error: supabaseError,
        } = await supabase.auth.getUser();

        if (supabaseError) {
          console.error('Organizer Dashboard: Error getting user:', supabaseError);
        }

        setLoading(false);

        if (!authenticatedUser) {
          router.push('/login');
          return;
        }

        await verifyOrganizerAccess(authenticatedUser);
      } catch (err: unknown) {
        console.error('Organizer Dashboard: Error getting user:', err);
        setLoading(false);
        router.push('/login');
      }
    };

    getUser();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || !session) {
        router.push('/login');
      }
    });

    return () => subscription.unsubscribe();
  }, [router, verifyOrganizerAccess]);

  const { dayName, day, month } = getCurrentDate();

  if (loading) {
    return <LoadingScreen />;
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader currentPage="dashboard" />

      <PageContainer as="main">
        <PageTitle title="Dashboard" />

        <div className="mb-8 grid grid-cols-1 gap-6 lg:grid-cols-3">
          <DateWeatherCard
            dayName={dayName}
            day={day}
            month={month}
            hijriDate={hijriDate}
            weatherData={weatherData}
          />
          <MeldingenCard
            totalAlertsCount={totalAlertsCount}
            loadingAlerts={loadingAlerts}
            categoryCounts={categoryCounts}
            onNavigate={(path) => router.push(path)}
          />
        </div>

        <ActiveTripsSection activeTrips={activeTrips} />
        <UpcomingTripsSection upcomingTrips={upcomingTrips} />
      </PageContainer>
    </div>
  );
}
