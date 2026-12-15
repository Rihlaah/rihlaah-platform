'use client';

import { useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { isSignedOutAuthEvent } from '@/lib/auth/dashboard-guard';
import { checkUserRole } from '@/lib/auth-utils';
import { userService } from '@/lib/database';
import { calculateTripStatus } from '@/lib/helpers/trip-utils';
import { type EnabledLocale, intlTagOf } from '@/lib/i18n/locale-registry';
import { getCurrentOrganizationId } from '@/lib/storage/organization-storage';
import { supabase } from '@/lib/supabase/client';
import { hijriDateText, parseHijriApiDate } from '@/lib/utils/hijri-date';
import Logo from '@/components/layout/Logo';
import OrganizerHeader from '@/components/layout/OrganizerHeader';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import SectionTitle from '@/components/layout/SectionTitle';
import PaymentOnboardingBanner from '@/components/organizer/PaymentOnboardingBanner';
import TripCard from '@/components/ui/TripCard';
import { useDashboardAlerts } from '@/hooks/queries/useAlerts';
import { useDashboardTrips, useWeather } from '@/hooks/queries/useStats';
import { useAppLocale } from '@/hooks/useAppLocale';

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
  } catch {
    return { mekka: { temperature: null, time: null }, medina: { temperature: null, time: null } };
  }
}

const FALLBACK_HIJRI_TEXT = '24 Safar 1447 AH';
const FALLBACK_HIJRI_API_DATE = '24-02-1447';

function loadSavedHijriDate(): string {
  if (typeof window === 'undefined') {
    return FALLBACK_HIJRI_TEXT;
  }
  return localStorage.getItem('hijriDate') ?? FALLBACK_HIJRI_TEXT;
}

