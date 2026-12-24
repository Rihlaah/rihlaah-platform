'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import { useTranslations } from 'next-intl';

import {
  BedSingle,
  Clock,
  CreditCard,
  Eye,
  FileText,
  Home,
  IdCard,
  Landmark,
  Luggage,
  Monitor,
  MousePointerClick,
  Percent,
  Plus,
  ShoppingCart,
  Smartphone,
  Tablet,
  Timer,
  Users,
  Utensils,
  Wallet,
} from 'lucide-react';

import {
  fetchAnalyticsBookings,
  fetchAnalyticsRoomTypes,
  fetchAnalyticsTrips,
} from '@/lib/repositories/booking-analytics-repository';
import { supabase } from '@/lib/supabase/client';
import { isPublicPageBooking, percentageOfViews } from '@/lib/utils/conversion-rate';
import {
  countBookingsWithProvider,
  describeUnconfiguredProvider,
} from '@/lib/utils/payment-provider-stats';
import FunnelStepBar from '@/components/analytics/FunnelStepBar';
import SharedFunnelStepDropOff from '@/components/analytics/FunnelStepDropOff';
import MultiSelect from '@/components/forms/MultiSelect';
import OrganizerHeader from '@/components/layout/OrganizerHeader';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import SectionTitle from '@/components/layout/SectionTitle';
import { useCurrentUser } from '@/hooks/queries/useCurrentUser';
import { useBookingAnalytics } from '@/hooks/queries/useStats';
import { useDashboardGuard } from '@/hooks/useDashboardGuard';

import type { Translate } from '@/lib/i18n/translate';

interface Trip {
  id: string;
  trip_name: string;
  start_date?: string | null;
}

type FunnelStepId =
  'views' | 'persons' | 'rooms' | 'step1' | 'details' | 'payment' | 'clickBook' | 'completed';

interface FunnelStep {
  id: FunnelStepId;
  count: number;
  percentage: number;
  isOptional?: boolean;
  isSecondary?: boolean;
}

interface AnalyticsData {
  funnel: {
    views: number;
    interactions: number;
    checkouts: number;
    sales: number;
  };
  deviceDistribution: {
    mobile: number;
    desktop: number;
    tablet: number;
  };
  conversionRate: number;
  funnelSteps: FunnelStep[];
  secondaryStats: {
    extras: number;
    paymentSchedule: number;
    paymentMethod: number;
  };
}

interface BookingRecord {
  id: string;
  created_at: string;
  trip_id: string;
  booking_status: string;
  extras_selection: string | ExtraItem[] | null;
  payment_method: string | null;
  payment_provider: string | null;
  created_by_admin_auth_user_id: string | null;
  room_selection: string | RoomSelectionItem[] | null;
}

interface ExtraItem {
  name?: string;
}

interface RoomSelectionItem {
  room_type_count_id?: string;
  room_type_label?: string;
  room_type?: string;
}

interface OrgSettings {
  payment_providers_default: Record<string, boolean> | string | null;
  default_room_config: RoomConfigItem[] | string | null;
}

interface RoomConfigItem {
  name?: string;
}

interface RoomStatItem {
  room_type: string;
  unique_sessions: number;
}

type DateRange = 'today' | '7days' | '30days' | 'year' | 'custom';

interface DateBounds {
  start: string;
  end: string;
}

// Helper function to format percentage (only show decimals if needed)
const formatPercentage = (value: number): string => {
  const rounded = parseFloat(value.toFixed(2));
  return rounded === Math.round(rounded) ? rounded.toString() : rounded.toFixed(2);
};

// --- Sub-components ---

interface StatBarProps {
  label: string;
  count: number;
  percentage: number;
  icon: React.ReactNode;
  activeIcon?: React.ReactNode;
  unitLabel?: string;
}

