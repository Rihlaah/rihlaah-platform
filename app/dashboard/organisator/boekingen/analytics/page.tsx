'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

import {
  ArrowDown,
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
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { supabase } from '@/lib/supabase/client';
import MultiSelect from '@/components/forms/MultiSelect';
import OrganisatorHeader from '@/components/layout/OrganisatorHeader';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import SectionTitle from '@/components/layout/SectionTitle';

interface AnalyticsEvent {
  event_type: string;
  device_type: string;
  session_id: string;
  trip_id: string;
  created_at: string;
}

interface Trip {
  id: string;
  reisnaam: string;
  startdatum?: string | null;
}

interface FunnelStep {
  label: string;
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

type DateRange = 'today' | '7days' | '30days' | 'year' | 'custom';

// Helper function to format percentage (only show decimals if needed)
const formatPercentage = (value: number): string => {
  const rounded = parseFloat(value.toFixed(2));
  // If it's a whole number, don't show decimals
  return rounded === Math.round(rounded) ? rounded.toString() : rounded.toFixed(2);
};

// FunnelStepBar Component
interface FunnelStepBarProps {
  label: string;
  count: number;
  percentage: number;
  icon: React.ReactNode;
}

function FunnelStepBar({ label, count, percentage, icon }: FunnelStepBarProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState<number>(0);

  useEffect(() => {
    const updateWidth = () => {
      if (containerRef.current) {
        setContainerWidth(containerRef.current.offsetWidth);
      }
    };

    updateWidth();
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, []);

  return (
    <div
      ref={containerRef}
      className="relative h-16 w-full overflow-hidden rounded-lg border-2 border-yellow-500 bg-yellow-500/15"
    >
      {/* LAAG 1: Achtergrond (Wit) - Zichtbaar bij 0% vulling of het lege deel */}
      <div className="absolute inset-0 flex items-center justify-between px-6 text-yellow-600">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div className="flex-shrink-0 text-yellow-500">{icon}</div>
          <div className="min-w-0">
            <div className="truncate text-base font-semibold">{label}</div>
            <div className="text-base opacity-80">{count} sessies</div>
          </div>
        </div>
        <div className="ml-4 flex-shrink-0 text-right">
          <div className="text-xl font-bold">{formatPercentage(percentage)}%</div>
        </div>
      </div>

      {/* LAAG 2: Vulling (Geel) - Zichtbaar bij vulling, ligt BOVENOP laag 1 */}
      <div
        className="absolute top-0 left-0 h-full overflow-hidden bg-yellow-500 transition-all duration-500 ease-out"
        style={{ width: `${percentage}%` }}
      >
        {/* 
          TRUC: Gebruik de gemeten container breedte om de tekst exact op dezelfde plek te houden
          De inner div heeft de volledige container breedte, maar wordt geclipt door de parent overflow
        */}
        <div
          className="absolute top-0 left-0 flex h-full items-center justify-between px-6 text-white"
          style={{
            width: containerWidth > 0 ? `${containerWidth}px` : '100%',
          }}
        >
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <div className="flex-shrink-0 text-white opacity-90">{icon}</div>
            <div className="min-w-0">
              <div className="truncate text-base font-semibold">{label}</div>
              <div className="text-base opacity-90">{count} sessies</div>
            </div>
          </div>
          <div className="ml-4 flex-shrink-0 text-right">
            <div className="text-xl font-bold">{formatPercentage(percentage)}%</div>
          </div>
        </div>
      </div>
    </div>
  );
}

// StatBar Component (for extras list)
interface StatBarProps {
  label: string;
  count: number;
  percentage: number;
  icon: React.ReactNode; // Standaard icoon (voor lichte achtergrond)
  activeIcon?: React.ReactNode; // NIEUW: Icoon voor op de gevulde balk (wit)
  unitLabel?: string;
}

function StatBar({
  label,
  count,
  percentage,
  icon,
  activeIcon,
  unitLabel = 'boekingen',
}: StatBarProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState<number>(0);

  useEffect(() => {
    const updateWidth = () => {
      if (containerRef.current) {
        setContainerWidth(containerRef.current.offsetWidth);
      }
    };

    updateWidth();
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, []);

  return (
    <div
      ref={containerRef}
      className="relative h-14 w-full overflow-hidden rounded-lg border-2 border-yellow-500 bg-yellow-500/15"
    >
      {/* LAAG 1: Achtergrond (Geel 15% opacity) - Zichtbaar bij 0% vulling of het lege deel */}
      <div className="absolute inset-0 flex items-center justify-between px-6 text-yellow-600">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div className="flex-shrink-0 text-yellow-500">{icon}</div>
          <div className="min-w-0">
            <div className="truncate text-base font-semibold">{label}</div>
            <div className="text-base opacity-80">
              {count} {unitLabel}
            </div>
          </div>
        </div>
        <div className="ml-4 flex-shrink-0 text-right">
          <div className="text-xl font-bold">{formatPercentage(percentage)}%</div>
        </div>
      </div>

      {/* LAAG 2: Vulling (Geel) - Zichtbaar bij vulling, ligt BOVENOP laag 1 */}
      <div
        className="absolute top-0 left-0 h-full overflow-hidden bg-yellow-500 transition-all duration-500 ease-out"
        style={{ width: `${percentage}%` }}
      >
        <div
          className="absolute top-0 left-0 flex h-full items-center justify-between px-6 text-white"
          style={{
            width: containerWidth > 0 ? `${containerWidth}px` : '100%',
          }}
        >
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <div className="flex-shrink-0 text-white opacity-90">
              {/* Gebruik activeIcon als die er is, anders fallback naar icon (voor Lucide icons) */}
              {activeIcon || icon}
            </div>
            <div className="min-w-0">
              <div className="truncate text-base font-semibold">{label}</div>
              <div className="text-base opacity-90">
                {count} {unitLabel}
              </div>
            </div>
          </div>
          <div className="ml-4 flex-shrink-0 text-right">
            <div className="text-xl font-bold">{formatPercentage(percentage)}%</div>
          </div>
        </div>
      </div>
    </div>
  );
}

// FunnelStepsList Component
interface FunnelStepsListProps {
  steps: FunnelStep[];
}

function FunnelStepsList({ steps }: FunnelStepsListProps) {
  const getStepIcon = (label: string) => {
    if (label.includes('Pagina')) {
      return <Eye className="h-5 w-5" />;
    }
    if (label.includes('Personen')) {
      return <Users className="h-5 w-5" />;
    }
    if (label.includes('Kamer')) {
      return <Home className="h-5 w-5" />;
    }
    if (label.includes('Gegevens')) {
      return <FileText className="h-5 w-5" />;
    }
    if (label.includes('Betaalmethode')) {
      return <CreditCard className="h-5 w-5" />;
    }
    if (label.includes('Aankoop')) {
      return <ShoppingCart className="h-5 w-5" />;
    }
    return <MousePointerClick className="h-5 w-5" />;
  };

  return (
    <div className="w-full max-w-full">
      <div className="w-full max-w-full space-y-0">
        {steps.map((step, index) => {
          const nextStep = steps[index + 1];

          // BEREKENING: Absolute verschil in procentpunten (bereken direct vanuit counts om afrondingsfouten te voorkomen)
          // Bijv: (8 - 3) / 8 * 100 = 62.5%
          let dropOffAbsolute = 0;
          if (nextStep && step.count > 0) {
            const dropOffValue = ((step.count - nextStep.count) / step.count) * 100;
            dropOffAbsolute = Math.max(0, parseFloat(dropOffValue.toFixed(2)));
          }
          const hasHighDropOff = dropOffAbsolute > 5;

          return (
            <div key={step.label} className="relative flex w-full flex-col items-stretch">
              {/* 1. De Balk (FunnelStepBar) */}
              <div className="z-20 w-full">
                <FunnelStepBar
                  label={step.label}
                  count={step.count}
                  percentage={step.percentage}
                  icon={getStepIcon(step.label)}
                />
              </div>

              {/* 2. De Pijl (Tussen Huidig en Volgend) */}
              {nextStep && (
                <div className="z-10 flex flex-col items-center justify-center py-4">
                  <ArrowDown
                    className={`h-4 w-4 ${hasHighDropOff ? 'text-red-500' : 'text-gray-400'}`}
                  />
                  <span
                    className={`mt-2 text-base font-bold ${
                      hasHighDropOff ? 'text-red-500' : 'text-gray-500'
                    } ${dropOffAbsolute > 0 ? 'visible' : 'invisible'}`}
                  >
                    {/* We renderen altijd tekst om de hoogte te reserveren, ook als hij invisible is */}
                    {dropOffAbsolute > 0 ? `-${formatPercentage(dropOffAbsolute)}%` : '-0%'}
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function BookingAnalyticsPage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [analyticsData, setAnalyticsData] = useState<AnalyticsData | null>(null);
  const [allBookings, setAllBookings] = useState<any[]>([]);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [selectedTripIds, setSelectedTripIds] = useState<string[]>([]);
  const [orgSettings, setOrgSettings] = useState<any>(null);
  const [roomStats, setRoomStats] = useState<any[]>([]);
  const [roomMapping, setRoomMapping] = useState<Record<string, string>>({});
  const [allKnownRooms, setAllKnownRooms] = useState<string[]>([]);
  const [timeStats, setTimeStats] = useState<{ avg: number; count: number } | null>(null);
  const [dateRange, setDateRange] = useState<DateRange>('year');
  const [customStartDate, setCustomStartDate] = useState<string>('');
  const [customEndDate, setCustomEndDate] = useState<string>('');

  useEffect(() => {
    const getUser = async () => {
      try {
        const {
          data: { user: authUser },
        } = await supabase.auth.getUser();
        if (!authUser) {
          router.push('/login');
          return;
        }

        const { data: userData } = await supabase
          .from('users')
          .select('*, organisaties(*)')
          .eq('auth_user_id', authUser.id)
          .single();

        if (!userData) {
          router.push('/login');
          return;
        }

        setUser(userData);
      } catch (error) {
        console.error('Error loading user:', error);
        router.push('/login');
      } finally {
        setLoading(false);
      }
    };

    getUser();
  }, [router]);

  const loadTrips = async () => {
    if (!user?.organisatie_id) {
      return;
    }

    try {
      const { data: tripsData, error: tripsError } = await supabase
        .from('trips')
        .select('id, reisnaam, startdatum')
        .eq('organisatie_id', user.organisatie_id)
        .order('startdatum', { ascending: false });

      if (tripsError) {
        console.error('Error loading trips:', tripsError);
        return;
      }

      if (tripsData) {
        // Additional client-side sort to ensure descending order (newest/future trips first)
        const sortedTrips = [...tripsData].sort((a, b) => {
          const dateA = a.startdatum ? new Date(a.startdatum).getTime() : 0;
          const dateB = b.startdatum ? new Date(b.startdatum).getTime() : 0;
          return dateB - dateA; // Descending: newest/future trips first
        });
        setTrips(sortedTrips);
      }
    } catch (error) {
      console.error('Error loading trips:', error);
    }
  };

  useEffect(() => {
    if (user?.organisatie_id) {
      loadTrips();
    }
  }, [user]);

  useEffect(() => {
    if (user?.organisatie_id) {
      loadAnalytics();
    }
  }, [user, dateRange, customStartDate, customEndDate]);

  const getDateRange = (): { start: string; end: string } => {
    const now = new Date();
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);

    switch (dateRange) {
      case 'today':
        const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
        return {
          start: todayStart.toISOString(),
          end: end.toISOString(),
        };
      case '7days':
        const weekStart = new Date(now);
        weekStart.setDate(weekStart.getDate() - 7);
        weekStart.setHours(0, 0, 0, 0);
        return {
          start: weekStart.toISOString(),
          end: end.toISOString(),
        };
      case '30days':
        const monthStart = new Date(now);
        monthStart.setDate(monthStart.getDate() - 30);
        monthStart.setHours(0, 0, 0, 0);
        return {
          start: monthStart.toISOString(),
          end: end.toISOString(),
        };
      case 'year':
        const yearStart = new Date(now.getFullYear(), 0, 1, 0, 0, 0);
        return {
          start: yearStart.toISOString(),
          end: end.toISOString(),
        };
      case 'custom':
        if (!customStartDate || !customEndDate) {
          const fallbackStart = new Date(now.getFullYear(), 0, 1, 0, 0, 0);
          return {
            start: fallbackStart.toISOString(),
            end: end.toISOString(),
          };
        }
        const customStart = new Date(customStartDate);
        customStart.setHours(0, 0, 0, 0);
        const customEnd = new Date(customEndDate);
        customEnd.setHours(23, 59, 59, 999);
        return {
          start: customStart.toISOString(),
          end: customEnd.toISOString(),
        };
      default:
        const defaultStart = new Date(now.getFullYear(), 0, 1, 0, 0, 0);
        return {
          start: defaultStart.toISOString(),
          end: end.toISOString(),
        };
    }
  };

  const loadAnalytics = async () => {
    if (!user?.organisatie_id) {
      return;
    }

    try {
      setLoading(true);
      setError(null);

      // First, get trip IDs for this organisation
      const { data: orgTrips } = await supabase
        .from('trips')
        .select('id')
        .eq('organisatie_id', user.organisatie_id);

      if (!orgTrips || orgTrips.length === 0) {
        setAllBookings([]);
        calculateAnalyticsFromRPC(null, null, []);
        return;
      }

      const tripIds = orgTrips.map((t) => t.id);
      const { start, end } = getDateRange();

      // Determine active trip IDs: empty array means all trips
      const activeTripIds = selectedTripIds.length === 0 ? tripIds : selectedTripIds;

      // Get funnel data via RPC (server-side aggregation)
      const { data: funnelData, error: funnelError } = await supabase.rpc('get_analytics_funnel', {
        p_trip_ids: activeTripIds,
        p_start_date: start,
        p_end_date: end,
      });

      if (funnelError) {
        console.error('Error loading funnel analytics:', funnelError);
        setError('Fout bij het laden van funnel analytics');
        return;
      }

      // Get device data via RPC (server-side aggregation)
      const { data: deviceData, error: deviceError } = await supabase.rpc('get_analytics_devices', {
        p_trip_ids: activeTripIds,
        p_start_date: start,
        p_end_date: end,
      });

      if (deviceError) {
        console.error('Error loading device analytics:', deviceError);
        setError('Fout bij het laden van device analytics');
        return;
      }

      // Get room interest stats via RPC
      const { data: roomInterestData, error: roomInterestError } = await supabase.rpc(
        'get_room_interest_stats',
        {
          p_trip_ids: activeTripIds,
          p_start_date: start,
          p_end_date: end,
        },
      );

      if (roomInterestError) {
        console.error('Error loading room interest stats:', roomInterestError);
        // Don't fail completely, just log the error
      }

      setRoomStats(roomInterestData || []);

      // Haal Time to Convert stats op
      const { data: timeData, error: timeError } = await supabase.rpc('get_time_to_convert', {
        p_trip_ids: activeTripIds,
        p_start_date: start,
        p_end_date: end,
      });

      if (timeError) {
        console.error('Error loading time to convert stats:', timeError);
        // Don't fail completely, just log the error
      }

      if (timeData && timeData.length > 0) {
        setTimeStats({
          avg: timeData[0].avg_seconds,
          count: timeData[0].total_conversions,
        });
      } else {
        setTimeStats(null);
      }

      // Get all bookings for this organisation (for heatmap - smaller dataset)
      const { data: bookings, error: bookingsError } = await supabase
        .from('bookings')
        .select(
          'id, created_at, trip_id, booking_status, extras_selection, payment_method, payment_provider, room_selection',
        )
        .eq('organisation_id', user.organisatie_id)
        .in('trip_id', activeTripIds)
        .in('booking_status', ['confirmed', 'cancelled']) // Exclude pending bookings
        .order('created_at', { ascending: false });

      if (bookingsError) {
        console.error('Error loading bookings:', bookingsError);
        // Don't fail completely, just log the error
      }

      setAllBookings(bookings || []);

      // Haal kamernamen op om ID's te vertalen naar leesbare labels
      const tripIdsToFetch = selectedTripIds.length > 0 ? selectedTripIds : tripIds;

      let roomData = null;
      if (tripIdsToFetch.length > 0) {
        const { data } = await supabase
          .from('room_type_counts')
          .select('id, room_type')
          .in('trip_id', tripIdsToFetch);
        roomData = data;
      }

      // Haal organisatie settings op voor de betaalmethoden configuratie
      const { data: settingsData } = await supabase
        .from('organization_booking_settings')
        .select('payment_providers_default, default_room_config')
        .eq('organisatie_id', user.organisatie_id)
        .single();

      // Combineer kamers uit Trip Data en Organisatie Settings
      const knownRoomsSet = new Set<string>();
      const mapping: Record<string, string> = {};

      // 1. Voeg kamers toe uit de Trip Data (room_type_counts)
      if (roomData) {
        roomData.forEach((r: any) => {
          if (r.id && r.room_type) {
            mapping[r.id] = r.room_type;
            knownRoomsSet.add(r.room_type);
          }
        });
      }
      setRoomMapping(mapping);

      // 2. Voeg kamers toe uit de Organisatie Settings (default_room_config)
      if (settingsData?.default_room_config) {
        try {
          let defaults = settingsData.default_room_config;
          // Parse JSON als het een string is
          if (typeof defaults === 'string') {
            defaults = JSON.parse(defaults);
          }

          // Als het een array is, loop er doorheen en voeg de namen toe
          if (Array.isArray(defaults)) {
            defaults.forEach((room: any) => {
              if (room.name) {
                knownRoomsSet.add(room.name);
              }
            });
          }
        } catch (e) {
          console.error('Fout bij parsen default_room_config', e);
        }
      }

      setOrgSettings(settingsData);

      // Update de state met de gecombineerde unieke lijst
      setAllKnownRooms(Array.from(knownRoomsSet));

      // Calculate analytics from RPC data
      calculateAnalyticsFromRPC(funnelData || [], deviceData || [], bookings || []);
    } catch (error: any) {
      console.error('Error loading analytics:', error);
      setError(error.message || 'Er is een fout opgetreden bij het laden van de analytics');
    } finally {
      setLoading(false);
    }
  };

  // New function to calculate analytics from RPC data (server-side aggregated)
  const calculateAnalyticsFromRPC = (
    funnelData: Array<{ event_type: string; unique_sessions: number }> | null,
    deviceData: Array<{ device_type: string; unique_sessions: number }> | null,
    bookings: any[] = [],
  ) => {
    const { start, end } = getDateRange();

    // Filter bookings by date range (trip filtering is already done server-side)
    const filteredBookings = bookings.filter((booking) => {
      const bookingDate = new Date(booking.created_at);
      const isWithinDateRange = bookingDate >= new Date(start) && bookingDate <= new Date(end);
      return isWithinDateRange;
    });

    // Map RPC funnel data to counts object for easy access
    const eventCounts: Record<string, number> = {};
    if (funnelData) {
      funnelData.forEach((row) => {
        eventCounts[row.event_type] = row.unique_sessions || 0;
      });
    }

    // Calculate main funnel metrics (backwards compatible)
    const views = eventCounts.view_page || 0;
    const funnel = {
      views: views,
      interactions: eventCounts.interaction_persons || 0,
      checkouts: eventCounts.step2_details || 0,
      sales: filteredBookings.length, // Use real bookings
    };

    // Calculate granular funnel steps
    const persons = eventCounts.interaction_persons || 0;
    const rooms = eventCounts.interaction_rooms || 0;
    const step1Completed = eventCounts.step_1_completed || 0;
    const detailsForm = eventCounts.interaction_details_form || 0;
    const paymentMethod = eventCounts.interaction_payment_method || 0;

    // NEW: Click on "Book" - measure intent (click_book or purchase_attempt)
    const clickBook = (eventCounts.click_book || 0) + (eventCounts.purchase_attempt || 0);

    // UPDATE: Use real bookings for completed bookings
    const completedBookings = filteredBookings.length;

    // Build funnel steps - ALL percentages relative to views (Stap 1)
    // This creates the funnel shape (wide at top, narrow at bottom)
    const funnelSteps: FunnelStep[] = [
      {
        label: 'Pagina bekeken',
        count: views,
        percentage: 100, // Always 100% as baseline
      },
      {
        label: 'Personen geselecteerd',
        count: persons,
        percentage: views > 0 ? parseFloat(((persons / views) * 100).toFixed(2)) : 0,
      },
      {
        label: 'Kamer geselecteerd',
        count: rooms,
        percentage: views > 0 ? parseFloat(((rooms / views) * 100).toFixed(2)) : 0,
      },
      {
        label: 'Verder gegaan naar gegevens',
        count: step1Completed,
        percentage: views > 0 ? parseFloat(((step1Completed / views) * 100).toFixed(2)) : 0,
      },
      {
        label: 'Gegevens ingevuld',
        count: detailsForm,
        percentage: views > 0 ? parseFloat(((detailsForm / views) * 100).toFixed(2)) : 0,
      },
      {
        label: 'Betaalmethode geselecteerd',
        count: paymentMethod,
        percentage: views > 0 ? parseFloat(((paymentMethod / views) * 100).toFixed(2)) : 0,
      },
      {
        label: 'Geklikt op "Boeken"',
        count: clickBook,
        percentage: views > 0 ? parseFloat(((clickBook / views) * 100).toFixed(2)) : 0,
      },
      {
        label: 'Boeking voltooid',
        count: completedBookings,
        percentage: views > 0 ? parseFloat(((completedBookings / views) * 100).toFixed(2)) : 0,
      },
    ];

    // Secondary stats (optional engagement)
    const secondaryStats = {
      extras: eventCounts.interaction_extras || 0,
      paymentSchedule: eventCounts.interaction_payment_schedule || 0,
      paymentMethod: eventCounts.interaction_payment_method || 0,
    };

    // Map RPC device data to device distribution
    const deviceCounts = { mobile: 0, desktop: 0, tablet: 0 };
    if (deviceData) {
      deviceData.forEach((row) => {
        if (row.device_type === 'mobile') {
          deviceCounts.mobile = row.unique_sessions || 0;
        } else if (row.device_type === 'desktop') {
          deviceCounts.desktop = row.unique_sessions || 0;
        } else if (row.device_type === 'tablet') {
          deviceCounts.tablet = row.unique_sessions || 0;
        }
      });
    }

    // Calculate conversion rate
    const conversionRate = views > 0 ? (completedBookings / views) * 100 : 0;

    setAnalyticsData({
      funnel,
      deviceDistribution: deviceCounts,
      conversionRate,
      funnelSteps,
      secondaryStats,
    });
  };

  useEffect(() => {
    // Reload analytics when filters change
    if (user?.organisatie_id) {
      loadAnalytics();
    }
  }, [user, dateRange, customStartDate, customEndDate, selectedTripIds]);

  const getFunnelChartData = () => {
    if (!analyticsData) {
      return [];
    }
    return [
      { name: 'Bekeken', value: analyticsData.funnel.views },
      { name: 'Interactie', value: analyticsData.funnel.interactions },
      { name: 'Gegevens', value: analyticsData.funnel.checkouts },
      { name: 'Betaald', value: analyticsData.funnel.sales },
    ];
  };

  const getDeviceChartData = () => {
    if (!analyticsData) {
      return [];
    }
    const total =
      analyticsData.deviceDistribution.mobile +
      analyticsData.deviceDistribution.desktop +
      analyticsData.deviceDistribution.tablet;

    if (total === 0) {
      return [];
    }

    return [
      { name: 'Desktop', value: analyticsData.deviceDistribution.desktop },
      { name: 'Mobiel', value: analyticsData.deviceDistribution.mobile },
      { name: 'Tablet', value: analyticsData.deviceDistribution.tablet },
    ];
  };

  const getTotalDevices = () => {
    if (!analyticsData) {
      return 0;
    }
    return (
      analyticsData.deviceDistribution.mobile +
      analyticsData.deviceDistribution.desktop +
      analyticsData.deviceDistribution.tablet
    );
  };

  // Heatmap data calculation - Use real bookings, not events
  const heatmapData = useMemo(() => {
    const { start, end } = getDateRange();

    // Filter bookings by date range and trip
    const filteredBookings = allBookings.filter((booking) => {
      const bookingDate = new Date(booking.created_at);
      const isWithinDateRange = bookingDate >= new Date(start) && bookingDate <= new Date(end);
      const matchesTrip = selectedTripIds.length === 0 || selectedTripIds.includes(booking.trip_id);
      return isWithinDateRange && matchesTrip;
    });

    // Initialize matrix: 7 days (rows) x 24 hours (columns)
    const matrix: number[][] = Array(7)
      .fill(null)
      .map(() => Array(24).fill(0));

    // Day names (Monday = 0, Sunday = 6)
    const dayNames = ['Ma', 'Di', 'Wo', 'Do', 'Vr', 'Za', 'Zo'];

    // Process each booking
    filteredBookings.forEach((booking) => {
      const date = new Date(booking.created_at);
      // getDay() returns 0=Sunday, 1=Monday, ..., 6=Saturday
      // Convert to: 0=Monday, 1=Tuesday, ..., 6=Sunday
      let dayIndex = date.getDay() - 1;
      if (dayIndex < 0) {
        dayIndex = 6;
      } // Sunday becomes 6

      const hour = date.getHours(); // 0-23

      matrix[dayIndex][hour]++;
    });

    // Find max count for color intensity
    const maxCount = Math.max(...matrix.flat(), 1);

    return {
      matrix,
      dayNames,
      maxCount,
    };
  }, [allBookings, dateRange, customStartDate, customEndDate, selectedTripIds]);

  // Helper to get color class based on count
  const getHeatmapColor = (count: number, maxCount: number): string => {
    if (count === 0) {
      return 'bg-gray-50';
    }

    const ratio = count / maxCount;

    // Base color: #F4B201 (RGB: 244, 178, 1)
    // We'll create a gradient from light to dark around this color
    if (ratio >= 0.8) {
      // Darkest: mix with black (80% base, 20% black)
      return 'bg-[#C28F01]'; // Darker variant
    }
    if (ratio >= 0.6) {
      // Dark: mix with black (60% base, 40% black)
      return 'bg-[#D99F01]'; // Medium-dark variant
    }
    if (ratio >= 0.4) {
      // Base color
      return 'bg-[#F4B201]';
    }
    if (ratio >= 0.2) {
      // Light: mix with white (60% base, 40% white)
      return 'bg-[#F7C84D]'; // Light variant
    }
    // Lightest: mix with white (40% base, 60% white)
    return 'bg-[#F9D87A]'; // Very light variant
  };

  const formatDeviceLabel = (value: any) => {
    const numValue = typeof value === 'number' ? value : Number(value) || 0;
    const total = getTotalDevices();
    if (total === 0) {
      return `${numValue}`;
    }
    const percentage = parseFloat(((numValue / total) * 100).toFixed(2));
    return `${numValue} (${formatPercentage(percentage)}%)`;
  };

  const formatDeviceTooltip = (value: number) => {
    const total = getTotalDevices();
    if (total === 0) {
      return [`${value}`, 'Aantal'];
    }
    const percentage = parseFloat(((value / total) * 100).toFixed(2));
    return [`${value} (${formatPercentage(percentage)}%)`, 'Aantal'];
  };

  // Helper functions for bottom grid charts
  const getExtrasChartData = () => {
    if (!analyticsData) {
      return [];
    }
    const roomsCount =
      analyticsData.funnelSteps.find((s) => s.label === 'Kamer Selectie')?.count || 0;
    const extrasCount = analyticsData.secondaryStats.extras;

    if (roomsCount === 0) {
      return [];
    }

    return [
      { name: 'Kamers Geselecteerd', value: roomsCount },
      { name: "Extra's Bekeken", value: extrasCount },
    ];
  };

  // Helper function to get extras statistics from bookings
  const getExtrasStats = (
    bookings: any[],
  ): Array<{ label: string; count: number; percentage: number }> => {
    const { start, end } = getDateRange();

    // Filter bookings by date range and trip
    const filteredBookings = bookings.filter((booking) => {
      const bookingDate = new Date(booking.created_at);
      const isWithinDateRange = bookingDate >= new Date(start) && bookingDate <= new Date(end);
      const matchesTrip = selectedTripIds.length === 0 || selectedTripIds.includes(booking.trip_id);
      return isWithinDateRange && matchesTrip;
    });

    if (filteredBookings.length === 0) {
      return [];
    }

    // Initialize counter object
    const extrasCount: Record<string, number> = {};

    // Loop through bookings and count extras
    filteredBookings.forEach((booking) => {
      if (!booking.extras_selection) {
        return;
      }

      let extras: any[] = [];
      try {
        // Parse JSON string if it's a string
        if (typeof booking.extras_selection === 'string') {
          extras = JSON.parse(booking.extras_selection);
        } else {
          extras = booking.extras_selection;
        }
      } catch (e) {
        console.error('Error parsing extras_selection:', e);
        return;
      }

      // Count each extra (count bookings, not quantity)
      if (Array.isArray(extras)) {
        extras.forEach((item: any) => {
          if (item && item.name) {
            extrasCount[item.name] = (extrasCount[item.name] || 0) + 1;
          }
        });
      }
    });
    // Convert to array and calculate percentages
    const totalBookings = filteredBookings.length;
    const stats = Object.entries(extrasCount).map(([name, count]) => ({
      label: name,
      count,
      percentage: totalBookings > 0 ? parseFloat(((count / totalBookings) * 100).toFixed(2)) : 0,
    }));

    // Sort by percentage (highest first)
    return stats.sort((a, b) => b.percentage - a.percentage);
  };

  // Helper function to get device statistics
  const getDeviceStats = (): Array<{
    label: string;
    count: number;
    percentage: number;
    icon: React.ReactNode;
  }> => {
    if (!analyticsData) {
      return [];
    }

    const { mobile, desktop, tablet } = analyticsData.deviceDistribution;
    const total = mobile + desktop + tablet;

    if (total === 0) {
      return [];
    }

    const stats = [
      {
        label: 'Desktop',
        count: desktop,
        percentage: parseFloat(((desktop / total) * 100).toFixed(2)),
        icon: <Monitor className="h-5 w-5" />,
      },
      {
        label: 'Mobiel',
        count: mobile,
        percentage: parseFloat(((mobile / total) * 100).toFixed(2)),
        icon: <Smartphone className="h-5 w-5" />,
      },
      {
        label: 'Tablet',
        count: tablet,
        percentage: parseFloat(((tablet / total) * 100).toFixed(2)),
        icon: <Tablet className="h-5 w-5" />,
      },
    ];

    // Sort by percentage (highest first)
    return stats.sort((a, b) => b.percentage - a.percentage);
  };

  // Helper function to get payment statistics
  const getPaymentStats = (): Array<{
    label: string;
    count: number;
    percentage: number;
    icon: React.ReactNode;
    unitLabel: string;
  }> => {
    if (!analyticsData) {
      return [];
    }

    const { start, end } = getDateRange();

    // Filter bookings by date range and trip
    const filteredBookings = allBookings.filter((booking) => {
      const bookingDate = new Date(booking.created_at);
      const isWithinDateRange = bookingDate >= new Date(start) && bookingDate <= new Date(end);
      const matchesTrip = selectedTripIds.length === 0 || selectedTripIds.includes(booking.trip_id);
      return isWithinDateRange && matchesTrip;
    });

    // Count payment methods
    let fullyPaid = 0;
    let depositPaid = 0;

    filteredBookings.forEach((booking) => {
      if (booking.payment_method === 'deposit') {
        depositPaid++;
      } else {
        fullyPaid++;
      }
    });

    // Get interaction data (sessions, not bookings)
    const interestInDeposit = analyticsData.secondaryStats.paymentSchedule || 0;
    const totalBookings = filteredBookings.length;
    const totalViews = analyticsData.funnel.views;

    // Calculate percentages
    const stats = [
      {
        label: 'Volledig betaald',
        count: fullyPaid,
        percentage:
          totalBookings > 0 ? parseFloat(((fullyPaid / totalBookings) * 100).toFixed(2)) : 0,
        icon: <CreditCard className="h-5 w-5" />,
        unitLabel: 'boekingen',
      },
      {
        label: 'Aanbetaald',
        count: depositPaid,
        percentage:
          totalBookings > 0 ? parseFloat(((depositPaid / totalBookings) * 100).toFixed(2)) : 0,
        icon: <Percent className="h-5 w-5" />,
        unitLabel: 'boekingen',
      },
      {
        label: 'Interesse in aanbetaling',
        count: interestInDeposit,
        percentage:
          totalViews > 0 ? parseFloat(((interestInDeposit / totalViews) * 100).toFixed(2)) : 0,
        icon: <MousePointerClick className="h-5 w-5" />,
        unitLabel: 'sessies',
      },
    ];

    // Sort by count (highest first)
    return stats.sort((a, b) => b.count - a.count);
  };

  // Helper function to get payment provider statistics based on CONFIGURATION
  const getPaymentProviderStats = (): Array<{
    label: string;
    count: number;
    percentage: number;
    icon: React.ReactNode;
    activeIcon?: React.ReactNode;
    unitLabel: string;
  }> => {
    // 1. Filter bookings op datum/trip (zoals altijd)
    const { start, end } = getDateRange();
    const filteredBookings = allBookings.filter((booking) => {
      const bookingDate = new Date(booking.created_at);
      const isWithinDateRange = bookingDate >= new Date(start) && bookingDate <= new Date(end);
      const matchesTrip = selectedTripIds.length === 0 || selectedTripIds.includes(booking.trip_id);
      return isWithinDateRange && matchesTrip;
    });

    // 2. Definieer mappings: Database Setting Key -> UI Label & Match Keys voor Bookings
    // Type definitie uitgebreid met activeIcon
    const providerConfig: Record<
      string,
      { label: string; icon: React.ReactNode; activeIcon?: React.ReactNode; matchKeys: string[] }
    > = {
      ideal: {
        label: 'iDEAL',
        // Gekleurd voor lichte achtergrond
        icon: (
          <img
            src="/logos/ideal_coloricon_analytics.png"
            alt="iDEAL"
            className="h-5 w-5 object-contain"
          />
        ),
        // Wit voor donkere achtergrond
        activeIcon: (
          <img
            src="/logos/ideal_icon_analytics.png"
            alt="iDEAL"
            className="h-5 w-5 object-contain"
          />
        ),
        matchKeys: ['ideal'],
      },
      bancontact: {
        label: 'Bancontact',
        icon: <CreditCard className="h-5 w-5" />,
        // Geen activeIcon nodig voor Lucide components (die kleuren automatisch mee via text-white)
        matchKeys: ['bancontact', 'mistercash'],
      },
      credit__debetkaarten__eer_: {
        label: 'Creditcard',
        icon: (
          <img
            src="/logos/cc_coloricon_analytics.png"
            alt="Creditcard"
            className="h-5 w-5 object-contain"
          />
        ),
        activeIcon: (
          <img
            src="/logos/cc_icon_analytics.png"
            alt="Creditcard"
            className="h-5 w-5 object-contain"
          />
        ),
        matchKeys: ['creditcard', 'credit', 'visa', 'mastercard'],
      },
      contante_betaling: {
        label: 'Contant',
        icon: (
          <img
            src="/logos/cash_coloricon_analytics.png"
            alt="Contant"
            className="h-5 w-5 object-contain"
          />
        ),
        activeIcon: (
          <img
            src="/logos/cash_icon_analytics.png"
            alt="Contant"
            className="h-5 w-5 object-contain"
          />
        ),
        matchKeys: ['cash', 'contant', 'deposit'],
      },
      sofort: { label: 'Sofort', icon: <Landmark className="h-5 w-5" />, matchKeys: ['sofort'] },
      giropay: { label: 'Giropay', icon: <Landmark className="h-5 w-5" />, matchKeys: ['giropay'] },
    };

    // 3. Bouw de statistieken op basis van de settings
    const activeStats: any[] = [];

    // Check of we settings hebben
    if (orgSettings?.payment_providers_default) {
      let defaults = orgSettings.payment_providers_default;

      // Parse JSON indien nodig
      if (typeof defaults === 'string') {
        try {
          defaults = JSON.parse(defaults);
        } catch (e) {
          defaults = {};
        }
      }

      // Loop door alle keys in de settings
      Object.keys(defaults).forEach((key) => {
        // Als de betaalmethode op TRUE staat in de settings
        if (defaults[key] === true) {
          // Haal config op of gebruik fallback
          const config = providerConfig[key] || {
            label: key,
            icon: <Wallet className="h-5 w-5" />,
            matchKeys: [key],
          };

          // Tel hoe vaak deze methode voorkomt in de gefilterde boekingen
          const count = filteredBookings.filter((b) => {
            const provider = (b.payment_provider || '').toLowerCase();
            return config.matchKeys.some((k) => provider.includes(k));
          }).length;

          const total = filteredBookings.length;

          activeStats.push({
            label: config.label,
            count: count,
            percentage: total > 0 ? parseFloat(((count / total) * 100).toFixed(2)) : 0,
            icon: config.icon,
            activeIcon: config.activeIcon,
            unitLabel: 'boekingen',
          });
        }
      });
    } else {
      // Fallback: Als settings nog niet geladen zijn, return lege array (of oude logica)
      return [];
    }

    // 4. Sorteer: Eerst op aantal (hoog-laag), daarna alfabetisch
    return activeStats.sort((a, b) => b.count - a.count);
  };

  // Helper function to get room performance statistics (popularity vs conversion)
  // Helper om Sales & Interest per kamer te combineren en normaliseren
  const getRoomPerformanceStats = () => {
    const salesMap: Record<string, number> = {};
    const interestMap: Record<string, number> = {};

    // 1. Verwerk Sales (Bookings)
    const { start, end } = getDateRange();
    const activeBookings = allBookings.filter((b) => {
      const d = new Date(b.created_at);
      return (
        d >= new Date(start) &&
        d <= new Date(end) &&
        (selectedTripIds.length === 0 || selectedTripIds.includes(b.trip_id))
      );
    });

    activeBookings.forEach((booking) => {
      try {
        // FIX: Veilige parsing. Supabase geeft JSON soms als string, soms als object terug.
        let selection: any[] = [];
        if (typeof booking.room_selection === 'string') {
          selection = JSON.parse(booking.room_selection || '[]');
        } else if (Array.isArray(booking.room_selection)) {
          selection = booking.room_selection;
        }

        selection.forEach((item: any) => {
          // Check of item geldig is
          if (!item) {
            return;
          }

          // FIX: Probeer eerst te matchen op ID voor consistentie met Interesse data
          let name = 'Onbekend';

          if (item.room_type_count_id && roomMapping[item.room_type_count_id]) {
            // Match op ID (Dit koppelt de sale aan dezelfde balk als de interesse)
            name = roomMapping[item.room_type_count_id];
          } else {
            // Fallback: Gebruik label als ID niet gevonden wordt
            const rawLabel = item.room_type_label || item.room_type || '';
            name = roomMapping[rawLabel] || rawLabel || 'Onbekend';
          }

          // FIX: Tel 1 boeking, ongeacht de hoeveelheid kamers in die boeking
          salesMap[name] = (salesMap[name] || 0) + 1;
        });
      } catch (e) {
        console.error('Fout bij verwerken kamer stats voor boeking:', booking.id, e);
      }
    });

    // 2. Verwerk Interest (RPC Data)
    if (roomStats) {
      roomStats.forEach((item: any) => {
        const rawLabel = item.room_type;
        // Check of het label een ID is die we kunnen vertalen via roomMapping
        const name = roomMapping[rawLabel] || rawLabel;
        interestMap[name] = (interestMap[name] || 0) + item.unique_sessions;
      });
    }

    // 3. Combineer tot unieke lijst
    const allNames = new Set([
      ...allKnownRooms,
      ...Object.keys(salesMap),
      ...Object.keys(interestMap),
    ]);
    const result: any[] = [];

    allNames.forEach((name) => {
      if (name === 'Onbekend') {
        return;
      }

      // Filter UUID's die niet vertaald konden worden (opschoning)
      const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(name);
      if (isUUID) {
        return;
      }

      const sales = salesMap[name] || 0;
      const interest = interestMap[name] || 0;

      // Bereken conversie
      let conversion = 0;
      if (interest > 0) {
        conversion = (sales / interest) * 100;
      } else if (sales > 0) {
        // Wel sales, geen interesse gemeten (bijv. directe link) -> 100% conversie
        conversion = 100;
      }

      result.push({
        label: name,
        sales,
        interest,
        conversion: parseFloat(conversion.toFixed(2)),
      });
    });

    // 4. Sorteer op kamernaam (nummers eerst)
    const getRoomNumber = (name: string): number => {
      const match = name.match(/(\d+)/);
      return match ? parseInt(match[1], 10) : 999;
    };

    return result.sort((a, b) => {
      const numA = getRoomNumber(a.label);
      const numB = getRoomNumber(b.label);
      if (numA !== numB) {
        return numA - numB;
      }
      return a.label.localeCompare(b.label);
    });
  };

  // Helper functie om seconden om te zetten naar tekst (bijv. "4m 12s")
  const formatDuration = (seconds: number) => {
    if (!seconds) {
      return '0m';
    }
    const m = Math.floor(seconds / 60);
    const s = Math.round(seconds % 60);
    return `${m}m ${s}s`;
  };

  const getTimeInsight = (seconds: number) => {
    const minutes = seconds / 60;
    if (minutes < 10) {
      return {
        label: 'Snelle beslissers',
        desc: 'Bezoekers beslissen in een impuls',
        color: 'text-green-600',
        bg: 'bg-green-50',
      };
    }
    if (minutes < 30) {
      return {
        label: 'Gemiddeld',
        desc: 'Normale lees- en boektijd',
        color: 'text-yellow-600',
        bg: 'bg-yellow-50',
      };
    }
    return {
      label: 'Uitgebreide oriëntatie',
      desc: 'Bezoekers twijfelen of lezen veel',
      color: 'text-blue-600',
      bg: 'bg-blue-50',
    };
  };

  if (loading && !analyticsData) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader currentPage="boekingen-analytics" />
        <PageContainer>
          <div className="text-center">Laden...</div>
        </PageContainer>
      </div>
    );
  }

  if (error && !analyticsData) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader currentPage="boekingen-analytics" />
        <PageContainer>
          <div className="text-center text-red-600">{error}</div>
        </PageContainer>
      </div>
    );
  }

  // Helper function to get icon for extra based on label
  const getExtraIcon = (label: string) => {
    const lowerLabel = label.toLowerCase();

    // Mapping logica
    if (lowerLabel.includes('diner') || lowerLabel.includes('eten')) {
      return <Utensils className="h-5 w-5" />;
    }
    if (
      lowerLabel.includes('bagage') ||
      lowerLabel.includes('koffer') ||
      lowerLabel.includes('baggage')
    ) {
      return <Luggage className="h-5 w-5" />;
    }
    if (lowerLabel.includes('paspoort') || lowerLabel.includes('visum')) {
      return <IdCard className="h-5 w-5" />;
    }
    if (
      lowerLabel.includes('babybed') ||
      lowerLabel.includes('kinderbed') ||
      lowerLabel.includes('bedje')
    ) {
      return <BedSingle className="h-5 w-5" />;
    }

    // Default fallback
    return <Plus className="h-5 w-5" />;
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganisatorHeader currentPage="boekingen-analytics" />

      <PageContainer>
        {/* Header */}
        <div className="mb-8 flex items-center justify-between">
          <PageTitle title="Boeking Analytics" />

          {/* Filters */}
          <div className="flex items-center gap-4">
            {/* Trip Selector */}
            <div className="w-[300px]">
              <MultiSelect
                options={trips.map((trip) => ({
                  value: trip.id,
                  label: trip.reisnaam,
                }))}
                selectedValues={selectedTripIds}
                onChange={setSelectedTripIds}
                placeholder="Alle reizen"
                singularLabel="reis"
                pluralLabel="reizen"
              />
            </div>

            {/* Date Range Selector */}
            <select
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value as DateRange)}
              className="rounded-lg border border-gray-300 px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
            >
              <option value="today">Vandaag</option>
              <option value="7days">7 dagen</option>
              <option value="30days">30 dagen</option>
              <option value="year">Dit jaar</option>
              <option value="custom">Aangepast</option>
            </select>

            {dateRange === 'custom' && (
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={customStartDate}
                  onChange={(e) => setCustomStartDate(e.target.value)}
                  className="rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                />
                <span className="text-gray-600">t/m</span>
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

        {error && (
          <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4">
            <p className="text-red-800">{error}</p>
          </div>
        )}

        {analyticsData && (
          <>
            {/* KPI Cards - Grid 4 kolommen */}
            <div className="mb-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
              {/* Totaal Bekeken */}
              <div className="rounded-xl bg-white p-6 text-center shadow-sm">
                <div className="mb-2 flex items-center justify-center">
                  <Eye className="mr-2 h-6 w-6 text-yellow-400" />
                  <div className="text-base text-gray-600">Totaal bekeken</div>
                </div>
                <div className="mb-1 text-4xl font-bold text-yellow-400">
                  {analyticsData.funnel.views}
                </div>
              </div>

              {/* Interactie Gestart */}
              <div className="rounded-xl bg-white p-6 text-center shadow-sm">
                <div className="mb-2 flex items-center justify-center">
                  <MousePointerClick className="mr-2 h-6 w-6 text-yellow-400" />
                  <div className="text-base text-gray-600">Interactie gestart</div>
                </div>
                <div className="mb-1 text-4xl font-bold text-yellow-400">
                  {analyticsData.funnel.interactions}
                </div>
              </div>

              {/* Boeking Afgerond */}
              <div className="rounded-xl bg-white p-6 text-center shadow-sm">
                <div className="mb-2 flex items-center justify-center">
                  <ShoppingCart className="mr-2 h-6 w-6 text-yellow-400" />
                  <div className="text-base text-gray-600">Boeking afgerond</div>
                </div>
                <div className="mb-1 text-4xl font-bold text-yellow-400">
                  {analyticsData.funnel.sales}
                </div>
              </div>

              {/* Conversie Percentage */}
              <div className="rounded-xl bg-white p-6 text-center shadow-sm">
                <div className="mb-2 flex items-center justify-center">
                  <Percent className="mr-2 h-6 w-6 text-yellow-400" />
                  <div className="text-base text-gray-600">Conversie</div>
                </div>
                <div className="mb-1 text-4xl font-bold text-yellow-400">
                  {formatPercentage(analyticsData.conversionRate)}%
                </div>
              </div>
            </div>

            {/* Funnel Steps List */}
            <div className="mb-8 rounded-xl bg-white p-6 shadow-sm">
              <SectionTitle title="Boekingsfunnel" className="mb-6" />
              <div className="w-full">
                <FunnelStepsList steps={analyticsData.funnelSteps} />
              </div>
            </div>

            {/* Heatmap Section */}
            <div className="mb-8">
              <div className="rounded-xl bg-white p-6 shadow-sm">
                <SectionTitle title="Boekingsmomenten (Heatmap)" className="mb-6" />
                <div className="overflow-x-auto">
                  <div className="inline-block min-w-full">
                    {/* Hour labels (top row) */}
                    <div className="mb-2 grid grid-cols-[80px_repeat(24,1fr)] gap-1">
                      <div className="text-sm font-medium text-gray-500"></div>
                      {Array.from({ length: 24 }, (_, i) => (
                        <div key={i} className="text-center text-sm font-medium text-gray-500">
                          {i.toString().padStart(2, '0')}
                        </div>
                      ))}
                    </div>

                    {/* Heatmap cells */}
                    {heatmapData.dayNames.map((dayName, dayIndex) => (
                      <div
                        key={dayIndex}
                        className="mb-1 grid grid-cols-[80px_repeat(24,1fr)] gap-1"
                      >
                        {/* Day label */}
                        <div className="flex items-center text-sm font-medium text-gray-700">
                          {dayName}
                        </div>

                        {/* Hour cells */}
                        {Array.from({ length: 24 }, (_, hour) => {
                          const count = heatmapData.matrix[dayIndex][hour];
                          const colorClass = getHeatmapColor(count, heatmapData.maxCount);
                          // Determine text color: white for dark cells (#C28F01, #D99F01), gray for light cells
                          const textColor =
                            colorClass.includes('#C28F01') || colorClass.includes('#D99F01')
                              ? 'text-white'
                              : 'text-gray-700';
                          const dayFullName = [
                            'Maandag',
                            'Dinsdag',
                            'Woensdag',
                            'Donderdag',
                            'Vrijdag',
                            'Zaterdag',
                            'Zondag',
                          ][dayIndex];
                          const tooltip = `${dayFullName} ${hour.toString().padStart(2, '0')}:00 - ${(hour + 1).toString().padStart(2, '0')}:00: ${count} ${count === 1 ? 'boeking' : 'boekingen'}`;

                          return (
                            <div
                              key={hour}
                              className={`${colorClass} flex min-h-[30px] min-w-[30px] items-center justify-center rounded-sm border border-gray-200 text-sm font-medium ${textColor} cursor-pointer transition-opacity hover:opacity-80`}
                              title={tooltip}
                            >
                              {count > 0 && count <= 9 ? count : count > 9 ? '9+' : ''}
                            </div>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Legend */}
                <div className="mt-6 flex items-center justify-center gap-4 text-xs text-gray-600">
                  <span>Minder</span>
                  <div className="flex gap-1">
                    <div className="h-4 w-4 rounded-sm border border-gray-200 bg-gray-50"></div>
                    <div className="h-4 w-4 rounded-sm border border-gray-200 bg-[#F9D87A]"></div>
                    <div className="h-4 w-4 rounded-sm border border-gray-200 bg-[#F7C84D]"></div>
                    <div className="h-4 w-4 rounded-sm border border-gray-200 bg-[#F4B201]"></div>
                    <div className="h-4 w-4 rounded-sm border border-gray-200 bg-[#D99F01]"></div>
                    <div className="h-4 w-4 rounded-sm border border-gray-200 bg-[#C28F01]"></div>
                  </div>
                  <span>Meer</span>
                </div>
              </div>
            </div>

            {/* Bottom Stats Grid */}
            <div className="mb-8 grid grid-cols-1 gap-6 lg:grid-cols-2">
              {/* Kaart 1: Apparaten */}
              <div className="flex h-[400px] flex-col rounded-xl bg-white p-6 shadow-sm">
                <SectionTitle title="Apparaten" className="mb-6" />
                <div className="flex-1 space-y-4 overflow-y-auto pr-2">
                  {(() => {
                    const stats = getDeviceStats();

                    if (stats.length === 0) {
                      return (
                        <div className="flex h-full items-center justify-center text-gray-400 italic">
                          Geen data beschikbaar.
                        </div>
                      );
                    }

                    return stats.map((device) => (
                      <StatBar
                        key={device.label}
                        label={device.label}
                        count={device.count}
                        percentage={device.percentage}
                        icon={device.icon}
                        unitLabel="sessies"
                      />
                    ));
                  })()}
                </div>
              </div>

              {/* Kaart 2: Extra's */}
              <div className="flex h-[400px] flex-col rounded-xl bg-white p-6 shadow-sm">
                <SectionTitle title="Geboekte extra's" className="mb-6" />
                <div className="flex-1 space-y-4 overflow-y-auto pr-2">
                  {(() => {
                    const stats = getExtrasStats(allBookings);

                    if (stats.length === 0) {
                      return (
                        <div className="flex h-full items-center justify-center text-gray-400 italic">
                          Geen extra's geboekt in deze periode.
                        </div>
                      );
                    }

                    return stats.map((extra) => (
                      <StatBar
                        key={extra.label}
                        label={extra.label}
                        count={extra.count}
                        percentage={extra.percentage}
                        icon={getExtraIcon(extra.label)}
                      />
                    ));
                  })()}
                </div>
              </div>

              {/* Kaart 3: Aanbetaling vs. volledige betaling */}
              <div className="flex h-[400px] flex-col rounded-xl bg-white p-6 shadow-sm">
                <SectionTitle title="Aanbetaling vs. volledige betaling" className="mb-6" />
                <div className="flex-1 space-y-4 overflow-y-auto pr-2">
                  {(() => {
                    const stats = getPaymentStats();

                    // Check of er data is (boekingen OF interacties)
                    const hasData = stats.some((s) => s.count > 0);

                    if (!hasData) {
                      return (
                        <div className="flex h-full items-center justify-center text-gray-400 italic">
                          Geen data beschikbaar.
                        </div>
                      );
                    }

                    return stats.map((item) => (
                      <StatBar
                        key={item.label}
                        label={item.label}
                        count={item.count}
                        percentage={item.percentage}
                        icon={item.icon}
                        unitLabel={item.unitLabel}
                      />
                    ));
                  })()}
                </div>
              </div>

              {/* Kaart 4: Betaalmethoden */}
              <div className="flex h-[400px] flex-col rounded-xl bg-white p-6 shadow-sm">
                <SectionTitle title="Betaalmethoden" className="mb-6" />
                <div className="flex-1 space-y-4 overflow-y-auto pr-2">
                  {(() => {
                    const stats = getPaymentProviderStats();

                    // Toon empty state alleen als er écht niets te tonen is (geen settings geladen)
                    if (stats.length === 0 && !loading) {
                      return (
                        <div className="flex h-full items-center justify-center text-gray-400 italic">
                          Geen betaalmethoden geconfigureerd.
                        </div>
                      );
                    }

                    return stats.map((item) => (
                      <StatBar
                        key={item.label}
                        label={item.label}
                        count={item.count}
                        percentage={item.percentage}
                        icon={item.icon}
                        activeIcon={item.activeIcon}
                        unitLabel="boekingen"
                      />
                    ));
                  })()}
                </div>
              </div>

              {/* Kaart 5: Kamer Populariteit vs. Conversie */}
              <div className="flex h-[400px] flex-col rounded-xl bg-white p-6 shadow-sm">
                <SectionTitle title="Kamer populariteit vs. conversie" className="mb-6" />
                <div className="flex-1 space-y-4 overflow-y-auto pr-2">
                  {(() => {
                    const stats = getRoomPerformanceStats();

                    if (stats.length === 0) {
                      return (
                        <div className="flex h-full items-center justify-center text-gray-400 italic">
                          Geen data beschikbaar.
                        </div>
                      );
                    }

                    return stats.map((item) => (
                      <StatBar
                        key={item.label}
                        label={item.label}
                        count={item.sales}
                        unitLabel={`boekingen (van ${item.interest} geïnteresseerden)`}
                        percentage={item.conversion}
                        icon={<BedSingle className="h-5 w-5" />}
                      />
                    ));
                  })()}
                </div>
              </div>

              {/* Kaart 6: Time to Convert */}
              <div className="flex flex-col justify-between rounded-xl bg-white p-6 shadow-sm">
                <SectionTitle title="Beslissingstijd" className="mb-4" />

                {timeStats && timeStats.count > 0 ? (
                  <div className="flex h-full flex-col justify-center">
                    <div className="mb-2 flex items-center gap-3">
                      <div className={`rounded-full p-3 ${getTimeInsight(timeStats.avg).bg}`}>
                        <Clock className={`h-6 w-6 ${getTimeInsight(timeStats.avg).color}`} />
                      </div>
                      <div>
                        <div className="text-3xl font-bold text-gray-900">
                          {formatDuration(timeStats.avg)}
                        </div>
                        <div className="text-sm text-gray-500">gemiddeld per boeking</div>
                      </div>
                    </div>

                    <div
                      className={`mt-4 rounded-lg px-4 py-3 ${getTimeInsight(timeStats.avg).bg} border border-transparent`}
                    >
                      <div className={`font-semibold ${getTimeInsight(timeStats.avg).color}`}>
                        {getTimeInsight(timeStats.avg).label}
                      </div>
                      <div
                        className={`text-base ${getTimeInsight(timeStats.avg).color} opacity-80`}
                      >
                        {getTimeInsight(timeStats.avg).desc}
                      </div>
                    </div>

                    <div className="mt-4 text-center text-base text-gray-400">
                      Gebaseerd op {timeStats.count} metingen
                    </div>
                  </div>
                ) : (
                  <div className="flex h-full flex-col items-center justify-center text-gray-400 italic">
                    <Timer className="mb-2 h-8 w-8 opacity-20" />
                    <div>Nog geen data beschikbaar</div>
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </PageContainer>
    </div>
  );
}