// The day-month-year string next to the saved text: English and Arabic are written from it.
function loadSavedHijriApiDate(): string {
  if (typeof window === 'undefined') {
    return FALLBACK_HIJRI_API_DATE;
  }
  return localStorage.getItem('hijriApiDate') ?? FALLBACK_HIJRI_API_DATE;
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

function filterActiveTrips(allTrips: Trip[]): Trip[] {
  return allTrips.filter(
    (trip) => calculateTripStatus(trip.start_date, trip.end_date) === 'on_trip',
  );
}

function filterUpcomingTrips(allTrips: Trip[]): Trip[] {
  return allTrips
    .filter((trip) => calculateTripStatus(trip.start_date, trip.end_date) === 'planned')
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

function capitalised(text: string): string {
  return text.charAt(0).toLocaleUpperCase() + text.slice(1);
}

function getCurrentDate(locale: EnabledLocale) {
  const now = new Date();
  const tag = intlTagOf(locale);
  const dayName = new Intl.DateTimeFormat(tag, { weekday: 'long' }).format(now);
  const month = new Intl.DateTimeFormat(tag, { month: 'long' }).format(now);
  return { dayName: capitalised(dayName), day: now.getDate(), month };
}

async function redirectByRole(userId: string, router: ReturnType<typeof useRouter>) {
  const dbUser = await userService.getById(userId);
  if (!dbUser) {
    router.replace('/login');
    return;
  }
  const { getPrimaryRole, filterWebAccessibleRoles } = await import('@/lib/helpers/role-utils');
  const userRoles = Array.isArray(dbUser.role) ? dbUser.role : [dbUser.role];
  const primaryRole = getPrimaryRole(filterWebAccessibleRoles(userRoles));
  const roleRoutes: Record<string, string> = {
    pilgrim: '/dashboard/pilgrim',
  };
  // Same destinations as before — `replace` so the page a wrong-role visitor
  // never sees does not become a back-stack entry that re-runs this guard.
  router.replace((primaryRole && roleRoutes[primaryRole]) ?? '/login');
}

function LoadingScreen() {
  const translate = useTranslations('common.status');
  return (
    <div className="flex min-h-screen items-center justify-center bg-white">
      <div className="text-center">
        <Logo size="2xl" showTagline={true} className="mb-4" />
        <p className="text-gray-500">{translate('loading')}</p>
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
  const translate = useTranslations('organization.dashboard');
  const label =
    temperature !== null
      ? translate('weather.row', { temperature, city })
      : translate('weather.loadingRow', { city });
  return (
    <div className="flex items-center justify-center space-x-2">
      <SunIcon />
      <span className="text-base font-medium text-gray-800">{label}</span>
    </div>
  );
}

function DateWeatherCard({ dayName, day, month, hijriDate, weatherData }: DateWeatherCardProps) {
  const translate = useTranslations('organization.dashboard');
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
      <div className="text-center">
        <h2 className="mb-1 text-2xl font-bold text-gray-800">{dayName}</h2>
        <p className="mb-4 text-xl text-gray-600">
          {day} {month}
        </p>
        <p className="mb-4 text-base text-gray-500">{hijriDate}</p>
        <div className="space-y-2">
          <WeatherRow
            temperature={weatherData.mekka.temperature}
            city={translate('weather.mekka')}
          />
          <WeatherRow
            temperature={weatherData.medina.temperature}
            city={translate('weather.medina')}
          />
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
  const translate = useTranslations('organization.dashboard');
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
      alt={translate('alerts.paymentFailed')}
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
  const translate = useTranslations('organization.dashboard');
  const paymentCountClass = categoryCounts.PaymentFailed > 0 ? 'text-red-600' : 'text-gray-900';
  return (
    <div className="grid grid-cols-4 gap-4">
      <div
        onClick={() => onNavigate('/dashboard/organisator/meldingen?category=Financieel')}
        className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-gray-100 p-4 transition-colors hover:bg-gray-50"
      >
        <Image
          src="/icons/finance_icon.png"
          alt={translate('alerts.financial')}
          width={40}
          height={40}
          className="mb-2 object-contain"
        />
        <span className="text-xs font-medium tracking-wide text-gray-500 uppercase">
          {translate('alerts.financial')}
        </span>
        <span className="mt-1 text-2xl font-bold text-gray-900">{categoryCounts.Financieel}</span>
      </div>
      <div
        onClick={() => onNavigate('/dashboard/organisator/meldingen?category=Operationeel')}
        className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-gray-100 p-4 transition-colors hover:bg-gray-50"
      >
        <Image
          src="/icons/operations_icon.png"
          alt={translate('alerts.operational')}
          width={40}
          height={40}
          className="mb-2 object-contain"
        />
        <span className="text-xs font-medium tracking-wide text-gray-500 uppercase">
          {translate('alerts.operational')}
        </span>
        <span className="mt-1 text-2xl font-bold text-gray-900">{categoryCounts.Operationeel}</span>
      </div>
      <div
        onClick={() => onNavigate('/dashboard/organisator/meldingen?category=Documentatie')}
        className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-gray-100 p-4 transition-colors hover:bg-gray-50"
      >
        <Image
          src="/icons/documentation_icon.png"
          alt={translate('alerts.documentation')}
          width={40}
          height={40}
          className="mb-2 object-contain"
        />
        <span className="text-xs font-medium tracking-wide text-gray-500 uppercase">
          {translate('alerts.documentation')}
        </span>
        <span className="mt-1 text-2xl font-bold text-gray-900">{categoryCounts.Documentatie}</span>
      </div>
      <div
        onClick={() => onNavigate('/dashboard/organisator/meldingen?category=PaymentFailed')}
        className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-gray-100 p-4 transition-colors hover:bg-gray-50"
      >
        <PaymentFailedIcon />
        <span className="text-xs font-medium tracking-wide text-gray-500 uppercase">
          {translate('alerts.paymentFailed')}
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
  const translate = useTranslations('organization.dashboard');
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm lg:col-span-2">
      <SectionTitle title={translate('alerts.title', { count: totalAlertsCount })} />
      {loadingAlerts ? (
        <AlertCategorySkeletons />
      ) : (
        <AlertCategoryGrid categoryCounts={categoryCounts} onNavigate={onNavigate} />
      )}
      <a
        href="/dashboard/organisator/meldingen"
        className="text-brand-text mt-4 block text-center text-base font-medium hover:text-yellow-800"
      >
        {translate('alerts.all')}
      </a>
    </div>
  );
}

interface ActiveTripsSectionProps {
  activeTrips: Trip[];
}

function ActiveTripsSection({ activeTrips }: ActiveTripsSectionProps) {
  const translate = useTranslations('organization.dashboard');
  return (
    <div className="mb-8">
      <SectionTitle title={translate('trips.activeTitle')} className="mb-6" />
      <div className="space-y-4">
        {activeTrips.length > 0 ? (
          activeTrips.map((trip) => <TripCard key={trip.id} trip={trip} showLocation={true} />)
        ) : (
          <div className="rounded-lg border border-gray-200 bg-white p-6 text-center shadow-sm">
            <p className="text-base font-medium text-gray-500">{translate('trips.activeEmpty')}</p>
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
  const translate = useTranslations('organization.dashboard');
  return (
    <div>
      <SectionTitle title={translate('trips.upcomingTitle')} className="mb-6" />
      <div className="space-y-4">
        {upcomingTrips.length > 0 ? (
          upcomingTrips.map((trip) => <TripCard key={trip.id} trip={trip} showLocation={true} />)
        ) : (
          <div className="rounded-lg border border-gray-200 bg-white p-6 text-center shadow-sm">
            <p className="text-base text-gray-500">{translate('trips.upcomingEmpty')}</p>
          </div>
        )}
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const translate = useTranslations('organization.dashboard');
  const locale = useAppLocale();
  const [loading, setLoading] = useState(true);
  const [weatherData, setWeatherData] = useState<WeatherState>(loadSavedWeatherData);
  const [hijriDate, setHijriDate] = useState<string>(loadSavedHijriDate);
  const [hijriApiDate, setHijriApiDate] = useState<string>(loadSavedHijriApiDate);
  const router = useRouter();

  // Perf: trips/weather/alerts are independent. React Query fires all three
  // enabled queries concurrently, so the dashboard paints after the slowest
  // of the three rather than the sum — same effect as the old Promise.all.
  const organizationId = getCurrentOrganizationId();
  const { data: weatherResult } = useWeather();
  const { data: tripsData } = useDashboardTrips(organizationId);
  const { data: alertsResult, isPending: loadingAlerts } = useDashboardAlerts(organizationId);

  const allTrips = (tripsData ?? []) as Trip[];
  const activeTrips = filterActiveTrips(allTrips);
  const upcomingTrips = filterUpcomingTrips(allTrips);

  const totalAlertsCount = alertsResult?.count ?? 0;
  const categoryCounts = buildCategoryCountsFromAlerts(
    (alertsResult?.alerts ?? []) as unknown as Alert[],
  );

  useEffect(() => {
    const weatherPayload = weatherResult as
      { weather: WeatherItem[]; hijri?: { fullDate?: string; date?: string } } | undefined;
    if (!weatherPayload) {
      return;
    }
    const weather = buildWeatherFromItems(weatherPayload.weather);
    setWeatherData(weather);
    localStorage.setItem('weatherData', JSON.stringify(weather));
    if (weatherPayload.hijri?.fullDate) {
      setHijriDate(weatherPayload.hijri.fullDate);
      localStorage.setItem('hijriDate', weatherPayload.hijri.fullDate);
    }
    if (weatherPayload.hijri?.date) {
      setHijriApiDate(weatherPayload.hijri.date);
      localStorage.setItem('hijriApiDate', weatherPayload.hijri.date);
    }
  }, [weatherResult]);

  const verifyOrganizerAccess = useCallback(
    async (authenticatedUser: User) => {
      const resolvedOrganizerUser = await checkUserRole('organizer');
      if (!resolvedOrganizerUser) {
        await redirectByRole(authenticatedUser.id, router);
      }
    },
    [router],
  );

  useEffect(() => {
    const getUser = async () => {
      try {
        const {
          data: { user: authenticatedUser },
        } = await supabase.auth.getUser();

        setLoading(false);

        if (!authenticatedUser) {
          router.replace('/login');
          return;
        }

        await verifyOrganizerAccess(authenticatedUser);
      } catch {
        setLoading(false);
        router.replace('/login');
      }
    };

    getUser();

    // Only an explicit sign-out is authoritative here — see dashboard-guard.ts.
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (isSignedOutAuthEvent(event)) {
        router.replace('/login');
      }
    });

    return () => subscription.unsubscribe();
  }, [router, verifyOrganizerAccess]);

  const { dayName, day, month } = getCurrentDate(locale);

  if (loading) {
    return <LoadingScreen />;
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader currentPage="dashboard" />

      <PageContainer as="main">
        <PageTitle title={translate('title')} />
        <PaymentOnboardingBanner organizationId={organizationId} />

        <div className="mb-8 grid grid-cols-1 gap-6 lg:grid-cols-3">
          <DateWeatherCard
            dayName={dayName}
            day={day}
            month={month}
            hijriDate={hijriDateText({
              locale,
              serviceText: hijriDate,
              parts: parseHijriApiDate(hijriApiDate),
              translate,
            })}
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