function StatBar({ label, count, percentage, icon, activeIcon, unitLabel }: StatBarProps) {
  const translate = useTranslations('bookings.analytics');
  const unit = unitLabel ?? translate('unit.bookings');
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState<number>(0);

  useEffect(() => {
    const updateWidth = () => {
      if (containerRef.current) {
        setContainerWidth(containerRef.current.clientWidth);
      }
    };

    updateWidth();
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, []);

  return (
    <div
      ref={containerRef}
      className="relative w-full overflow-hidden rounded-lg border-2 border-yellow-500 bg-yellow-500/15"
    >
      <div className="relative flex min-h-13 items-center justify-between px-6 py-0.5 text-yellow-600">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div className="flex-shrink-0 text-yellow-500">{icon}</div>
          <div className="min-w-0">
            <div className="text-base font-semibold break-words">{label}</div>
            <div className="text-base opacity-80">
              {count} {unit}
            </div>
          </div>
        </div>
        <div className="ms-4 flex-shrink-0 text-end">
          <div className="text-xl font-bold">{formatPercentage(percentage)}%</div>
        </div>
      </div>

      <div
        className="absolute start-0 top-0 h-full overflow-hidden bg-yellow-500 transition-all duration-500 ease-out"
        style={{ width: `${percentage}%` }}
      >
        <div
          className="absolute start-0 top-0 flex h-full items-center justify-between px-6 py-0.5 text-white"
          style={{
            width: containerWidth > 0 ? `${containerWidth}px` : '100%',
          }}
        >
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <div className="flex-shrink-0 text-white opacity-90">{activeIcon || icon}</div>
            <div className="min-w-0">
              <div className="text-base font-semibold break-words">{label}</div>
              <div className="text-base opacity-90">
                {count} {unit}
              </div>
            </div>
          </div>
          <div className="ms-4 flex-shrink-0 text-end">
            <div className="text-xl font-bold">{formatPercentage(percentage)}%</div>
          </div>
        </div>
      </div>
    </div>
  );
}

interface FunnelStepsListProps {
  steps: FunnelStep[];
}

function getStepIcon(id: FunnelStepId): React.ReactNode {
  switch (id) {
    case 'views':
      return <Eye className="h-5 w-5" />;
    case 'persons':
      return <Users className="h-5 w-5" />;
    case 'rooms':
      return <Home className="h-5 w-5" />;
    case 'details':
      return <FileText className="h-5 w-5" />;
    case 'payment':
      return <CreditCard className="h-5 w-5" />;
    default:
      return <MousePointerClick className="h-5 w-5" />;
  }
}

interface FunnelStepDropOffProps {
  currentStep: FunnelStep;
  nextStep: FunnelStep;
}

function FunnelStepDropOff({ currentStep, nextStep }: FunnelStepDropOffProps) {
  const dropOffValue =
    currentStep.count > 0 ? ((currentStep.count - nextStep.count) / currentStep.count) * 100 : 0;
  const dropOffAbsolute = Math.max(0, parseFloat(dropOffValue.toFixed(2)));
  const dropText = dropOffAbsolute > 0 ? `-${formatPercentage(dropOffAbsolute)}%` : '-0%';

  return <SharedFunnelStepDropOff dropPercent={dropOffAbsolute} dropText={dropText} />;
}

function FunnelStepsList({ steps }: FunnelStepsListProps) {
  const translate = useTranslations('bookings.analytics');
  return (
    <div className="w-full max-w-full">
      <div className="w-full max-w-full space-y-0">
        {steps.map((step, index) => {
          const nextStep = steps[index + 1];

          return (
            <div key={step.id} className="relative flex w-full flex-col items-stretch">
              <div className="z-20 w-full">
                <FunnelStepBar
                  label={translate(`funnel.${step.id}`)}
                  countText={translate('funnel.sessions', { count: step.count })}
                  percentage={step.percentage}
                  percentageText={`${formatPercentage(step.percentage)}%`}
                  icon={getStepIcon(step.id)}
                />
              </div>

              {nextStep && <FunnelStepDropOff currentStep={step} nextStep={nextStep} />}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// --- Date range helpers ---

function buildTodayRange(now: Date): DateBounds {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);
  return { start: start.toISOString(), end: end.toISOString() };
}

function buildSevenDayRange(now: Date, endOfDay: Date): DateBounds {
  const start = new Date(now);
  start.setDate(start.getDate() - 7);
  start.setHours(0, 0, 0, 0);
  return { start: start.toISOString(), end: endOfDay.toISOString() };
}

function buildThirtyDayRange(now: Date, endOfDay: Date): DateBounds {
  const start = new Date(now);
  start.setDate(start.getDate() - 30);
  start.setHours(0, 0, 0, 0);
  return { start: start.toISOString(), end: endOfDay.toISOString() };
}

function buildYearRange(now: Date, endOfDay: Date): DateBounds {
  const start = new Date(now.getFullYear(), 0, 1, 0, 0, 0);
  return { start: start.toISOString(), end: endOfDay.toISOString() };
}

function buildCustomRange(
  customStartDate: string,
  customEndDate: string,
  endOfDay: Date,
): DateBounds {
  if (!customStartDate || !customEndDate) {
    const now = new Date();
    const fallbackStart = new Date(now.getFullYear(), 0, 1, 0, 0, 0);
    return { start: fallbackStart.toISOString(), end: endOfDay.toISOString() };
  }
  const start = new Date(customStartDate);
  start.setHours(0, 0, 0, 0);
  const end = new Date(customEndDate);
  end.setHours(23, 59, 59, 999);
  return { start: start.toISOString(), end: end.toISOString() };
}

function computeDateBounds(
  dateRange: DateRange,
  customStartDate: string,
  customEndDate: string,
): DateBounds {
  const now = new Date();
  const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);

  switch (dateRange) {
    case 'today':
      return buildTodayRange(now);
    case '7days':
      return buildSevenDayRange(now, endOfDay);
    case '30days':
      return buildThirtyDayRange(now, endOfDay);
    case 'year':
      return buildYearRange(now, endOfDay);
    case 'custom':
      return buildCustomRange(customStartDate, customEndDate, endOfDay);
    default:
      return buildYearRange(now, endOfDay);
  }
}

// --- Analytics calculation helpers ---

interface FunnelRpcRow {
  event_type: string;
  unique_sessions: number;
}

interface DeviceRpcRow {
  device_type: string;
  unique_sessions: number;
}

function buildEventCountMap(funnelData: FunnelRpcRow[] | null): Record<string, number> {
  const eventCounts: Record<string, number> = {};
  if (!funnelData) {
    return eventCounts;
  }
  funnelData.forEach((row) => {
    eventCounts[row.event_type] = row.unique_sessions || 0;
  });
  return eventCounts;
}

function buildDeviceCountMap(deviceData: DeviceRpcRow[] | null): {
  mobile: number;
  desktop: number;
  tablet: number;
} {
  const counts = { mobile: 0, desktop: 0, tablet: 0 };
  if (!deviceData) {
    return counts;
  }
  deviceData.forEach((row) => {
    if (row.device_type === 'mobile') {
      counts.mobile = row.unique_sessions || 0;
    } else if (row.device_type === 'desktop') {
      counts.desktop = row.unique_sessions || 0;
    } else if (row.device_type === 'tablet') {
      counts.tablet = row.unique_sessions || 0;
    }
  });
  return counts;
}

function buildFunnelSteps(
  eventCounts: Record<string, number>,
  completedBookings: number,
  views: number,
): FunnelStep[] {
  const toPercent = (count: number) => parseFloat(percentageOfViews(count, views).toFixed(2));

  const persons = eventCounts.interaction_persons || 0;
  const rooms = eventCounts.interaction_rooms || 0;
  const step1Completed = eventCounts.step_1_completed || 0;
  const detailsForm = eventCounts.interaction_details_form || 0;
  const paymentMethod = eventCounts.interaction_payment_method || 0;
  const clickBook = (eventCounts.click_book || 0) + (eventCounts.purchase_attempt || 0);

  return [
    { id: 'views', count: views, percentage: 100 },
    { id: 'persons', count: persons, percentage: toPercent(persons) },
    { id: 'rooms', count: rooms, percentage: toPercent(rooms) },
    {
      id: 'step1',
      count: step1Completed,
      percentage: toPercent(step1Completed),
    },
    { id: 'details', count: detailsForm, percentage: toPercent(detailsForm) },
    {
      id: 'payment',
      count: paymentMethod,
      percentage: toPercent(paymentMethod),
    },
    { id: 'clickBook', count: clickBook, percentage: toPercent(clickBook) },
    {
      id: 'completed',
      count: completedBookings,
      percentage: toPercent(completedBookings),
    },
  ];
}

interface RpcAnalyticsInput {
  funnelData: FunnelRpcRow[] | null;
  deviceData: DeviceRpcRow[] | null;
}

function computeAnalyticsData(
  rpcData: RpcAnalyticsInput,
  bookings: BookingRecord[],
  bounds: DateBounds,
): AnalyticsData {
  const filteredBookings = bookings.filter((booking) => {
    const bookingDate = new Date(booking.created_at);
    return bookingDate >= new Date(bounds.start) && bookingDate <= new Date(bounds.end);
  });

  const eventCounts = buildEventCountMap(rpcData.funnelData);
  const views = eventCounts.view_page || 0;
  // Like for like with the page views: only bookings made on the public booking page.
  const completedBookings = filteredBookings.filter(isPublicPageBooking).length;

  const funnel = {
    views,
    interactions: eventCounts.interaction_persons || 0,
    checkouts: eventCounts.step2_details || 0,
    sales: completedBookings,
  };

  const funnelSteps = buildFunnelSteps(eventCounts, completedBookings, views);

  const secondaryStats = {
    extras: eventCounts.interaction_extras || 0,
    paymentSchedule: eventCounts.interaction_payment_schedule || 0,
    paymentMethod: eventCounts.interaction_payment_method || 0,
  };

  const deviceDistribution = buildDeviceCountMap(rpcData.deviceData);
  const conversionRate = percentageOfViews(completedBookings, views);

  return { funnel, deviceDistribution, conversionRate, funnelSteps, secondaryStats };
}

// --- Extras helpers ---

function parseExtrasSelection(rawValue: string | ExtraItem[] | null): ExtraItem[] {
  if (!rawValue) {
    return [];
  }
  if (Array.isArray(rawValue)) {
    return rawValue;
  }
  try {
    return JSON.parse(rawValue) as ExtraItem[];
  } catch {
    return [];
  }
}

function countExtrasInBooking(booking: BookingRecord, extrasCount: Record<string, number>): void {
  const extras = parseExtrasSelection(booking.extras_selection);
  if (!Array.isArray(extras)) {
    return;
  }
  extras.forEach((item) => {
    if (item?.name) {
      extrasCount[item.name] = (extrasCount[item.name] || 0) + 1;
    }
  });
}

// --- Room helpers ---

function parseRoomSelection(rawValue: string | RoomSelectionItem[] | null): RoomSelectionItem[] {
  if (!rawValue) {
    return [];
  }
  if (Array.isArray(rawValue)) {
    return rawValue;
  }
  try {
    return JSON.parse(rawValue) as RoomSelectionItem[];
  } catch {
    return [];
  }
}

function resolveRoomName(item: RoomSelectionItem, roomMapping: Record<string, string>): string {
  if (item.room_type_count_id && roomMapping[item.room_type_count_id]) {
    return roomMapping[item.room_type_count_id];
  }
  const rawLabel = item.room_type_label ?? item.room_type ?? '';
  return roomMapping[rawLabel] || rawLabel || 'Onbekend';
}

function getRoomNumber(name: string): number {
  const match = name.match(/(\d+)/);
  return match ? parseInt(match[1], 10) : 999;
}

function isUUID(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

function applyDefaultRoomConfig(settings: OrgSettings | null, knownRoomsSet: Set<string>): void {
  if (!settings?.default_room_config) {
    return;
  }
  try {
    let defaults = settings.default_room_config;
    if (typeof defaults === 'string') {
      defaults = JSON.parse(defaults) as RoomConfigItem[];
    }
    if (Array.isArray(defaults)) {
      defaults.forEach((room) => {
        if (room.name) {
          knownRoomsSet.add(room.name);
        }
      });
    }
  } catch {
    // intentionally ignored
  }
}

// --- Heatmap helpers ---

function getHeatmapColor(count: number, maxCount: number): string {
  if (count === 0) {
    return 'bg-gray-50';
  }
  const ratio = count / maxCount;
  if (ratio >= 0.8) {
    return 'bg-[#C28F01]';
  }
  if (ratio >= 0.6) {
    return 'bg-[#D99F01]';
  }
  if (ratio >= 0.4) {
    return 'bg-[#F4B201]';
  }
  if (ratio >= 0.2) {
    return 'bg-[#F7C84D]';
  }
  return 'bg-[#F9D87A]';
}

function buildHeatmapMatrix(bookings: BookingRecord[]): number[][] {
  const matrix: number[][] = Array(7)
    .fill(null)
    .map(() => Array(24).fill(0));

  bookings.forEach((booking) => {
    const date = new Date(booking.created_at);
    let dayIndex = date.getDay() - 1;
    if (dayIndex < 0) {
      dayIndex = 6;
    }
    const hour = date.getHours();
    matrix[dayIndex][hour]++;
  });

  return matrix;
}

// --- Time helpers ---

function formatDuration(seconds: number, translate: Translate): string {
  if (!seconds) {
    return translate('time.zero');
  }
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = Math.round(seconds % 60);
  return translate('time.duration', { minutes, seconds: remainingSeconds });
}

interface TimeInsight {
  key: 'fast' | 'medium' | 'slow';
  color: string;
  bg: string;
}

function getTimeInsight(seconds: number): TimeInsight {
  const minutes = seconds / 60;
  if (minutes < 10) {
    return { key: 'fast', color: 'text-green-600', bg: 'bg-green-50' };
  }
  if (minutes < 30) {
    return { key: 'medium', color: 'text-yellow-600', bg: 'bg-yellow-50' };
  }
  return { key: 'slow', color: 'text-blue-600', bg: 'bg-blue-50' };
}

// --- Extra icon helper ---

function isFoodExtra(label: string): boolean {
  return label.includes('diner') || label.includes('eten');
}

function isLuggageExtra(label: string): boolean {
  return label.includes('bagage') || label.includes('koffer') || label.includes('baggage');
}

function isTravelDocExtra(label: string): boolean {
  return label.includes('paspoort') || label.includes('visum');
}

function isBedExtra(label: string): boolean {
  return label.includes('babybed') || label.includes('kinderbed') || label.includes('bedje');
}

function getExtraIcon(label: string): React.ReactNode {
  const lower = label.toLowerCase();
  if (isFoodExtra(lower)) {
    return <Utensils className="h-5 w-5" />;
  }
  if (isLuggageExtra(lower)) {
    return <Luggage className="h-5 w-5" />;
  }
  if (isTravelDocExtra(lower)) {
    return <IdCard className="h-5 w-5" />;
  }
  if (isBedExtra(lower)) {
    return <BedSingle className="h-5 w-5" />;
  }
  return <Plus className="h-5 w-5" />;
}

// --- Payment provider config ---

interface ProviderConfig {
  label: string;
  /** Catalog key for the labels that are Dutch words; brand names have none. */
  labelKey?: string;
  icon: React.ReactNode;
  activeIcon?: React.ReactNode;
  matchKeys: string[];
}

const PAYMENT_PROVIDER_CONFIG: Record<string, ProviderConfig> = {
  ideal: {
    label: 'iDEAL',
    icon: (
      <Image
        src="/logos/ideal_coloricon_analytics.png"
        alt="iDEAL"
        width={20}
        height={20}
        className="object-contain"
      />
    ),
    activeIcon: (
      <Image
        src="/logos/ideal_icon_analytics.png"
        alt="iDEAL"
        width={20}
        height={20}
        className="object-contain"
      />
    ),
    matchKeys: ['ideal'],
  },
  bancontact: {
    label: 'Bancontact',
    icon: <CreditCard className="h-5 w-5" />,
    matchKeys: ['bancontact', 'mistercash'],
  },
  credit__debetkaarten__eer_: {
    label: 'Creditcard',
    labelKey: 'provider.creditcard',
    icon: (
      <Image
        src="/logos/cc_coloricon_analytics.png"
        alt=""
        width={20}
        height={20}
        className="object-contain"
      />
    ),
    activeIcon: (
      <Image
        src="/logos/cc_icon_analytics.png"
        alt=""
        width={20}
        height={20}
        className="object-contain"
      />
    ),
    matchKeys: ['creditcard', 'credit', 'visa', 'mastercard'],
  },
  contante_betaling: {
    label: 'Contant',
    labelKey: 'provider.cash',
    icon: (
      <Image
        src="/logos/cash_coloricon_analytics.png"
        alt=""
        width={20}
        height={20}
        className="object-contain"
      />
    ),
    activeIcon: (
      <Image
        src="/logos/cash_icon_analytics.png"
        alt=""
        width={20}
        height={20}
        className="object-contain"
      />
    ),
    matchKeys: ['cash', 'contant', 'deposit'],
  },
  // Stripe orgs: one generic option, Stripe Checkout decides the methods.
  online: {
    label: 'Online betalen',
    labelKey: 'provider.online',
    icon: <CreditCard className="h-5 w-5" />,
    matchKeys: ['online'],
  },
  sofort: { label: 'Sofort', icon: <Landmark className="h-5 w-5" />, matchKeys: ['sofort'] },
  giropay: { label: 'Giropay', icon: <Landmark className="h-5 w-5" />, matchKeys: ['giropay'] },
};

const WEEKDAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;

// --- Stat item interfaces ---

interface DeviceStatItem {
  label: string;
  count: number;
  percentage: number;
  icon: React.ReactNode;
}

interface PaymentStatItem {
  label: string;
  count: number;
  percentage: number;
  icon: React.ReactNode;
  unitLabel: string;
}

interface PaymentProviderStatItem {
  label: string;
  count: number;
  percentage: number;
  icon: React.ReactNode;
  activeIcon?: React.ReactNode;
  unitLabel: string;
}

interface RoomPerformanceStatItem {
  label: string;
  sales: number;
  interest: number;
  conversion: number;
}

interface ExtraStatItem {
  label: string;
  count: number;
  percentage: number;
}

// --- Main page component ---

export default function BookingAnalyticsPage() {
  const translate = useTranslations('bookings.analytics');
  const { data: currentUser, isPending: userPending } = useCurrentUser();
  const organizationId = useMemo(() => currentUser?.organization_id ?? null, [currentUser]);
  const [sideDataLoading, setSideDataLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);
  const [analyticsParams, setAnalyticsParams] = useState<{
    tripIds: string[];
    start: string;
    end: string;
  } | null>(null);
  const [allBookings, setAllBookings] = useState<BookingRecord[]>([]);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [selectedTripIds, setSelectedTripIds] = useState<string[]>([]);
  const [orgSettings, setOrgSettings] = useState<OrgSettings | null>(null);
  const [roomMapping, setRoomMapping] = useState<Record<string, string>>({});
  const [allKnownRooms, setAllKnownRooms] = useState<string[]>([]);
  const [dateRange, setDateRange] = useState<DateRange>('year');
  const [customStartDate, setCustomStartDate] = useState<string>('');
  const [customEndDate, setCustomEndDate] = useState<string>('');

  const getDateRange = useCallback((): DateBounds => {
    return computeDateBounds(dateRange, customStartDate, customEndDate);
  }, [dateRange, customStartDate, customEndDate]);

  const bookingAnalyticsQuery = useBookingAnalytics(
    organizationId,
    analyticsParams ?? { tripIds: [], start: '', end: '' },
  );

  const roomStats = useMemo<RoomStatItem[]>(
    () => (bookingAnalyticsQuery.data?.roomInterest as RoomStatItem[] | undefined) ?? [],
    [bookingAnalyticsQuery.data],
  );

  const timeStats = useMemo<{ avg: number; count: number } | null>(() => {
    const timeData = bookingAnalyticsQuery.data?.timeToConvert as
      Array<{ avg_seconds: number; total_conversions: number }> | undefined;
    if (timeData && Array.isArray(timeData) && timeData.length > 0) {
      return { avg: timeData[0].avg_seconds, count: timeData[0].total_conversions };
    }
    return null;
  }, [bookingAnalyticsQuery.data]);

  const analyticsData = useMemo<AnalyticsData | null>(() => {
    if (!analyticsParams) {
      return null;
    }
    const funnelData = (bookingAnalyticsQuery.data?.funnel as FunnelRpcRow[] | undefined) ?? null;
    const deviceData = (bookingAnalyticsQuery.data?.devices as DeviceRpcRow[] | undefined) ?? null;
    return computeAnalyticsData({ funnelData, deviceData }, allBookings, {
      start: analyticsParams.start,
      end: analyticsParams.end,
    });
  }, [analyticsParams, bookingAnalyticsQuery.data, allBookings]);

  const loading = useMemo(
    () => userPending || bookingAnalyticsQuery.isPending || sideDataLoading,
    [userPending, bookingAnalyticsQuery.isPending, sideDataLoading],
  );
  const combinedError = useMemo(
    () => pageError ?? (bookingAnalyticsQuery.error ? translate('loadFailed') : null),
    [pageError, bookingAnalyticsQuery.error, translate],
  );

  useDashboardGuard();

  const loadTrips = useCallback(async () => {
    if (!organizationId) {
      return;
    }

    try {
      // Card #186: through the analytics RPC, so a marketer can read it too.
      const tripsData = await fetchAnalyticsTrips(supabase, organizationId);
      if (!tripsData) {
        return;
      }

      if (tripsData) {
        const sortedTrips = [...tripsData].sort((tripA, tripB) => {
          const dateA = tripA.start_date ? new Date(tripA.start_date).getTime() : 0;
          const dateB = tripB.start_date ? new Date(tripB.start_date).getTime() : 0;
          return dateB - dateA;
        });
        setTrips(sortedTrips);
      }
    } catch {
      // intentionally ignored
    }
  }, [organizationId]);

  const fetchSideData = useCallback(
    async (activeTripIds: string[], orgId: string): Promise<BookingRecord[]> => {
      const safeBookings = await fetchAnalyticsBookings<BookingRecord>(
        supabase,
        orgId,
        activeTripIds,
      );
      setAllBookings(safeBookings);
      return safeBookings;
    },
    [],
  );

  const fetchRoomAndSettings = useCallback(
    async (tripIdsToFetch: string[], orgId: string): Promise<void> => {
      let roomData: { id: string; room_type: string }[] | null = null;

      if (tripIdsToFetch.length > 0) {
        roomData = await fetchAnalyticsRoomTypes(supabase, orgId, tripIdsToFetch);
      }

      const { data: settingsData } = await supabase
        .from('organization_booking_settings')
        .select('payment_providers_default, default_room_config')
        .eq('organization_id', orgId)
        .single();

      const knownRoomsSet = new Set<string>();
      const mapping: Record<string, string> = {};

      if (roomData) {
        roomData.forEach((roomRow) => {
          if (roomRow.id && roomRow.room_type) {
            mapping[roomRow.id] = roomRow.room_type;
            knownRoomsSet.add(roomRow.room_type);
          }
        });
      }
      setRoomMapping(mapping);

      const safeSettings = settingsData as OrgSettings | null;
      applyDefaultRoomConfig(safeSettings, knownRoomsSet);
      setOrgSettings(safeSettings);
      setAllKnownRooms(Array.from(knownRoomsSet));
    },
    [],
  );

  const runAnalyticsPipeline = useCallback(
    async (orgId: string): Promise<void> => {
      const orgTrips = await fetchAnalyticsTrips(supabase, orgId);

      const bounds = getDateRange();

      if (!orgTrips || orgTrips.length === 0) {
        setAllBookings([]);
        setAnalyticsParams({ tripIds: [], start: bounds.start, end: bounds.end });
        return;
      }

      const tripIds = orgTrips.map((trip) => trip.id);
      const activeTripIds = selectedTripIds.length === 0 ? tripIds : selectedTripIds;

      setAnalyticsParams({ tripIds: activeTripIds, start: bounds.start, end: bounds.end });

      await fetchSideData(activeTripIds, orgId);
      const tripIdsToFetch = selectedTripIds.length > 0 ? selectedTripIds : tripIds;
      await fetchRoomAndSettings(tripIdsToFetch, orgId);
    },
    [selectedTripIds, getDateRange, fetchSideData, fetchRoomAndSettings],
  );

  const loadAnalytics = useCallback(async () => {
    if (!organizationId) {
      return;
    }
    try {
      setSideDataLoading(true);
      setPageError(null);
      await runAnalyticsPipeline(organizationId);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : translate('unknownError');
      setPageError(message || translate('loadFailedPage'));
    } finally {
      setSideDataLoading(false);
    }
  }, [organizationId, runAnalyticsPipeline, translate]);

  useEffect(() => {
    if (organizationId) {
      void loadTrips();
    }
  }, [organizationId, loadTrips]);

  useEffect(() => {
    if (organizationId) {
      void loadAnalytics();
    }
  }, [organizationId, dateRange, customStartDate, customEndDate, selectedTripIds, loadAnalytics]);

  const filterBookingsByDateAndTrip = useCallback(
    (bookings: BookingRecord[]): BookingRecord[] => {
      const { start, end } = getDateRange();
      return bookings.filter((booking) => {
        const bookingDate = new Date(booking.created_at);
        const isWithinDateRange = bookingDate >= new Date(start) && bookingDate <= new Date(end);
        const matchesTrip =
          selectedTripIds.length === 0 || selectedTripIds.includes(booking.trip_id);
        return isWithinDateRange && matchesTrip;
      });
    },
    [getDateRange, selectedTripIds],
  );

  const heatmapData = useMemo(() => {
    const filteredBookings = filterBookingsByDateAndTrip(allBookings);
    const matrix = buildHeatmapMatrix(filteredBookings);
    const maxCount = Math.max(...matrix.flat(), 1);
    const dayNames = WEEKDAY_KEYS.map((day) => translate(`heatmap.short.${day}`));
    return { matrix, dayNames, maxCount };
  }, [allBookings, filterBookingsByDateAndTrip, translate]);

  const getDeviceStats = useCallback((): DeviceStatItem[] => {
    if (!analyticsData) {
      return [];
    }
    const { mobile, desktop, tablet } = analyticsData.deviceDistribution;
    const total = mobile + desktop + tablet;
    if (total === 0) {
      return [];
    }

    return [
      {
        label: translate('device.desktop'),
        count: desktop,
        percentage: parseFloat(((desktop / total) * 100).toFixed(2)),
        icon: <Monitor className="h-5 w-5" />,
      },
      {
        label: translate('device.mobile'),
        count: mobile,
        percentage: parseFloat(((mobile / total) * 100).toFixed(2)),
        icon: <Smartphone className="h-5 w-5" />,
      },
      {
        label: translate('device.tablet'),
        count: tablet,
        percentage: parseFloat(((tablet / total) * 100).toFixed(2)),
        icon: <Tablet className="h-5 w-5" />,
      },
    ].sort((statA, statB) => statB.percentage - statA.percentage);
  }, [analyticsData, translate]);

  const getExtrasStats = useCallback(
    (bookings: BookingRecord[]): ExtraStatItem[] => {
      const filteredBookings = filterBookingsByDateAndTrip(bookings);
      if (filteredBookings.length === 0) {
        return [];
      }

      const extrasCount: Record<string, number> = {};
      filteredBookings.forEach((booking) => {
        if (!booking.extras_selection) {
          return;
        }
        try {
          countExtrasInBooking(booking, extrasCount);
        } catch {
          // intentionally ignored
        }
      });

      const totalBookings = filteredBookings.length;
      const stats = Object.entries(extrasCount).map(([name, count]) => ({
        label: name,
        count,
        percentage: totalBookings > 0 ? parseFloat(((count / totalBookings) * 100).toFixed(2)) : 0,
      }));

      return stats.sort((statA, statB) => statB.percentage - statA.percentage);
    },
    [filterBookingsByDateAndTrip],
  );

  const getPaymentStats = useCallback((): PaymentStatItem[] => {
    if (!analyticsData) {
      return [];
    }

    const filteredBookings = filterBookingsByDateAndTrip(allBookings);

    let fullyPaid = 0;
    let depositPaid = 0;
    filteredBookings.forEach((booking) => {
      if (booking.payment_method === 'deposit') {
        depositPaid++;
      } else {
        fullyPaid++;
      }
    });

    const interestInDeposit = analyticsData.secondaryStats.paymentSchedule || 0;
    const totalBookings = filteredBookings.length;
    const totalViews = analyticsData.funnel.views;

    return [
      {
        label: translate('payment.full'),
        count: fullyPaid,
        percentage:
          totalBookings > 0 ? parseFloat(((fullyPaid / totalBookings) * 100).toFixed(2)) : 0,
        icon: <CreditCard className="h-5 w-5" />,
        unitLabel: translate('unit.bookings'),
      },
      {
        label: translate('payment.deposit'),
        count: depositPaid,
        percentage:
          totalBookings > 0 ? parseFloat(((depositPaid / totalBookings) * 100).toFixed(2)) : 0,
        icon: <Percent className="h-5 w-5" />,
        unitLabel: translate('unit.bookings'),
      },
      {
        label: translate('payment.interest'),
        count: interestInDeposit,
        percentage:
          totalViews > 0 ? parseFloat(((interestInDeposit / totalViews) * 100).toFixed(2)) : 0,
        icon: <MousePointerClick className="h-5 w-5" />,
        unitLabel: translate('unit.sessions'),
      },
    ].sort((statA, statB) => statB.count - statA.count);
  }, [analyticsData, allBookings, filterBookingsByDateAndTrip, translate]);

  const getPaymentProviderStats = useCallback((): PaymentProviderStatItem[] => {
    const filteredBookings = filterBookingsByDateAndTrip(allBookings);

    if (!orgSettings?.payment_providers_default) {
      return [];
    }

    let defaults = orgSettings.payment_providers_default;
    if (typeof defaults === 'string') {
      try {
        defaults = JSON.parse(defaults) as Record<string, boolean>;
      } catch {
        return [];
      }
    }

    const activeStats: PaymentProviderStatItem[] = [];
    const total = filteredBookings.length;

    const enabledKeys = Object.keys(defaults).filter(
      (key) => (defaults as Record<string, boolean>)[key] === true,
    );
    // Stripe orgs store the generic 'online' provider, which is not a configured key.
    if (
      !enabledKeys.includes('online') &&
      countBookingsWithProvider(filteredBookings, ['online'])
    ) {
      enabledKeys.push('online');
    }

    enabledKeys.forEach((key) => {
      const config = PAYMENT_PROVIDER_CONFIG[key] ?? {
        ...describeUnconfiguredProvider(key),
        icon: <Wallet className="h-5 w-5" />,
      };

      const count = countBookingsWithProvider(filteredBookings, config.matchKeys);

      activeStats.push({
        label: config.labelKey ? translate(config.labelKey) : config.label,
        count,
        percentage: total > 0 ? parseFloat(((count / total) * 100).toFixed(2)) : 0,
        icon: config.icon,
        activeIcon: config.activeIcon,
        unitLabel: translate('unit.bookings'),
      });
    });

    return activeStats.sort((statA, statB) => statB.count - statA.count);
  }, [allBookings, orgSettings, filterBookingsByDateAndTrip, translate]);

  const getRoomPerformanceStats = useCallback((): RoomPerformanceStatItem[] => {
    const salesMap: Record<string, number> = {};
    const interestMap: Record<string, number> = {};

    const activeBookings = filterBookingsByDateAndTrip(allBookings);

    activeBookings.forEach((booking) => {
      try {
        const selection = parseRoomSelection(booking.room_selection);
        selection.forEach((item) => {
          if (!item) {
            return;
          }
          const name = resolveRoomName(item, roomMapping);
          salesMap[name] = (salesMap[name] || 0) + 1;
        });
      } catch {
        // intentionally ignored
      }
    });

    roomStats.forEach((item) => {
      const name = roomMapping[item.room_type] || item.room_type;
      interestMap[name] = (interestMap[name] || 0) + item.unique_sessions;
    });

    const allNames = new Set([
      ...allKnownRooms,
      ...Object.keys(salesMap),
      ...Object.keys(interestMap),
    ]);

    const result: RoomPerformanceStatItem[] = [];

    allNames.forEach((name) => {
      if (name === 'Onbekend' || isUUID(name)) {
        return;
      }

      const sales = salesMap[name] || 0;
      const interest = interestMap[name] || 0;

      let conversion = 0;
      if (interest > 0) {
        conversion = (sales / interest) * 100;
      } else if (sales > 0) {
        conversion = 100;
      }

      result.push({ label: name, sales, interest, conversion: parseFloat(conversion.toFixed(2)) });
    });

    return result.sort((itemA, itemB) => {
      const numA = getRoomNumber(itemA.label);
      const numB = getRoomNumber(itemB.label);
      if (numA !== numB) {
        return numA - numB;
      }
      return itemA.label.localeCompare(itemB.label);
    });
  }, [allBookings, allKnownRooms, roomMapping, roomStats, filterBookingsByDateAndTrip]);

  if (loading && !analyticsData) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganizerHeader currentPage="boekingen-analytics" />
        <PageContainer>
          <div className="text-center">{translate('loading')}</div>
        </PageContainer>
      </div>
    );
  }

  if (combinedError && !analyticsData) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganizerHeader currentPage="boekingen-analytics" />
        <PageContainer>
          <div className="text-center text-red-600">{combinedError}</div>
        </PageContainer>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader currentPage="boekingen-analytics" />

      <PageContainer>
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <PageTitle title={translate('title')} />

          <div className="flex flex-wrap items-center gap-4">
            <div className="w-[300px]">
              <MultiSelect
                options={trips.map((trip) => ({
                  value: trip.id,
                  label: trip.trip_name,
                }))}
                selectedValues={selectedTripIds}
                onChange={setSelectedTripIds}
                placeholder={translate('allTrips')}
                singularLabel="reis"
                pluralLabel={translate('tripsPlural')}
              />
            </div>

            <select
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value as DateRange)}
              className="rounded-lg border border-gray-300 px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
            >
              <option value="today">{translate('period.today')}</option>
              <option value="7days">{translate('period.days7')}</option>
              <option value="30days">{translate('period.days30')}</option>
              <option value="year">{translate('period.year')}</option>
              <option value="custom">{translate('period.custom')}</option>
            </select>

            {dateRange === 'custom' && (
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="date"
                  value={customStartDate}
                  onChange={(e) => setCustomStartDate(e.target.value)}
                  className="rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                />
                <span className="text-gray-600">{translate('period.to')}</span>
                <input
                  type="date"
                  value={customEndDate}
                  onChange={(e) => setCustomEndDate(e.target.value)}
                  className="rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                />
              </div>
            )}
          </div>
        </div>

        {combinedError && (
          <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4">
            <p className="text-red-800">{combinedError}</p>
          </div>
        )}

        {analyticsData && (
          <>
            <div className="mb-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl bg-white p-6 text-center shadow-sm">
                <div className="mb-2 flex items-center justify-center">
                  <Eye className="me-2 h-6 w-6 text-yellow-400" />
                  <div className="text-base text-gray-600">{translate('kpi.viewed')}</div>
                </div>
                <div className="mb-1 text-4xl font-bold text-yellow-400">
                  {analyticsData.funnel.views}
                </div>
              </div>

              <div className="rounded-xl bg-white p-6 text-center shadow-sm">
                <div className="mb-2 flex items-center justify-center">
                  <MousePointerClick className="me-2 h-6 w-6 text-yellow-400" />
                  <div className="text-base text-gray-600">{translate('kpi.interaction')}</div>
                </div>
                <div className="mb-1 text-4xl font-bold text-yellow-400">
                  {analyticsData.funnel.interactions}
                </div>
              </div>

              <div className="rounded-xl bg-white p-6 text-center shadow-sm">
                <div className="mb-2 flex items-center justify-center">
                  <ShoppingCart className="me-2 h-6 w-6 text-yellow-400" />
                  <div className="text-base text-gray-600">{translate('kpi.completed')}</div>
                </div>
                <div className="mb-1 text-4xl font-bold text-yellow-400">
                  {analyticsData.funnel.sales}
                </div>
              </div>

              <div className="rounded-xl bg-white p-6 text-center shadow-sm">
                <div className="mb-2 flex items-center justify-center">
                  <Percent className="me-2 h-6 w-6 text-yellow-400" />
                  <div className="text-base text-gray-600">{translate('kpi.conversion')}</div>
                </div>
                <div className="mb-1 text-4xl font-bold text-yellow-400">
                  {formatPercentage(analyticsData.conversionRate)}%
                </div>
              </div>
            </div>

            <div className="mb-8 rounded-xl bg-white p-6 shadow-sm">
              <SectionTitle title={translate('funnel.title')} className="mb-6" />
              <div className="w-full">
                <FunnelStepsList steps={analyticsData.funnelSteps} />
              </div>
            </div>

            <div className="mb-8">
              <div className="rounded-xl bg-white p-6 shadow-sm">
                <SectionTitle title={translate('heatmap.title')} className="mb-6" />
                <div className="overflow-x-auto">
                  <div className="inline-block min-w-full">
                    <div className="mb-2 grid grid-cols-[80px_repeat(24,1fr)] gap-1">
                      <div className="text-sm font-medium text-gray-500"></div>
                      {Array.from({ length: 24 }, (_, hourIndex) => (
                        <div
                          key={hourIndex}
                          className="text-center text-sm font-medium text-gray-500"
                        >
                          {hourIndex.toString().padStart(2, '0')}
                        </div>
                      ))}
                    </div>

                    {heatmapData.dayNames.map((dayName, dayIndex) => (
                      <div
                        key={dayIndex}
                        className="mb-1 grid grid-cols-[80px_repeat(24,1fr)] gap-1"
                      >
                        <div className="flex items-center text-sm font-medium text-gray-700">
                          {dayName}
                        </div>

                        {Array.from({ length: 24 }, (_, hour) => {
                          const count = heatmapData.matrix[dayIndex][hour];
                          const colorClass = getHeatmapColor(count, heatmapData.maxCount);
                          const textColor =
                            colorClass.includes('#C28F01') || colorClass.includes('#D99F01')
                              ? 'text-white'
                              : 'text-gray-700';
                          const dayFullName = translate(`heatmap.long.${WEEKDAY_KEYS[dayIndex]}`);
                          const hourLabel = hour.toString().padStart(2, '0');
                          const nextHourLabel = (hour + 1).toString().padStart(2, '0');
                          const tooltip = translate('heatmap.tooltip', {
                            day: dayFullName,
                            from: hourLabel,
                            to: nextHourLabel,
                            count,
                          });
                          let cellDisplay: number | string = '';
                          if (count > 9) {
                            cellDisplay = '9+';
                          } else if (count > 0) {
                            cellDisplay = count;
                          }

                          return (
                            <div
                              key={hour}
                              className={`${colorClass} flex min-h-[30px] min-w-[30px] items-center justify-center rounded-sm border border-gray-200 text-sm font-medium ${textColor} cursor-pointer transition-opacity hover:opacity-80`}
                              title={tooltip}
                            >
                              {cellDisplay}
                            </div>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mt-6 flex items-center justify-center gap-4 text-xs text-gray-600">
                  <span>{translate('heatmap.less')}</span>
                  <div className="flex gap-1">
                    <div className="h-4 w-4 rounded-sm border border-gray-200 bg-gray-50"></div>
                    <div className="h-4 w-4 rounded-sm border border-gray-200 bg-[#F9D87A]"></div>
                    <div className="h-4 w-4 rounded-sm border border-gray-200 bg-[#F7C84D]"></div>
                    <div className="h-4 w-4 rounded-sm border border-gray-200 bg-[#F4B201]"></div>
                    <div className="h-4 w-4 rounded-sm border border-gray-200 bg-[#D99F01]"></div>
                    <div className="h-4 w-4 rounded-sm border border-gray-200 bg-[#C28F01]"></div>
                  </div>
                  <span>{translate('heatmap.more')}</span>
                </div>
              </div>
            </div>

            <div className="mb-8 grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="flex h-[400px] flex-col rounded-xl bg-white p-6 shadow-sm">
                <SectionTitle title={translate('section.devices')} className="mb-6" />
                <div className="flex-1 space-y-4 overflow-y-auto pe-2">
                  <DeviceStatsContent getDeviceStats={getDeviceStats} />
                </div>
              </div>

              <div className="flex h-[400px] flex-col rounded-xl bg-white p-6 shadow-sm">
                <SectionTitle title={translate('section.extras')} className="mb-6" />
                <div className="flex-1 space-y-4 overflow-y-auto pe-2">
                  <ExtrasStatsContent allBookings={allBookings} getExtrasStats={getExtrasStats} />
                </div>
              </div>

              <div className="flex h-[400px] flex-col rounded-xl bg-white p-6 shadow-sm">
                <SectionTitle title={translate('section.payment')} className="mb-6" />
                <div className="flex-1 space-y-4 overflow-y-auto pe-2">
                  <PaymentStatsContent getPaymentStats={getPaymentStats} />
                </div>
              </div>

              <div className="flex h-[400px] flex-col rounded-xl bg-white p-6 shadow-sm">
                <SectionTitle title={translate('section.providers')} className="mb-6" />
                <div className="flex-1 space-y-4 overflow-y-auto pe-2">
                  <PaymentProviderStatsContent
                    loading={loading}
                    getPaymentProviderStats={getPaymentProviderStats}
                  />
                </div>
              </div>

              <div className="flex h-[400px] flex-col rounded-xl bg-white p-6 shadow-sm">
                <SectionTitle title={translate('section.rooms')} className="mb-6" />
                <div className="flex-1 space-y-4 overflow-y-auto pe-2">
                  <RoomPerformanceStatsContent getRoomPerformanceStats={getRoomPerformanceStats} />
                </div>
              </div>

              <div className="flex flex-col justify-between rounded-xl bg-white p-6 shadow-sm">
                <SectionTitle title={translate('section.decisionTime')} className="mb-4" />
                <TimeToConvertContent timeStats={timeStats} />
              </div>
            </div>
          </>
        )}
      </PageContainer>
    </div>
  );
}

// --- Stat card sub-components to reduce main component complexity ---

interface DeviceStatsContentProps {
  getDeviceStats: () => DeviceStatItem[];
}

function DeviceStatsContent({ getDeviceStats }: DeviceStatsContentProps) {
  const translate = useTranslations('bookings.analytics');
  const stats = getDeviceStats();
  if (stats.length === 0) {
    return (
      <div className="flex h-full items-center justify-center text-gray-400 italic">
        {translate('empty')}
      </div>
    );
  }
  return (
    <>
      {stats.map((device) => (
        <StatBar
          key={device.label}
          label={device.label}
          count={device.count}
          percentage={device.percentage}
          icon={device.icon}
          unitLabel="sessies"
        />
      ))}
    </>
  );
}

interface ExtrasStatsContentProps {
  allBookings: BookingRecord[];
  getExtrasStats: (bookings: BookingRecord[]) => ExtraStatItem[];
}

function ExtrasStatsContent({ allBookings, getExtrasStats }: ExtrasStatsContentProps) {
  const stats = getExtrasStats(allBookings);
  if (stats.length === 0) {
    return (
      <div className="flex h-full items-center justify-center text-gray-400 italic">
        Geen extra&#39;s geboekt in deze periode.
      </div>
    );
  }
  return (
    <>
      {stats.map((extra) => (
        <StatBar
          key={extra.label}
          label={extra.label}
          count={extra.count}
          percentage={extra.percentage}
          icon={getExtraIcon(extra.label)}
        />
      ))}
    </>
  );
}

interface PaymentStatsContentProps {
  getPaymentStats: () => PaymentStatItem[];
}

function PaymentStatsContent({ getPaymentStats }: PaymentStatsContentProps) {
  const translate = useTranslations('bookings.analytics');
  const stats = getPaymentStats();
  const hasData = stats.some((stat) => stat.count > 0);
  if (!hasData) {
    return (
      <div className="flex h-full items-center justify-center text-gray-400 italic">
        {translate('empty')}
      </div>
    );
  }
  return (
    <>
      {stats.map((item) => (
        <StatBar
          key={item.label}
          label={item.label}
          count={item.count}
          percentage={item.percentage}
          icon={item.icon}
          unitLabel={item.unitLabel}
        />
      ))}
    </>
  );
}

interface PaymentProviderStatsContentProps {
  loading: boolean;
  getPaymentProviderStats: () => PaymentProviderStatItem[];
}

function PaymentProviderStatsContent({
  loading,
  getPaymentProviderStats,
}: PaymentProviderStatsContentProps) {
  const translate = useTranslations('bookings.analytics');
  const stats = getPaymentProviderStats();
  if (stats.length === 0 && !loading) {
    return (
      <div className="flex h-full items-center justify-center text-gray-400 italic">
        {translate('emptyProviders')}
      </div>
    );
  }
  return (
    <>
      {stats.map((item) => (
        <StatBar
          key={item.label}
          label={item.label}
          count={item.count}
          percentage={item.percentage}
          icon={item.icon}
          activeIcon={item.activeIcon}
          unitLabel="boekingen"
        />
      ))}
    </>
  );
}

interface RoomPerformanceStatsContentProps {
  getRoomPerformanceStats: () => RoomPerformanceStatItem[];
}

function RoomPerformanceStatsContent({
  getRoomPerformanceStats,
}: RoomPerformanceStatsContentProps) {
  const translate = useTranslations('bookings.analytics');
  const stats = getRoomPerformanceStats();
  if (stats.length === 0) {
    return (
      <div className="flex h-full items-center justify-center text-gray-400 italic">
        {translate('empty')}
      </div>
    );
  }
  return (
    <>
      {stats.map((item) => (
        <StatBar
          key={item.label}
          label={item.label}
          count={item.sales}
          unitLabel={translate('unit.bookingsOfInterested', { count: item.interest })}
          percentage={item.conversion}
          icon={<BedSingle className="h-5 w-5" />}
        />
      ))}
    </>
  );
}

interface TimeToConvertContentProps {
  timeStats: { avg: number; count: number } | null;
}

function TimeToConvertContent({ timeStats }: TimeToConvertContentProps) {
  const translate = useTranslations('bookings.analytics');
  if (!timeStats || timeStats.count === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center text-gray-400 italic">
        <Timer className="mb-2 h-8 w-8 opacity-20" />
        <div>{translate('noDataYet')}</div>
      </div>
    );
  }

  const insight = getTimeInsight(timeStats.avg);

  return (
    <div className="flex h-full flex-col justify-center">
      <div className="mb-2 flex items-center gap-3">
        <div className={`rounded-full p-3 ${insight.bg}`}>
          <Clock className={`h-6 w-6 ${insight.color}`} />
        </div>
        <div>
          <div className="text-3xl font-bold text-gray-900">
            {formatDuration(timeStats.avg, translate)}
          </div>
          <div className="text-sm text-gray-500">{translate('time.average')}</div>
        </div>
      </div>

      <div className={`mt-4 rounded-lg px-4 py-3 ${insight.bg} border border-transparent`}>
        <div className={`font-semibold ${insight.color}`}>
          {translate(`time.${insight.key}.label`)}
        </div>
        <div className={`text-base ${insight.color} opacity-80`}>
          {translate(`time.${insight.key}.desc`)}
        </div>
      </div>

      <div className="mt-4 text-center text-base text-gray-400">
        {translate('time.basedOn', { count: timeStats.count })}
      </div>
    </div>
  );
}
