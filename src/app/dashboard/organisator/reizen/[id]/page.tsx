'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { useParams, useRouter } from 'next/navigation';

import { Copy, Plane } from 'lucide-react';

import { airlines, airports, cities, getHotelsForCity } from '@/lib/constants/airports';
import {
  groupService,
  pilgrimService,
  roomAssignmentService,
  roomTypeCountsService,
  tripService,
  userService,
} from '@/lib/database';
import { getTripStatusColor, getTripStatusText } from '@/lib/helpers/trip-utils';
import { supabase } from '@/lib/supabase/client';
import TemplateVariableToolbar from '@/components/booking/TemplateVariableToolbar';
import PieChart from '@/components/PieChart';
import TripSchedule from '@/components/TripSchedule';
import ConfirmationModal from '@/components/ui/ConfirmationModal';
import DashboardTable, { type Column } from '@/components/ui/DashboardTable';
import DataField from '@/components/ui/DataField';
import EditButton from '@/components/ui/EditButton';
import InputField from '@/components/ui/InputField';
import OrganisatorHeader from '@/components/ui/OrganisatorHeader';
import PageContainer from '@/components/ui/PageContainer';
import PageTitle from '@/components/ui/PageTitle';
import PilgrimImportModal from '@/components/ui/PilgrimImportModal';
import RichTextEditor from '@/components/ui/RichTextEditor';
import SectionTitle from '@/components/ui/SectionTitle';
import StandardModal from '@/components/ui/StandardModal';
import { resolveTripTemplate } from '@/utils/template.utils';

import type { RichTextEditorRef } from '@/components/ui/RichTextEditor';
import type {
  Booking,
  Pilgrim,
  RoomAssignment,
  RoomTypeCount,
  TripFlight,
  TripWithDetails,
  User,
} from '@/lib/types';

interface RoomOccupancyRoom {
  id: string;
  room_number: string;
  room_type: string;
  max_occupancy: number;
  current_occupancy: number;
  is_fully_occupied: boolean;
}

interface RoomOccupancyRoomType {
  room_type: string;
  rooms: RoomOccupancyRoom[];
}

interface RoomOccupancyAccommodation {
  id: string;
  city: string;
  hotel_name: string;
  total_occupied: number;
  total_rooms: number;
  room_types: RoomOccupancyRoomType[];
}

interface RoomOccupancyData {
  accommodations: RoomOccupancyAccommodation[];
}

interface MedicalConditionCount {
  condition: string;
  count: number;
}

interface MobilityNeeds {
  rolstoel: number;
}

interface MedicalNeedsData {
  totalPilgrims: number;
  medicalConditions: MedicalConditionCount[];
  mobilityNeeds: MobilityNeeds;
}

interface ScheduleEntry {
  id?: string;
  day: number;
  title: string;
  description?: string;
}

interface ScheduleData {
  entries: ScheduleEntry[];
  trip_id?: string;
}

interface RoomTypeEntry extends RoomTypeCount {
  city?: string;
  all_ids?: string[];
  price_per_person?: number;
  image_url?: string | null;
  description_1?: string;
  description_2?: string;
  description_3?: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  is_bookable?: any;
}

interface BookingSettingsData {
  trip_settings: Record<string, unknown>;
  org_settings: Record<string, unknown>;
  flights?: TripFlight[];
  accommodations?: { id: string; city: string; hotel_name: string }[];
  room_types?: RoomTypeEntry[];
  all_room_types?: RoomTypeEntry[];
}

interface RoomConfigTemplate {
  name?: string;
  description_1?: string;
  description_2?: string;
  description_3?: string;
  image_url?: string | null;
  price_per_person?: number;
  order?: number;
  text_field_1?: string;
  text_field_2?: string;
  text_field_3?: string;
  room_type?: string;
  is_bookable?: boolean;
  all_ids?: string[];
  id?: string;
}

interface PersonConfigItem {
  id?: string;
  name?: string;
  description?: string;
  active?: boolean;
  sortOrder?: number;
  order?: number;
}

interface ExtraConfigItem {
  id?: string;
  name?: string;
  text_field_1?: string;
  text_field_2?: string;
  text_field_3?: string;
  price_per_person?: number;
  order?: number;
  image_url?: string | null;
}

interface FaqItem {
  id?: string;
  order?: number;
  question?: string;
  answer?: string;
}

interface MedicalConditionDisplay {
  condition: string;
  count: number;
}

interface AccommodationDisplay {
  id: string;
  city: string;
  hotel_name: string;
  check_in_date?: string;
  check_out_date?: string;
  check_in_time?: string;
  check_out_time?: string;
}

interface HotelOption {
  value: string;
  label: string;
}

interface SavePayload {
  room_types?: RoomConfigTemplate[];
  roomtypes_config_override?: RoomConfigTemplate[];
  persons_config_override?: PersonConfigItem[];
  extras_config_override?: ExtraConfigItem[];
  faq?: FaqItem[];
  [key: string]: unknown;
}

interface ApiErrorResponse {
  error?: {
    message?: string;
    details?: string;
  };
}

interface BookingEditRecord extends Record<string, unknown> {
  room_types?: RoomTypeEntry[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  extras_config_override?: any[];
  longinfo_override?: string;
  faq_override?: FaqItem[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  persons_config_override?: any[];
  deposit_enabled?: boolean;
  deposit_percentage?: number | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  payment_providers?: Record<string, any>;
  faq?: FaqItem[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  modal_config_override?: Record<string, any>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  roomtypes_config_override?: any;
  trip_is_bookable?: boolean;
  enable_booking_url?: boolean;
  is_sold_out?: boolean;
}

interface BookingWithPilgrims extends Booking {
  booking_pilgrims?: { id: string }[];
}

// eslint-disable-next-line complexity -- monolithic page component, will be split during architecture refactor
export default function TripDetailPage() {
  const params = useParams();
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [trip, setTrip] = useState<TripWithDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'reisinformatie' | 'statistieken' | 'boekingen'>(
    'reisinformatie',
  );
  const [accommodationData, setAccommodationData] = useState<
    Record<string, { roomTypeCounts: RoomTypeCount[]; roomAssignments: RoomAssignment[] }>
  >({});
  const [editingSection, setEditingSection] = useState<string | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [editData, setEditData] = useState<Record<string, any>>({});
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [showAddPilgrimChoiceModal, setShowAddPilgrimChoiceModal] = useState(false);
  const [showManualAddModal, setShowManualAddModal] = useState(false);
  const [availablePilgrims, setAvailablePilgrims] = useState<Pilgrim[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [addingPilgrim, setAddingPilgrim] = useState<string | null>(null);
  const [showRefreshGroupsModal, setShowRefreshGroupsModal] = useState(false);
  const [removingPilgrim, setRemovingPilgrim] = useState<string | null>(null);
  const [pilgrimToRemove, setPilgrimToRemove] = useState<{ id: string; name: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [refreshingGroups, setRefreshingGroups] = useState(false);
  const [creatingGroup, setCreatingGroup] = useState(false);

  // Accommodation deletion modal state
  const [showDeleteAccommodationModal, setShowDeleteAccommodationModal] = useState(false);
  const [accommodationsToDelete, setAccommodationsToDelete] = useState<string[]>([]);
  const [deletedAccommodationIds, setDeletedAccommodationIds] = useState<string[]>([]);

  // Room occupancy state
  const [roomOccupancyData, setRoomOccupancyData] = useState<RoomOccupancyData | null>(null);
  const [selectedAccommodationId, setSelectedAccommodationId] = useState<string | null>(null);
  const [loadingRoomOccupancy, setLoadingRoomOccupancy] = useState(false);
  const [medicalNeedsData, setMedicalNeedsData] = useState<MedicalNeedsData | null>(null);
  const [loadingMedicalNeeds, setLoadingMedicalNeeds] = useState(false);

  // Flight editing state
  const [editingFlight, setEditingFlight] = useState<TripFlight | null>(null);
  const [isSavingFlight, setIsSavingFlight] = useState(false);

  // Schedule state
  const [scheduleData, setScheduleData] = useState<ScheduleData | null>(null);
  const [loadingSchedule, setLoadingSchedule] = useState(false);
  const [showScheduleOverwriteModal, setShowScheduleOverwriteModal] = useState(false);
  const [scheduleRefreshKey, setScheduleRefreshKey] = useState(0);

  // Sorting state for pilgrims table
  const [sortField, setSortField] = useState<'voornaam' | 'achternaam' | 'group_name'>(
    'achternaam',
  );
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');

  // Pagination state for pilgrims table
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage] = useState(10);

  // Debounce state for trip settings
  const [updateTimeout, setUpdateTimeout] = useState<NodeJS.Timeout | null>(null);

  // Booking settings state
  const [bookingSettings, setBookingSettings] = useState<BookingSettingsData | null>(null);
  const [bookingSettingsLoading, setBookingSettingsLoading] = useState(false);
  const [bookingSettingsSaving, setBookingSettingsSaving] = useState(false);
  const [bookingSettingsError, setBookingSettingsError] = useState<string | null>(null);
  const [bookingSettingsSuccess, setBookingSettingsSuccess] = useState<string | null>(null);
  const [editingBookingSection, setEditingBookingSection] = useState<string | null>(null);
  const [bookingEditData, setBookingEditData] = useState<BookingEditRecord>({});
  const [uploadingTripHeaderImage, setUploadingTripHeaderImage] = useState(false);
  const [uploadingRoomTypeImages, setUploadingRoomTypeImages] = useState<Record<string, boolean>>(
    {},
  );
  const [uploadingExtraImages, setUploadingExtraImages] = useState<Record<string, boolean>>({});
  const [organisationSlug, setOrganisationSlug] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const reisinformatieEditorRef = useRef<RichTextEditorRef>(null);

  // Zero price confirmation modal state
  const [showZeroPriceModal, setShowZeroPriceModal] = useState(false);

  // Bookings & Revenue state
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loadingBookings, setLoadingBookings] = useState(false);
  const [bookingStats, setBookingStats] = useState<{
    totalBookings: number;
    totalPilgrims: number;
    totalRevenue: number;
  }>({
    totalBookings: 0,
    totalPilgrims: 0,
    totalRevenue: 0,
  });

  // Get tripId from params (renamed from id to tripId for consistency)
  const tripId = params.id as string;

  // Helper function to get filtered pilgrims
  const getFilteredPilgrims = () => {
    if (!trip?.pilgrims) {
      return [];
    }

    return trip.pilgrims.filter((pilgrim) => {
      if (!searchQuery.trim()) {
        return true;
      }

      const search = searchQuery.toLowerCase().trim();
      const voornaam = (pilgrim.voornaam || '').toLowerCase().trim();
      const achternaam = (pilgrim.achternaam || '').toLowerCase().trim();

      // Search only in voornaam and achternaam - must start with search term
      return voornaam.startsWith(search) || achternaam.startsWith(search);
    });
  };

  // Pagination functions
  const getTotalPages = () => {
    const filteredPilgrims = getFilteredPilgrims();
    return Math.ceil(filteredPilgrims.length / itemsPerPage);
  };

  const getCurrentPagePilgrims = () => {
    // Get filtered pilgrims
    const filteredPilgrims = getFilteredPilgrims();

    // Then sort the filtered pilgrims
    const getSortFieldValue = (pilgrim: Pilgrim): string => {
      const fieldMap: Record<string, string> = {
        voornaam: pilgrim.voornaam || '',
        achternaam: pilgrim.achternaam || '',
        group_name: (pilgrim as Pilgrim & { group_name?: string }).group_name || '',
      };
      return fieldMap[sortField] ?? (pilgrim.achternaam || '');
    };

    const sortedPilgrims = [...filteredPilgrims].sort((pilgrimA, pilgrimB) => {
      const comparison = getSortFieldValue(pilgrimA).localeCompare(
        getSortFieldValue(pilgrimB),
        'nl',
        { numeric: true },
      );
      return sortDirection === 'asc' ? comparison : -comparison;
    });

    // Then paginate
    const startIndex = (currentPage - 1) * itemsPerPage;
    const endIndex = startIndex + itemsPerPage;
    return sortedPilgrims.slice(startIndex, endIndex);
  };

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
  };

  const handlePreviousPage = () => {
    if (currentPage > 1) {
      setCurrentPage(currentPage - 1);
    }
  };

  const handleNextPage = () => {
    if (currentPage < getTotalPages()) {
      setCurrentPage(currentPage + 1);
    }
  };

  // Reset to first page when sorting changes
  const handleSort = (field: 'voornaam' | 'achternaam' | 'group_name') => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
    setCurrentPage(1); // Reset to first page when sorting changes
  };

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

        const userData = await userService.getById(authUser.id);
        if (!userData) {
          router.push('/login');
          return;
        }

        setUser(userData);

        // Load organisation slug
        if (userData.organisatie_id) {
          const { data: orgData } = await supabase
            .from('organisaties')
            .select('slug')
            .eq('id', userData.organisatie_id)
            .single();

          if (orgData?.slug) {
            setOrganisationSlug(orgData.slug);
          }
        }
      } catch (error) {
        console.error('Error getting user:', error);
        router.push('/login');
      }
    };

    getUser();
  }, [router]);

  // Reset to first page when trip data changes
  useEffect(() => {
    setCurrentPage(1);
  }, [trip?.pilgrims]);

  // Reset to first page when search query changes
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery]);

  // Load room data for accommodations
  useEffect(() => {
    const loadAccommodationData = async () => {
      if (trip?.accommodations) {
        const accommodationDataMap: Record<
          string,
          { roomTypeCounts: RoomTypeCount[]; roomAssignments: RoomAssignment[] }
        > = {};

        for (const accommodation of trip.accommodations) {
          try {
            const [roomTypeCounts, roomAssignments] = await Promise.all([
              roomTypeCountsService.getByAccommodationId(accommodation.id),
              roomAssignmentService.getByAccommodationId(accommodation.id),
            ]);

            accommodationDataMap[accommodation.id] = {
              roomTypeCounts: roomTypeCounts || [],
              roomAssignments: roomAssignments || [],
            };
          } catch (error) {
            console.error(`Error loading room data for accommodation ${accommodation.id}:`, error);
            accommodationDataMap[accommodation.id] = {
              roomTypeCounts: [],
              roomAssignments: [],
            };
          }
        }

        setAccommodationData(accommodationDataMap);
      }
    };

    loadAccommodationData();
  }, [trip]);

  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (updateTimeout) {
        clearTimeout(updateTimeout);
      }
    };
  }, [updateTimeout]);

  const loadTrip = useCallback(
    async (suppressError: boolean = false) => {
      if (!params.id) {
        return;
      }

      try {
        setLoading(true);
        if (!suppressError) {
          setError(null);
        }

        const tripData = await tripService.getWithDetails(tripId);
        setTrip(tripData);
      } catch (error) {
        console.error('Error loading trip:', error);
        if (!suppressError) {
          setError('Er is een fout opgetreden bij het laden van de reis');
        }
        throw error; // Re-throw so calling code can handle it
      } finally {
        setLoading(false);
      }
    },
    [params.id, tripId],
  );

  // Fetch room occupancy data
  const fetchRoomOccupancyData = useCallback(async () => {
    if (!tripId) {
      return;
    }

    setLoadingRoomOccupancy(true);
    try {
      const response = await fetch(`/api/trips/${tripId}/room-occupancy`);
      const data = await response.json();

      if (data.success) {
        setRoomOccupancyData(data);
        // Set first accommodation as default if none selected
        if (!selectedAccommodationId && data.accommodations.length > 0) {
          setSelectedAccommodationId(data.accommodations[0].id);
        }
      } else {
        console.error('Failed to fetch room occupancy data:', data.error || 'Unknown error');
        // Set empty data to show "no data available" message
        setRoomOccupancyData({ accommodations: [] });
      }
    } catch (error) {
      console.error('Error fetching room occupancy data:', error);
      // Set empty data to show "no data available" message
      setRoomOccupancyData({ accommodations: [] });
    } finally {
      setLoadingRoomOccupancy(false);
    }
  }, [tripId, selectedAccommodationId]);

  // Fetch medical needs data
  const fetchMedicalNeedsData = useCallback(async () => {
    if (!tripId) {
      return;
    }

    setLoadingMedicalNeeds(true);
    try {
      const response = await fetch(`/api/trips/${tripId}/medical-needs`);
      const data = await response.json();

      if (data.success) {
        setMedicalNeedsData(data);
      } else {
        console.error('Failed to fetch medical needs data:', data.error || 'Unknown error');
        setMedicalNeedsData(null);
      }
    } catch (error) {
      console.error('Error fetching medical needs data:', error);
      setMedicalNeedsData(null);
    } finally {
      setLoadingMedicalNeeds(false);
    }
  }, [tripId]);

  const fetchScheduleData = useCallback(async () => {
    if (!tripId) {
      return;
    }

    setLoadingSchedule(true);
    try {
      const response = await fetch(`/api/trips/${tripId}/schedule`);
      const data = await response.json();

      if (data.activities) {
        setScheduleData(data.activities);
      } else {
        setScheduleData(null);
      }
    } catch (error) {
      console.error('Error fetching schedule data:', error);
      setScheduleData(null);
    } finally {
      setLoadingSchedule(false);
    }
  }, [tripId]);

  // Load bookings and calculate statistics
  // eslint-disable-next-line complexity -- booking stats calculation with multiple data transforms
  const loadBookingStats = useCallback(async () => {
    if (!tripId || !user?.organisatie_id) {
      return;
    }

    setLoadingBookings(true);
    try {
      // Query bookings directly from database with booking_pilgrims
      const { data: rawBookings, error: bookingsError } = await supabase
        .from('bookings')
        .select(
          `
          *,
          booking_pilgrims(*)
        `,
        )
        .eq('trip_id', tripId)
        .eq('organisation_id', user.organisatie_id)
        .order('created_at', { ascending: false });
      const allBookings = rawBookings as BookingWithPilgrims[] | null;

      if (bookingsError) {
        throw new Error(`Failed to load bookings: ${bookingsError.message}`);
      }

      if (!allBookings || allBookings.length === 0) {
        setBookings([]);
        setBookingStats({
          totalBookings: 0,
          totalPilgrims: 0,
          totalRevenue: 0,
        });
        return;
      }

      // Filter out cancelled bookings for counting
      const nonCancelledBookings = allBookings.filter(
        (booking) =>
          (booking.booking_status as string) !== 'cancelled' &&
          (booking.booking_status as string) !== 'geannuleerd',
      );

      // Calculate statistics
      const totalBookings = nonCancelledBookings.length;

      // Count actual pilgrims from booking_pilgrims relationship
      let totalPilgrims = 0;
      nonCancelledBookings.forEach((booking) => {
        if (booking.booking_pilgrims && Array.isArray(booking.booking_pilgrims)) {
          totalPilgrims += booking.booking_pilgrims.length;
        } else {
          // Fallback to pilgrims_count if booking_pilgrims is not loaded
          totalPilgrims += booking.pilgrims_count || 0;
        }
      });

      // Calculate total revenue
      let totalRevenue = 0;

      // Add revenue from non-cancelled bookings
      nonCancelledBookings.forEach((booking) => {
        totalRevenue += Number(booking.total_amount) || 0;
      });

      // Get cancellation fees from credit notes for cancelled bookings (optional)
      const cancelledBookingIds = allBookings
        .filter(
          (booking) =>
            (booking.booking_status as string) === 'cancelled' ||
            (booking.booking_status as string) === 'geannuleerd',
        )
        .map((booking) => booking.id);

      if (cancelledBookingIds.length > 0) {
        const { data: creditNotes, error: creditNotesError } = await supabase
          .from('invoices')
          .select('booking_id, correction_amount')
          .eq('type', 'credit_note')
          .in('booking_id', cancelledBookingIds)
          .gt('correction_amount', 0);

        if (!creditNotesError && creditNotes) {
          creditNotes.forEach((cn) => {
            totalRevenue += Number(cn.correction_amount) || 0;
          });
        }
      }

      // Sort bookings by created_at descending and take top 2
      const recentBookings = [...allBookings]
        .sort((bookingA, bookingB) => {
          const dateA = new Date(bookingA.created_at).getTime();
          const dateB = new Date(bookingB.created_at).getTime();
          return dateB - dateA;
        })
        .slice(0, 2);

      setBookings(recentBookings as Booking[]);
      setBookingStats({
        totalBookings,
        totalPilgrims,
        totalRevenue,
      });
    } catch (error) {
      console.error('Error loading booking stats:', error);
      setBookings([]);
      setBookingStats({
        totalBookings: 0,
        totalPilgrims: 0,
        totalRevenue: 0,
      });
    } finally {
      setLoadingBookings(false);
    }
  }, [tripId, user?.organisatie_id]);

  const handleCreateSchedule = async () => {
    if (!tripId) {
      return;
    }

    if (trip?.status === 'gearchiveerd') {
      setError('Reisschema van gearchiveerde reizen kan niet worden aangemaakt of bewerkt');
      return;
    }

    setLoadingSchedule(true);
    try {
      const response = await fetch(`/api/trips/${tripId}/schedule`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ overwrite: false }),
      });

      const data = await response.json();

      if (response.status === 409 && data.hasExistingActivities) {
        // Show overwrite confirmation modal
        setShowScheduleOverwriteModal(true);
        return;
      }

      if (data.success) {
        setScheduleData(data.activities);
      } else {
        console.error('Failed to create schedule:', data.error);
      }
    } catch (error) {
      console.error('Error creating schedule:', error);
    } finally {
      setLoadingSchedule(false);
    }
  };

  const handleOverwriteSchedule = async () => {
    if (!tripId) {
      return;
    }

    if (trip?.status === 'gearchiveerd') {
      setError('Reisschema van gearchiveerde reizen kan niet worden aangemaakt of bewerkt');
      setShowScheduleOverwriteModal(false);
      return;
    }

    setLoadingSchedule(true);
    setShowScheduleOverwriteModal(false);

    try {
      const response = await fetch(`/api/trips/${tripId}/schedule`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ overwrite: true }),
      });

      const data = await response.json();

      if (data.success) {
        setScheduleData(data.activities);
      } else {
        console.error('Failed to overwrite schedule:', data.error);
      }
    } catch (error) {
      console.error('Error overwriting schedule:', error);
    } finally {
      setLoadingSchedule(false);
    }
  };

  // Load booking settings
  // eslint-disable-next-line complexity -- fetches and merges settings from multiple sources
  const loadBookingSettings = useCallback(async () => {
    if (!tripId || !user) {
      return;
    }

    const fetchAllRoomTypesForTrip = async (): Promise<RoomTypeEntry[]> => {
      const allRoomTypes: RoomTypeEntry[] = [];
      if (!trip?.accommodations) {
        return allRoomTypes;
      }

      for (const accommodation of trip.accommodations) {
        const roomTypes = await roomTypeCountsService.getByAccommodationId(accommodation.id);
        if (roomTypes) {
          allRoomTypes.push(
            ...roomTypes.map((rt) => ({
              ...rt,
              accommodation_id: accommodation.id,
              city: accommodation.city,
            })),
          );
        }
      }
      return allRoomTypes;
    };

    const groupRoomTypesByName = (roomTypes: RoomTypeEntry[]): Map<string, RoomTypeEntry[]> => {
      const roomTypeMap = new Map<string, RoomTypeEntry[]>();
      roomTypes.forEach((rt) => {
        const key = rt.room_type || '';
        if (!roomTypeMap.has(key)) {
          roomTypeMap.set(key, []);
        }
        roomTypeMap.get(key)!.push(rt);
      });
      return roomTypeMap;
    };

    try {
      setBookingSettingsLoading(true);
      setBookingSettingsError(null);

      // Get access token
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        throw new Error('No session found');
      }

      // Fetch trip booking settings
      const { data: tripSettings } = await supabase
        .from('trip_booking_settings')
        .select('*')
        .eq('trip_id', tripId)
        .maybeSingle();

      // Fetch organization booking settings for defaults
      const { data: orgSettings } = await supabase
        .from('organization_booking_settings')
        .select('*')
        .eq('organisatie_id', user.organisatie_id)
        .maybeSingle();

      // Fetch and group room types for this trip
      const allRoomTypes = await fetchAllRoomTypesForTrip();
      const roomTypeMap = groupRoomTypesByName(allRoomTypes);

      // Get default_room_config from organization settings for pre-fill
      const defaultRoomConfig = orgSettings?.default_room_config || [];

      // Helper function to find matching template by name (case-insensitive)
      const findDefaultRoomTemplate = (roomTypeName: string) => {
        if (!Array.isArray(defaultRoomConfig) || defaultRoomConfig.length === 0) {
          return null;
        }
        return (
          defaultRoomConfig.find(
            (template: RoomConfigTemplate) =>
              template.name &&
              roomTypeName &&
              template.name.toLowerCase().trim() === roomTypeName.toLowerCase().trim(),
          ) || null
        );
      };

      // Create grouped room types (one per unique room_type name)
      // Store all IDs for each room_type so we can update them all when saving
      const findFirstNonEmptyField = (
        roomTypes: RoomTypeEntry[],
        fieldName: string,
        fallback: string | null,
      ): string | null => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const found = roomTypes.find(
          (rt) => (rt as any)[fieldName] != null && (rt as any)[fieldName] !== '',
        );
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return ((found as any)?.[fieldName] as string) || (fallback as string) || null;
      };

      const isNonEmpty = (value: string | null | undefined): boolean => Boolean(value?.trim());

      const applyTemplateFallbacks = (
        fields: {
          description_1: string;
          description_2: string;
          description_3: string;
          image_url: string | null;
        },
        roomTypeName: string,
        // eslint-disable-next-line complexity -- fills empty description/image fields from template
      ) => {
        const allFieldsFilled =
          isNonEmpty(fields.description_1) &&
          isNonEmpty(fields.description_2) &&
          isNonEmpty(fields.description_3) &&
          isNonEmpty(fields.image_url);

        if (allFieldsFilled) {
          return fields;
        }

        const template = findDefaultRoomTemplate(roomTypeName);
        if (!template) {
          return fields;
        }

        return {
          description_1: isNonEmpty(fields.description_1)
            ? fields.description_1
            : template.description_1 || '',
          description_2: isNonEmpty(fields.description_2)
            ? fields.description_2
            : template.description_2 || '',
          description_3: isNonEmpty(fields.description_3)
            ? fields.description_3
            : template.description_3 || '',
          image_url: isNonEmpty(fields.image_url) ? fields.image_url : template.image_url || null,
        };
      };

      const buildGroupedRoomType = (
        roomTypes: RoomTypeEntry[],
        roomTypeName: string,
        // eslint-disable-next-line complexity -- merges room type data from multiple sources
      ): RoomTypeEntry => {
        const masterRoomType = roomTypes[0];

        const rawFields = {
          description_1: (findFirstNonEmptyField(
            roomTypes,
            'description_1',
            masterRoomType.description_1 || '',
          ) || '') as string,
          description_2: (findFirstNonEmptyField(
            roomTypes,
            'description_2',
            masterRoomType.description_2 || '',
          ) || '') as string,
          description_3: (findFirstNonEmptyField(
            roomTypes,
            'description_3',
            masterRoomType.description_3 || '',
          ) || '') as string,
          image_url: findFirstNonEmptyField(
            roomTypes,
            'image_url',
            masterRoomType.image_url || null,
          ),
        };

        const filledFields = applyTemplateFallbacks(rawFields, roomTypeName);

        return {
          ...masterRoomType,
          all_ids: roomTypes.map((rt) => rt.id),
          price_per_person:
            roomTypes.find((rt) => rt.price_per_person != null)?.price_per_person ||
            masterRoomType.price_per_person ||
            0,
          ...filledFields,
        };
      };

      const groupedRoomTypes: RoomTypeEntry[] = [];
      roomTypeMap.forEach((roomTypes, roomTypeName) => {
        groupedRoomTypes.push(buildGroupedRoomType(roomTypes, roomTypeName));
      });

      // Sort grouped room types by room_type name for consistent display
      groupedRoomTypes.sort((roomTypeA, roomTypeB) => {
        const typeA = (roomTypeA.room_type || '').toLowerCase();
        const typeB = (roomTypeB.room_type || '').toLowerCase();
        return typeA.localeCompare(typeB);
      });

      // Store the full list for reference (needed for saving)
      const allRoomTypesList = allRoomTypes;

      // Fetch flights and accommodations for template resolution
      const flights = trip?.flights || [];
      const accommodations = trip?.accommodations || [];

      setBookingSettings({
        trip_settings: tripSettings || {},
        org_settings: orgSettings || {},
        room_types: groupedRoomTypes,
        all_room_types: allRoomTypesList, // Store full list for saving
        flights: flights, // For template resolution
        accommodations: accommodations, // For template resolution
      });
    } catch (err: unknown) {
      console.error('Error loading booking settings:', err);
      setBookingSettingsError(
        err instanceof Error
          ? err.message
          : 'Er is een fout opgetreden bij het laden van de instellingen',
      );
    } finally {
      setBookingSettingsLoading(false);
    }
  }, [tripId, user, trip]);

  useEffect(() => {
    if (user && tripId) {
      loadTrip();
      fetchRoomOccupancyData();
      fetchMedicalNeedsData();
      fetchScheduleData();
    }
  }, [user, tripId, loadTrip, fetchRoomOccupancyData, fetchMedicalNeedsData, fetchScheduleData]);

  // Load booking settings when booking tab is active
  useEffect(() => {
    if (activeTab === 'boekingen' && tripId && user) {
      loadBookingSettings();
    }
  }, [activeTab, tripId, user, loadBookingSettings]);

  // Load bookings data when statistics tab is active
  useEffect(() => {
    if (activeTab === 'statistieken' && tripId && user) {
      loadBookingStats();
    }
  }, [activeTab, tripId, user, loadBookingStats]);

  // Helper function to get merged settings (trip override or org default)

  const getMergedSetting = useCallback(
    (tripKey: string, orgKey: string, defaultValue: any = null): any => {
      const tripSettings = bookingSettings?.trip_settings || {};
      const orgSettings = bookingSettings?.org_settings || {};
      const hasTripValue = tripSettings[tripKey] !== undefined && tripSettings[tripKey] !== null;
      if (hasTripValue) {
        return tripSettings[tripKey];
      }
      const hasOrgValue = orgSettings[orgKey] !== undefined && orgSettings[orgKey] !== null;
      return hasOrgValue ? orgSettings[orgKey] : defaultValue;
    },
    [bookingSettings],
  );

  // Smart prefill function for reisinformatie
  const performSmartPrefill = useCallback(
    // eslint-disable-next-line complexity -- template resolution with multiple fallback sources
    (force: boolean = false) => {
      if (!trip || !bookingSettings) {
        return;
      }

      const tripSettings = bookingSettings.trip_settings || {};
      const orgSettings = bookingSettings.org_settings || {};
      const currentLonginfo = tripSettings.longinfo_override as string | undefined;

      // Only prefill if current value is empty/null, or if forced
      if (!force && currentLonginfo && currentLonginfo.trim() !== '') {
        return;
      }

      // Get template from organization settings
      const template = (orgSettings.longinfo_default || '') as string;

      if (!template || template.trim() === '') {
        return;
      }

      // Resolve template with trip data
      const flights = bookingSettings.flights || trip.flights || [];
      const accommodations = bookingSettings.accommodations || trip.accommodations || [];

      // Get extras config (trip override or org default)
      const extras = getMergedSetting('extras_config_override', 'extras_config', []);
      const extrasArray = Array.isArray(extras) ? extras : [];

      const resolvedText = resolveTripTemplate(
        template as string,
        trip,
        accommodations,
        flights,
        extrasArray,
      );

      // Always update bookingEditData with resolved text
      setBookingEditData((prev: BookingEditRecord) => ({
        ...prev,
        longinfo_override: resolvedText,
      }));
    },
    [trip, bookingSettings, getMergedSetting],
  );

  // Smart prefill reisinformatie when booking settings are loaded
  useEffect(() => {
    if (
      bookingSettings &&
      trip &&
      !bookingSettingsLoading &&
      editingBookingSection !== 'reisinformatie'
    ) {
      // Only prefill if not in edit mode (to avoid overwriting user input)
      performSmartPrefill(false);
    }
  }, [bookingSettings, trip, bookingSettingsLoading, editingBookingSection, performSmartPrefill]);

  // Reset to template function
  const handleResetToTemplate = () => {
    performSmartPrefill(true);
  };

  // Reset FAQ to organization default template
  const handleResetFaqToTemplate = () => {
    if (!bookingSettings) {
      return;
    }

    const orgSettings = bookingSettings.org_settings || {};
    const orgFaq = orgSettings.faq_default || [];

    // Normalize FAQ items: ensure each has an id for frontend tracking
    const normalizedFaq = Array.isArray(orgFaq)
      ? orgFaq.map((item: FaqItem, index: number) => ({
          id: item.id || `faq_${Date.now()}_${index}_${Math.random().toString(36).substr(2, 9)}`,
          order: item.order !== undefined ? item.order : index + 1,
          question: item.question || '',
          answer: item.answer || '',
        }))
      : [];

    setBookingEditData((prev: BookingEditRecord) => ({
      ...prev,
      faq: normalizedFaq,
    }));
  };

  // Zero price confirmation handlers
  const confirmZeroPriceUpdate = async () => {
    setShowZeroPriceModal(false);
    // Execute the save after confirmation
    await executeSaveBookingSettings();
  };

  const cancelZeroPriceUpdate = () => {
    setShowZeroPriceModal(false);
    // User can now correct the price before saving again
  };

  // Insert template variable handler
  const handleInsertTemplateVariable = (variable: string) => {
    if (reisinformatieEditorRef.current) {
      reisinformatieEditorRef.current.insertContent(variable);
    } else {
      // Fallback: append to end of text
      const currentValue = bookingEditData.longinfo_override || '';
      setBookingEditData({
        ...bookingEditData,
        longinfo_override: currentValue + variable,
      });
    }
  };

  // Handle trip header image upload
  const handleTripHeaderImageUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !tripId) {
      return;
    }

    // Validate file type
    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/svg+xml'];
    if (!allowedTypes.includes(file.type)) {
      setBookingSettingsError('Alleen JPEG, PNG, WebP en SVG bestanden zijn toegestaan');
      return;
    }

    // Validate file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      setBookingSettingsError('Bestand is te groot. Maximum 5MB toegestaan');
      return;
    }

    try {
      setUploadingTripHeaderImage(true);
      setBookingSettingsError(null);

      // Create form data
      const formData = new FormData();
      formData.append('file', file);
      formData.append('tripId', tripId);

      // Upload to API
      const response = await fetch('/api/upload/trip-header-image', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Upload mislukt');
      }

      const { url: headerImageUrl } = await response.json();

      // Update bookingEditData with new header image URL
      setBookingEditData((prev: BookingEditRecord) => ({
        ...prev,
        modal_config_override: {
          ...(prev.modal_config_override || {}),
          header_image_url: headerImageUrl,
        },
      }));
    } catch (error) {
      console.error('Error uploading trip header image:', error);
      setBookingSettingsError(
        error instanceof Error
          ? error.message
          : 'Er is een fout opgetreden bij het uploaden van de omslagfoto',
      );
    } finally {
      setUploadingTripHeaderImage(false);
    }
  };

  const ALLOWED_IMAGE_TYPES = [
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
    'image/svg+xml',
  ];
  const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;

  const validateImageFile = (file: File): string | null => {
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      return 'Alleen JPEG, PNG, WebP en SVG bestanden zijn toegestaan';
    }
    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      return 'Bestand is te groot. Maximum 5MB toegestaan';
    }
    return null;
  };

  const validateUploadPrerequisites = (): string | null => {
    if (!tripId) {
      return 'Reis ID ontbreekt';
    }
    if (!user?.organisatie_id) {
      return 'Organisatie ID ontbreekt';
    }
    return null;
  };

  const uploadImageToApi = async (endpoint: string, formData: FormData): Promise<string> => {
    const response = await fetch(endpoint, {
      method: 'POST',
      body: formData,
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
      throw new Error(errorData.error || 'Upload mislukt');
    }

    const data = await response.json();
    return data.url;
  };

  // Handle trip room type image upload
  const handleTripRoomTypeImageUpload = async (
    event: React.ChangeEvent<HTMLInputElement>,
    index: number,
    // eslint-disable-next-line complexity -- validation guards before upload
  ) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    const prerequisiteError = validateUploadPrerequisites();
    if (prerequisiteError) {
      setBookingSettingsError(prerequisiteError);
      return;
    }

    const roomType = bookingEditData.room_types?.[index];
    if (!roomType) {
      setBookingSettingsError('Kamertype niet gevonden');
      return;
    }

    const fileError = validateImageFile(file);
    if (fileError) {
      setBookingSettingsError(fileError);
      return;
    }

    const roomTypeName = roomType.room_type?.trim() || `kamertype_${index}_${Date.now()}`;

    try {
      setUploadingRoomTypeImages((prev) => ({ ...prev, [roomType.room_type || index]: true }));
      setBookingSettingsError(null);

      const formData = new FormData();
      formData.append('file', file);
      formData.append('organisationId', user!.organisatie_id!);
      formData.append('roomTypeName', roomTypeName);
      formData.append('tripId', tripId!);

      const imageUrl = await uploadImageToApi('/api/upload/room-type-image', formData);

      const updated = [...(bookingEditData.room_types || [])];
      updated[index] = { ...updated[index], image_url: imageUrl };
      setBookingEditData({ ...bookingEditData, room_types: updated });
    } catch (error) {
      console.error('Error uploading trip room type image:', error);
      setBookingSettingsError(
        error instanceof Error
          ? error.message
          : 'Er is een fout opgetreden bij het uploaden van de kamertype foto',
      );
    } finally {
      setUploadingRoomTypeImages((prev) => ({ ...prev, [roomType.room_type || index]: false }));
    }
  };

  // Handle trip extra image upload
  const handleTripExtraImageUpload = async (
    event: React.ChangeEvent<HTMLInputElement>,
    index: number,
    // eslint-disable-next-line complexity -- validation guards before upload
  ) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    const prerequisiteError = validateUploadPrerequisites();
    if (prerequisiteError) {
      setBookingSettingsError(prerequisiteError);
      return;
    }

    const extra = bookingEditData.extras_config_override?.[index];
    if (!extra) {
      setBookingSettingsError('Extra niet gevonden');
      return;
    }

    const fileError = validateImageFile(file);
    if (fileError) {
      setBookingSettingsError(fileError);
      return;
    }

    const extraName = extra.name?.trim() || `extra_${index}_${Date.now()}`;

    if (!extra.name?.trim()) {
      const updated = [...(bookingEditData.extras_config_override || [])];
      updated[index] = { ...updated[index], name: extraName };
      setBookingEditData({ ...bookingEditData, extras_config_override: updated });
    }

    try {
      setUploadingExtraImages((prev) => ({ ...prev, [extra.id || index]: true }));
      setBookingSettingsError(null);

      const formData = new FormData();
      formData.append('file', file);
      formData.append('organisationId', user!.organisatie_id!);
      const currentExtra = bookingEditData.extras_config_override?.[index];
      const finalExtraName = currentExtra?.name || extra.name || `extra_${index}_${Date.now()}`;
      formData.append('extraName', finalExtraName);
      formData.append('tripId', tripId!);

      const imageUrl = await uploadImageToApi('/api/upload/extra-image', formData);

      const updated = [...(bookingEditData.extras_config_override || [])];
      updated[index] = { ...updated[index], image_url: imageUrl };
      setBookingEditData({ ...bookingEditData, extras_config_override: updated });

      await new Promise((resolve) => setTimeout(resolve, 300));
      await loadBookingSettings();
    } catch (error) {
      console.error('Error uploading extra image:', error);
      setBookingSettingsError(
        error instanceof Error
          ? error.message
          : 'Er is een fout opgetreden bij het uploaden van de extra foto',
      );
    } finally {
      setUploadingExtraImages((prev) => ({ ...prev, [extra.id || index]: false }));
    }
  };

  const parseRoomTypePrice = (priceValue: unknown): number | undefined => {
    if (priceValue === undefined || priceValue === null || priceValue === '') {
      return undefined;
    }
    const parsed = parseFloat(String(priceValue));
    return isNaN(parsed) ? undefined : parsed;
  };

  const parseDescriptionField = (value: unknown): string | undefined => {
    if (value === undefined || value === null) {
      return undefined;
    }
    return String(value).trim() || undefined;
  };

  const expandRoomTypesForSave = (roomTypes: RoomConfigTemplate[]): RoomConfigTemplate[] => {
    const expanded: RoomConfigTemplate[] = [];

    roomTypes.forEach((rt: RoomConfigTemplate) => {
      const allIds = rt.all_ids || (rt.id ? [rt.id] : []);

      allIds.forEach((id) => {
        expanded.push({
          id: id,
          price_per_person: parseRoomTypePrice(rt.price_per_person),
          is_bookable: rt.is_bookable !== undefined ? rt.is_bookable : true,
          description_1: parseDescriptionField(rt.description_1),
          description_2: parseDescriptionField(rt.description_2),
          description_3: parseDescriptionField(rt.description_3),
          image_url: rt.image_url || null,
        });
      });
    });

    return expanded;
  };

  const stripTemporaryIds = <T extends { id?: string }>(items: T[]): Omit<T, 'id'>[] => {
    return items.map((item) => {
      const { id: _id, ...rest } = item;
      return rest;
    });
  };

  const _prepareBookingSettingsPayload = (): SavePayload => {
    const payload: SavePayload = { ...bookingEditData };

    if (payload.room_types && Array.isArray(payload.room_types)) {
      payload.room_types = expandRoomTypesForSave(payload.room_types);

      if (!payload.roomtypes_config_override) {
        payload.roomtypes_config_override = (
          bookingEditData.room_types as RoomConfigTemplate[]
        ).map((rt: RoomConfigTemplate) => ({
          order: rt.order || 1,
          name: rt.name || rt.room_type,
          text_field_1: rt.text_field_1 || '',
          text_field_2: rt.text_field_2 || '',
          text_field_3: rt.text_field_3 || '',
          price_per_person: rt.price_per_person || 0,
          image_url: rt.image_url || null,
        }));
      }
    }

    if (payload.persons_config_override && Array.isArray(payload.persons_config_override)) {
      payload.persons_config_override = stripTemporaryIds(
        payload.persons_config_override,
      ) as PersonConfigItem[];
    }

    if (payload.extras_config_override && Array.isArray(payload.extras_config_override)) {
      payload.extras_config_override = stripTemporaryIds(
        payload.extras_config_override,
      ) as ExtraConfigItem[];
    }

    if (payload.faq && Array.isArray(payload.faq)) {
      payload.faq = stripTemporaryIds(payload.faq) as FaqItem[];
    }

    return payload;
  };

  // Save booking settings
  // Execute the actual save (called after zero-price confirmation or directly if no zero prices)
  // eslint-disable-next-line complexity -- multi-step save with API call and response parsing
  const executeSaveBookingSettings = async () => {
    if (!tripId || !user) {
      return;
    }

    try {
      setBookingSettingsSaving(true);
      setBookingSettingsError(null);
      setBookingSettingsSuccess(null);

      // Get access token
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        throw new Error('No session found');
      }

      // Get Supabase URL
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
      if (!supabaseUrl) {
        throw new Error('NEXT_PUBLIC_SUPABASE_URL not configured');
      }
      const cleanUrl = supabaseUrl.replace(/\/$/, '');

      const payload = _prepareBookingSettingsPayload();

      // Call Edge Function
      // Note: The Edge Function name must match the folder name exactly
      const edgeFunctionUrl = `${cleanUrl}/functions/v1/organizer-trip-booking-settings?trip_id=${tripId}`;

      const response = await fetch(edgeFunctionUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      // Parse response once
      const responseText = await response.text();

      let data: ApiErrorResponse;
      try {
        data = JSON.parse(responseText);
      } catch (parseErr: unknown) {
        console.error('Failed to parse response as JSON:', parseErr);
        throw new Error(`Invalid JSON response: ${responseText.substring(0, 200)}`, {
          cause: parseErr,
        });
      }

      if (!response.ok) {
        const errorMessage = data.error?.message || 'Failed to save settings';
        const errorDetails = data.error?.details;
        console.error('Error response from API:', data);
        throw new Error(errorMessage + (errorDetails ? `: ${errorDetails}` : ''));
      }

      // Update is_sold_out in trip_booking_settings if it was changed
      // This will be handled by the Edge Function, but we include it in the payload
      // The Edge Function will update trip_booking_settings.is_sold_out

      setEditingBookingSection(null);
      setBookingEditData({});
      setBookingSettingsSuccess('Instellingen succesvol opgeslagen');

      // Small delay to ensure database transaction is committed
      await new Promise((resolve) => setTimeout(resolve, 500));

      // Reload settings to get fresh data from database
      await loadBookingSettings();

      // Clear success message after 3 seconds
      setTimeout(() => setBookingSettingsSuccess(null), 3000);
    } catch (err: unknown) {
      console.error('Error saving booking settings:', err);
      setBookingSettingsError(
        err instanceof Error
          ? err.message
          : 'Er is een fout opgetreden bij het opslaan van de instellingen',
      );
    } finally {
      setBookingSettingsSaving(false);
    }
  };

  // Handle save button click - check for zero prices first
  const saveBookingSettings = async () => {
    if (!tripId || !user) {
      return;
    }

    // Check if there are any room types with price_per_person === 0, null, or empty
    const roomTypes = bookingEditData.room_types || [];
    const hasZeroPrice = roomTypes.some((rt: RoomConfigTemplate) => {
      const price = rt.price_per_person;
      return !price && price !== undefined;
    });

    if (hasZeroPrice) {
      // Show confirmation modal
      setShowZeroPriceModal(true);
      return;
    }

    // No zero prices, proceed with save
    await executeSaveBookingSettings();
  };

  const handleRefreshSchedule = async () => {
    if (!tripId) {
      return;
    }

    if (trip?.status === 'gearchiveerd') {
      setError('Reisschema van gearchiveerde reizen kan niet worden aangemaakt of bewerkt');
      return;
    }

    setLoadingSchedule(true);
    try {
      const response = await fetch(`/api/trips/${tripId}/schedule`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ overwrite: true }),
      });

      const data = await response.json();

      if (data.success) {
        setScheduleData(data.activities);

        // Force refresh of the TripSchedule component by updating the key
        // This will cause the component to re-mount and fetch fresh data
        setScheduleRefreshKey((prev) => prev + 1);
      } else {
        console.error('Failed to refresh schedule:', data.error);
      }
    } catch (error) {
      console.error('Error refreshing schedule:', error);
    } finally {
      setLoadingSchedule(false);
    }
  };

  const formatDate = (dateString: string | undefined) => {
    if (!dateString) {
      return '-';
    }
    return new Date(dateString).toLocaleDateString('nl-NL', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  };

  const formatTime = (timeString: string | null | undefined) => {
    if (!timeString) {
      return '-';
    }
    return timeString.substring(0, 5); // Remove seconds if present
  };

  const formatCurrency = (amount: number | null | undefined): string => {
    if (amount === null || amount === undefined) {
      return '€ 0,00';
    }
    return new Intl.NumberFormat('nl-NL', {
      style: 'currency',
      currency: 'EUR',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  };

  const handleEditClick = (section: string) => {
    // Allow trip-basic edit mode for archived trips (so delete button is accessible)
    // But block other sections
    if (trip?.status === 'gearchiveerd' && section !== 'trip-basic') {
      setError('Deze reis is gearchiveerd en kan niet meer worden bewerkt');
      return;
    }
    setEditingSection(section);
    if (section === 'trip-basic' && trip) {
      setEditData({
        reisnaam: trip.reisnaam,
        startdatum: trip.startdatum,
        einddatum: trip.einddatum,
        aantal_steden: trip.aantal_steden,
        accommodations: trip.accommodations.map((acc) => ({
          id: acc.id,
          city: acc.city,
          hotel_name: acc.hotel_name,
          check_in_date: acc.check_in_date,
          check_out_date: acc.check_out_date,
          check_in_time: acc.check_in_time || '',
          check_out_time: acc.check_out_time || '',
        })),
      });
      // Reset deletion state
      setDeletedAccommodationIds([]);
    } else if (section === 'vlucht' && trip) {
      setEditData({
        flights: trip.flights.map((flight) => ({
          id: flight.id,
          flight_type: flight.flight_type,
          leg_order: flight.leg_order,
          connection_type: flight.connection_type,
          airline: flight.airline,
          flight_number: flight.flight_number,
          departure_time: flight.departure_time,
          departure_airport: flight.departure_airport,
          arrival_airport: flight.arrival_airport,
          arrival_time: flight.arrival_time,
        })),
      });
    } else if (section === 'verblijf' && trip) {
      setEditData({
        accommodations: trip.accommodations.map((acc) => ({
          id: acc.id,
          city: acc.city,
          hotel_name: acc.hotel_name,
          check_in_date: acc.check_in_date,
          check_out_date: acc.check_out_date,
          check_in_time: acc.check_in_time || '',
          check_out_time: acc.check_out_time || '',
        })),
      });
    } else if (section === 'transport' && trip) {
      setEditData({
        transport: trip.transport.map((trans) => ({
          id: trans.id,
          route_name: trans.route_name,
          transport_type: trans.transport_type,
          transport_date: trans.transport_date,
          transport_time: trans.transport_time,
        })),
      });
    }
  };

  const buildNewAccommodationPayload = (
    accommodation: AccommodationDisplay,
    fallbackStartDate: string | undefined,
    fallbackEndDate: string | undefined,
  ): Record<string, unknown> => {
    const defaultCheckInDate =
      accommodation.check_in_date || fallbackStartDate || new Date().toISOString().split('T')[0];
    const defaultCheckOutDate =
      accommodation.check_out_date || fallbackEndDate || new Date().toISOString().split('T')[0];

    const payload: Record<string, unknown> = {
      city: accommodation.city || '',
      hotel_name: accommodation.hotel_name || '',
      check_in_date: defaultCheckInDate,
      check_out_date: defaultCheckOutDate,
    };

    if (accommodation.check_in_time) {
      payload.check_in_time = accommodation.check_in_time;
    }
    if (accommodation.check_out_time) {
      payload.check_out_time = accommodation.check_out_time;
    }

    return payload;
  };

  const buildAccommodationUpdatePayload = (
    accommodation: AccommodationDisplay,
  ): Record<string, unknown> => {
    const updatePayload: Record<string, unknown> = {};
    if (accommodation.city !== undefined) {
      updatePayload.city = accommodation.city;
    }
    if (accommodation.hotel_name !== undefined) {
      updatePayload.hotel_name = accommodation.hotel_name;
    }
    if (accommodation.check_in_date) {
      updatePayload.check_in_date = accommodation.check_in_date;
    }
    if (accommodation.check_out_date) {
      updatePayload.check_out_date = accommodation.check_out_date;
    }
    if (accommodation.check_in_time !== undefined) {
      updatePayload.check_in_time = accommodation.check_in_time || null;
    }
    if (accommodation.check_out_time !== undefined) {
      updatePayload.check_out_time = accommodation.check_out_time || null;
    }
    return updatePayload;
  };

  const saveAccommodationChanges = async (options: {
    tripId: string;
    accommodations: AccommodationDisplay[];
    startDate: string | undefined;
    endDate: string | undefined;
  }) => {
    for (const accommodationId of deletedAccommodationIds) {
      await tripService.deleteAccommodation(accommodationId);
    }

    for (const accommodation of options.accommodations) {
      if (accommodation.id && accommodation.id.startsWith('new-')) {
        const newPayload = buildNewAccommodationPayload(
          accommodation,
          options.startDate,
          options.endDate,
        );
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await tripService.createAccommodation(options.tripId, newPayload as any);
      } else if (accommodation.id) {
        const updatePayload = buildAccommodationUpdatePayload(accommodation);
        await tripService.updateAccommodation(accommodation.id, updatePayload);
      }
    }
  };

  const saveArchivedTripBasicInfo = async () => {
    if (!trip) {
      return;
    }
    const updateData: Record<string, unknown> = {};

    if (editData.startdatum !== trip.startdatum) {
      updateData.startdatum = editData.startdatum;
    }
    if (editData.einddatum !== trip.einddatum) {
      updateData.einddatum = editData.einddatum;
    }

    if (editData.reisnaam !== trip.reisnaam || editData.aantal_steden !== trip.aantal_steden) {
      setError('Voor gearchiveerde reizen kunnen alleen startdatum en einddatum worden gewijzigd');
      return;
    }

    if (Object.keys(updateData).length === 0) {
      setError('Geen wijzigingen om op te slaan');
      return;
    }

    await tripService.update(trip.id, updateData);
  };

  const saveActiveTripBasicInfo = async () => {
    if (!trip) {
      return;
    }
    const { accommodations: _accommodations, ...tripUpdateData } = editData;
    await tripService.update(trip.id, tripUpdateData);

    if (editData.accommodations) {
      await saveAccommodationChanges({
        tripId: trip.id,
        accommodations: editData.accommodations,
        startDate: editData.startdatum || trip.startdatum,
        endDate: editData.einddatum || trip.einddatum,
      });
    }
  };

  const saveTripBasicSection = async () => {
    if (!trip) {
      return;
    }
    if (trip.status === 'gearchiveerd') {
      await saveArchivedTripBasicInfo();
    } else {
      await saveActiveTripBasicInfo();
    }
  };

  const saveFlightSection = async () => {
    for (const flight of editData.flights) {
      await tripService.updateFlight(flight.id, flight);
    }
  };

  const saveAccommodationSection = async () => {
    if (!trip) {
      return;
    }
    for (const accommodation of editData.accommodations) {
      if (accommodation.id && accommodation.id.startsWith('new-')) {
        await tripService.createAccommodation(trip.id, {
          city: accommodation.city,
          hotel_name: accommodation.hotel_name,
          check_in_date: accommodation.check_in_date,
          check_out_date: accommodation.check_out_date,
          check_in_time: accommodation.check_in_time || null,
          check_out_time: accommodation.check_out_time || null,
        });
      } else {
        await tripService.updateAccommodation(accommodation.id, accommodation);
      }
    }

    for (const accommodationId of deletedAccommodationIds) {
      await tripService.deleteAccommodation(accommodationId);
    }
  };

  const saveTransportSection = async () => {
    for (const transport of editData.transport) {
      await tripService.updateTransport(transport.id, transport);
    }
  };

  const reloadTripAfterSave = async () => {
    if (!trip || !editingSection) {
      return;
    }
    try {
      await loadTrip(editingSection === 'trip-basic' && trip.status === 'gearchiveerd');
    } catch (reloadError) {
      console.error('Error reloading trip after update:', reloadError);
      if (editingSection === 'trip-basic' && trip.status === 'gearchiveerd') {
        const updatedTrip = { ...trip };
        if (editData.startdatum !== trip.startdatum) {
          updatedTrip.startdatum = editData.startdatum;
        }
        if (editData.einddatum !== trip.einddatum) {
          updatedTrip.einddatum = editData.einddatum;
        }
        setTrip(updatedTrip);
      } else {
        setError('Reis is bijgewerkt, maar kon niet worden herladen. Ververs de pagina.');
      }
    }
  };

  const handleSaveEdit = async () => {
    if (!trip || !editingSection) {
      return;
    }

    try {
      const sectionSaveHandlers: Record<string, () => Promise<void>> = {
        'trip-basic': saveTripBasicSection,
        vlucht: saveFlightSection,
        verblijf: saveAccommodationSection,
        transport: saveTransportSection,
      };

      const saveHandler = sectionSaveHandlers[editingSection];
      if (saveHandler) {
        await saveHandler();
      }

      await reloadTripAfterSave();
      setEditingSection(null);
      setEditData({});
      setDeletedAccommodationIds([]);
      setError(null);
    } catch (err: unknown) {
      console.error('Error saving trip:', err);
      const errorMessage =
        err instanceof Error ? err.message : 'Er is een fout opgetreden bij het opslaan';
      setError(errorMessage);
    }
  };

  const handleCancelEdit = () => {
    setEditingSection(null);
    setEditData({});
    setDeletedAccommodationIds([]);
    setShowDeleteAccommodationModal(false);
    setAccommodationsToDelete([]);
  };

  const handleSaveFlight = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingFlight) {
      return;
    }

    setIsSavingFlight(true);
    try {
      // 1. Update in Database
      const { error } = await supabase
        .from('trip_flights')
        .update({
          airline: editingFlight.airline,
          flight_number: editingFlight.flight_number,
          departure_airport: editingFlight.departure_airport,
          arrival_airport: editingFlight.arrival_airport,
          departure_time: editingFlight.departure_time,
          arrival_time: editingFlight.arrival_time,
        })
        .eq('id', editingFlight.id);

      if (error) {
        throw error;
      }

      // 2. Update Local State (zodat je de wijziging direct ziet zonder refresh)
      setTrip((prev) =>
        prev
          ? {
              ...prev,
              flights: prev.flights.map((flight) =>
                flight.id === editingFlight.id ? editingFlight : flight,
              ),
            }
          : null,
      );

      setEditingFlight(null);
    } catch (error) {
      console.error('Error updating flight:', error);
      alert('Kon vlucht niet opslaan');
    } finally {
      setIsSavingFlight(false);
    }
  };

  const handleDeleteTrip = () => {
    if (!trip) {
      return;
    }
    setShowDeleteModal(true);
  };

  const handleConfirmDelete = async () => {
    if (!trip) {
      return;
    }

    try {
      await tripService.delete(trip.id);
      router.push('/dashboard/organisator/reizen');
    } catch (error) {
      console.error('Error deleting trip:', error);
      setError('Er is een fout opgetreden bij het verwijderen van de reis.');
    }
  };

  const handleCancelDelete = () => {
    setShowDeleteModal(false);
  };

  const handleRemovePilgrimClick = (pilgrimId: string, pilgrimName: string) => {
    if (trip?.status === 'gearchiveerd') {
      setError('Pelgrims kunnen niet worden verwijderd uit een gearchiveerde reis');
      return;
    }
    setPilgrimToRemove({ id: pilgrimId, name: pilgrimName });
  };

  const handleConfirmRemovePilgrim = async () => {
    if (!trip || !pilgrimToRemove) {
      return;
    }

    try {
      setRemovingPilgrim(pilgrimToRemove.id);
      await tripService.removePilgrimFromTrip(trip.id, pilgrimToRemove.id);
      // Reload trip to refresh pilgrim list
      await loadTrip();
      setPilgrimToRemove(null);
    } catch (error) {
      console.error('Error removing pilgrim from trip:', error);
      setError('Er is een fout opgetreden bij het verwijderen van de pelgrim uit de reis.');
    } finally {
      setRemovingPilgrim(null);
    }
  };

  const handleCancelRemovePilgrim = () => {
    setPilgrimToRemove(null);
  };

  const handleRefreshGroupsClick = () => {
    setShowRefreshGroupsModal(true);
  };

  const handleCreateGroup = async () => {
    if (!trip) {
      return;
    }

    try {
      setCreatingGroup(true);
      setError(null);

      // Get existing groups to determine next group number
      const existingGroups = trip.groups || [];
      const nextGroupNumber = existingGroups.length + 1;
      const groupName = `Groep ${nextGroupNumber}`;

      // Create new group
      await groupService.create({
        trip_id: trip.id,
        group_name: groupName,
        guide_id: null,
        max_pilgrims: trip.max_groepsgrootte || 15,
      });

      // Reload trip data to show new group
      await loadTrip();
    } catch (error) {
      console.error('Error creating group:', error);
      setError('Er is een fout opgetreden bij het aanmaken van de groep');
    } finally {
      setCreatingGroup(false);
    }
  };

  // Pilgrim management functions
  const handleAddPilgrimClick = () => {
    if (trip?.status === 'gearchiveerd') {
      setError('Pelgrims kunnen niet worden toegevoegd aan een gearchiveerde reis');
      return;
    }
    setShowAddPilgrimChoiceModal(true);
  };

  const handleManualAddChoice = async () => {
    setShowAddPilgrimChoiceModal(false);
    setShowManualAddModal(true);

    try {
      if (!trip || !user?.organisatie_id) {
        setError('Reis of organisatie informatie ontbreekt');
        return;
      }

      // Get pilgrims available for this trip (not linked to any active trip)
      const availablePilgrims = await pilgrimService.getAvailableForTrip(
        trip.id,
        user.organisatie_id,
      );
      setAvailablePilgrims(availablePilgrims);
    } catch (error) {
      console.error('Error loading available pilgrims:', error);
      setError('Er is een fout opgetreden bij het laden van beschikbare pelgrims');
    }
  };

  const handleImportChoice = () => {
    setShowAddPilgrimChoiceModal(false);
    setShowImportModal(true);
  };

  const handleAddPilgrimToTrip = async (pilgrimId: string) => {
    if (!trip) {
      return;
    }

    try {
      setAddingPilgrim(pilgrimId);

      // Get access token
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        throw new Error('No access token found');
      }

      // Add pilgrim to trip via API route (server-side for status update)
      const response = await fetch(`/api/trips/${trip.id}/pilgrims`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ pilgrimId }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to add pilgrim to trip');
      }

      // Reload trip data
      await loadTrip();

      // Update available pilgrims list
      setAvailablePilgrims((prev) => prev.filter((pilgrim) => pilgrim.id !== pilgrimId));
    } catch (error) {
      console.error('Error adding pilgrim to trip:', error);
      setError('Er is een fout opgetreden bij het toevoegen van de pelgrim aan de reis');
    } finally {
      setAddingPilgrim(null);
    }
  };

  const handleCloseManualAddModal = () => {
    setShowManualAddModal(false);
    setSearchQuery('');
    setAvailablePilgrims([]);
  };

  const handleCloseChoiceModal = () => {
    setShowAddPilgrimChoiceModal(false);
  };

  const handleRoomManagementClick = (accommodationId: string) => {
    // Navigate to room management page for this accommodation
    router.push(`/dashboard/organisator/reizen/${tripId}/kamerindeling/${accommodationId}`);
  };

  const handleConfirmRefreshGroups = async () => {
    if (!trip) {
      return;
    }

    try {
      setRefreshingGroups(true);
      setError(null);

      const response = await fetch(`/api/trips/${trip.id}/refresh-groups`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to refresh groups');
      }

      await response.json();

      // Reload trip data to show updated groups
      await loadTrip();
      setShowRefreshGroupsModal(false);
    } catch (error) {
      console.error('Error refreshing groups:', error);
      setError('Er is een fout opgetreden bij het vernieuwen van de groepen.');
    } finally {
      setRefreshingGroups(false);
    }
  };

  const handleCancelRefreshGroups = () => {
    setShowRefreshGroupsModal(false);
  };

  // Debounced trip settings update
  const debouncedUpdate = async (field: string, finalValue: number) => {
    if (!trip) {
      return;
    }

    try {
      setSaving(true);
      setError(null);

      await tripService.updateSettings(trip.id, {
        [field]: finalValue,
      });

      // Reload trip data
      await loadTrip();
    } catch (error) {
      console.error('Error updating trip setting:', error);
      setError('Er is een fout opgetreden bij het bijwerken van de instelling');
    } finally {
      setSaving(false);
    }
  };

  // Trip-specific settings handlers with debounce
  const handleTripSettingChange = (field: string, delta: number) => {
    if (!trip) {
      return;
    }

    // Clear existing timeout
    if (updateTimeout) {
      clearTimeout(updateTimeout);
    }

    // Calculate new value
    const currentValue = (trip[field as keyof typeof trip] as number) || 15;
    const newValue = Math.max(1, Math.min(365, currentValue + delta));

    // Update trip state immediately for UI responsiveness
    setTrip((prev) =>
      prev
        ? {
            ...prev,
            [field]: newValue,
          }
        : null,
    );

    // Set new timeout for debounced update
    const timeout = setTimeout(() => {
      debouncedUpdate(field, newValue);
    }, 500); // 500ms delay

    setUpdateTimeout(timeout);
  };

  const handleTripToggleChange = async (field: string) => {
    if (!trip) {
      return;
    }

    try {
      setSaving(true);
      setError(null);

      const currentValue = trip[field as keyof typeof trip] as boolean;
      const newValue = !currentValue;

      await tripService.updateSettings(trip.id, {
        [field]: newValue,
      });

      // Reload trip data
      await loadTrip();
    } catch (error) {
      console.error('Error updating trip setting:', error);
      setError('Er is een fout opgetreden bij het bijwerken van de instelling');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader currentPage="reizen" />
        <PageContainer>
          <div className="animate-pulse">
            <div className="mb-6 h-8 w-1/4 rounded bg-gray-200"></div>
            <div className="rounded-lg bg-white p-8 shadow">
              <div className="h-64 rounded bg-gray-200"></div>
            </div>
          </div>
        </PageContainer>
      </div>
    );
  }

  if (error || !trip) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader currentPage="reizen" />
        <PageContainer>
          <div className="text-center">
            <h1 className="text-2xl font-bold text-gray-900">Reis niet gevonden</h1>
            <p className="mt-2 text-gray-600">De gevraagde reis kon niet worden gevonden.</p>
            <button
              onClick={() => router.push('/dashboard/organisator/reizen')}
              className="mt-4 rounded-lg bg-yellow-400 px-4 py-2 text-gray-800 transition-colors hover:bg-yellow-500"
            >
              Terug naar reizen
            </button>
          </div>
        </PageContainer>
      </div>
    );
  }

  // --- FIX: Definieer vluchtlijsten voor weergave ---
  const outboundFlights = trip?.flights
    ? trip.flights
        .filter((flight) => flight.flight_type === 'heen')
        .sort((flightA, flightB) => (flightA.leg_order || 1) - (flightB.leg_order || 1))
    : [];

  const returnFlights = trip?.flights
    ? trip.flights
        .filter((flight) => flight.flight_type === 'terug')
        .sort((flightA, flightB) => (flightA.leg_order || 1) - (flightB.leg_order || 1))
    : [];
  // ------------------------------------------------

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganisatorHeader currentPage="reizen" />

      <PageContainer>
        {/* Page Header */}
        <div className="mb-8">
          {/* Tab Navigation */}
          <div className="mt-6 border-b border-gray-200">
            <nav className="flex w-full">
              <button
                onClick={() => setActiveTab('reisinformatie')}
                className={`flex-1 px-4 py-2 text-lg font-medium ${
                  activeTab === 'reisinformatie'
                    ? 'border-b-2 border-yellow-400 text-gray-900'
                    : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                Reisinformatie
              </button>
              <button
                onClick={() => setActiveTab('statistieken')}
                className={`flex-1 px-4 py-2 text-lg font-medium ${
                  activeTab === 'statistieken'
                    ? 'border-b-2 border-yellow-400 text-gray-900'
                    : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                Statistieken & Configuratie
              </button>
              <button
                onClick={() => setActiveTab('boekingen')}
                className={`flex-1 px-4 py-2 text-lg font-medium ${
                  activeTab === 'boekingen'
                    ? 'border-b-2 border-yellow-400 text-gray-900'
                    : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                Boeking-instellingen
              </button>
            </nav>
          </div>
        </div>

        {activeTab === 'reisinformatie' && (
          <div className="space-y-8">
            {/* Reisgegevens Section */}
            <div className="rounded-lg bg-white p-6 shadow">
              {/* Trip Title with Edit Icon */}
              <div className="mb-6">
                {editingSection === 'trip-basic' ? (
                  <div className="flex items-center justify-between">
                    <input
                      type="text"
                      value={editData.reisnaam || ''}
                      onChange={(e) => setEditData({ ...editData, reisnaam: e.target.value })}
                      disabled={trip?.status === 'gearchiveerd'}
                      className={`w-[460px] rounded border border-gray-300 px-2 py-1 text-2xl font-bold text-gray-800 ${
                        trip?.status === 'gearchiveerd'
                          ? 'cursor-not-allowed bg-gray-100 text-gray-500'
                          : 'bg-white'
                      }`}
                    />
                    <div className="flex items-center space-x-2">
                      <button
                        onClick={handleDeleteTrip}
                        className="rounded bg-red-500 px-4 py-2 text-white hover:bg-red-600"
                      >
                        Verwijderen
                      </button>
                      <button
                        onClick={handleCancelEdit}
                        className="rounded border border-yellow-400 bg-white px-4 py-2 text-yellow-400 hover:bg-yellow-50"
                      >
                        Annuleren
                      </button>
                      <button
                        onClick={handleSaveEdit}
                        className={`rounded px-4 py-2 ${
                          trip?.status === 'gearchiveerd' &&
                          editData.startdatum === trip.startdatum &&
                          editData.einddatum === trip.einddatum
                            ? 'cursor-not-allowed bg-gray-300 text-gray-500'
                            : 'bg-yellow-400 text-white hover:bg-yellow-500'
                        }`}
                        disabled={
                          trip?.status === 'gearchiveerd' &&
                          editData.startdatum === trip.startdatum &&
                          editData.einddatum === trip.einddatum
                        }
                      >
                        Opslaan
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-3">
                    <PageTitle title={trip.reisnaam} className="mb-0" />
                    <EditButton onClick={() => handleEditClick('trip-basic')} />
                  </div>
                )}
              </div>

              {/* Trip Details Grid */}
              <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
                <div>
                  {editingSection === 'trip-basic' ? (
                    <>
                      <label className="mb-1 block text-sm font-medium text-gray-700">
                        Startdatum
                      </label>
                      <input
                        type="date"
                        value={editData.startdatum || ''}
                        onChange={(e) => setEditData({ ...editData, startdatum: e.target.value })}
                        className="h-9 w-full rounded border border-gray-300 bg-white px-2 py-1 text-lg text-gray-900"
                      />
                    </>
                  ) : (
                    <DataField label="Startdatum" value={formatDate(trip.startdatum)} />
                  )}
                </div>
                <div>
                  {editingSection === 'trip-basic' ? (
                    <>
                      <label className="mb-1 block text-sm font-medium text-gray-700">
                        Einddatum
                      </label>
                      <input
                        type="date"
                        value={editData.einddatum || ''}
                        onChange={(e) => setEditData({ ...editData, einddatum: e.target.value })}
                        className="h-9 w-full rounded border border-gray-300 bg-white px-2 py-1 text-lg text-gray-900"
                      />
                    </>
                  ) : (
                    <DataField label="Einddatum" value={formatDate(trip.einddatum)} />
                  )}
                </div>
                <div>
                  {editingSection === 'trip-basic' ? (
                    <>
                      <label className="mb-1 block text-sm font-medium text-gray-700">
                        Aantal steden
                      </label>
                      <select
                        value={editData.aantal_steden || 2}
                        onChange={(e) => {
                          const newAantalSteden = parseInt(e.target.value);
                          const currentAccommodations =
                            editData.accommodations || trip?.accommodations || [];
                          const currentAccommodationsCount = currentAccommodations.length;

                          // If increasing aantal_steden
                          if (newAantalSteden > currentAccommodationsCount) {
                            // Automatically add new empty accommodation sections
                            const newAccommodations = [...currentAccommodations];
                            const accommodationsToAdd =
                              newAantalSteden - currentAccommodationsCount;

                            for (let i = 0; i < accommodationsToAdd; i++) {
                              // Add new empty accommodation (will be created in database when saved)
                              newAccommodations.push({
                                id: `new-${Date.now()}-${i}`, // Temporary ID for new accommodations
                                city: '',
                                hotel_name: '',
                                check_in_date: '',
                                check_out_date: '',
                                check_in_time: '',
                                check_out_time: '',
                              });
                            }

                            setEditData({
                              ...editData,
                              aantal_steden: newAantalSteden,
                              accommodations: newAccommodations,
                            });
                          }
                          // If decreasing aantal_steden
                          else if (newAantalSteden < currentAccommodationsCount) {
                            // Show modal to let user select which accommodations to delete
                            const excessCount = currentAccommodationsCount - newAantalSteden;
                            setAccommodationsToDelete([]); // Start with no accommodations selected
                            setShowDeleteAccommodationModal(true);

                            // Store the new aantal_steden temporarily (will be applied after modal confirmation)
                            setEditData({
                              ...editData,
                              aantal_steden: newAantalSteden,
                              _pendingAantalSteden: newAantalSteden,
                              _excessAccommodations: excessCount,
                            });
                          }
                          // If aantal_steden stays the same
                          else {
                            setEditData({ ...editData, aantal_steden: newAantalSteden });
                          }
                        }}
                        disabled={trip?.status === 'gearchiveerd'}
                        className={`h-9 w-full rounded border border-gray-300 px-2 py-1 text-center text-lg text-gray-900 ${
                          trip?.status === 'gearchiveerd'
                            ? 'cursor-not-allowed bg-gray-100 text-gray-500'
                            : 'bg-white'
                        }`}
                      >
                        <option value={1}>1</option>
                        <option value={2}>2</option>
                        <option value={3}>3</option>
                        <option value={4}>4</option>
                        <option value={5}>5</option>
                      </select>
                    </>
                  ) : (
                    (() => {
                      // Calculate unique cities from accommodations
                      const uniqueCities =
                        trip.accommodations && trip.accommodations.length > 0
                          ? new Set(
                              trip.accommodations
                                .map((acc: AccommodationDisplay) => acc.city)
                                .filter((city: string) => city && city.trim() !== ''),
                            ).size
                          : trip.aantal_steden || '2';
                      return <DataField label="Aantal steden" value={uniqueCities} />;
                    })()
                  )}
                </div>
                <div>
                  <DataField
                    label="Status"
                    value={
                      <span
                        className={`inline-flex rounded-full px-2 py-1 text-base font-semibold ${getTripStatusColor(trip.status as 'gepland' | 'op_reis' | 'gearchiveerd')}`}
                      >
                        {getTripStatusText(trip.status as 'gepland' | 'op_reis' | 'gearchiveerd')}
                      </span>
                    }
                  />
                </div>
              </div>
            </div>

            {/* Vlucht Section */}
            <div className="rounded-lg bg-white p-6 shadow">
              <div className="mb-6 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <SectionTitle title="Vlucht" className="mb-0 border-b-2 border-yellow-400 pb-2" />
                </div>
                {editingSection === 'vlucht' && (
                  <div className="flex items-center space-x-2">
                    <button
                      onClick={handleCancelEdit}
                      className="rounded border border-yellow-400 bg-white px-4 py-2 text-yellow-400 hover:bg-yellow-50"
                    >
                      Annuleren
                    </button>
                    <button
                      onClick={handleSaveEdit}
                      className="rounded bg-yellow-400 px-4 py-2 text-white hover:bg-yellow-500"
                    >
                      Opslaan
                    </button>
                  </div>
                )}
              </div>

              {trip.flights.length > 0 ? (
                <div className="space-y-6">
                  {/* --- START VLUCHT WEERGAVE (UPDATED UI) --- */}
                  <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                    {/* KOLOM 1: HEENVLUCHT(EN) */}
                    <div>
                      <h4 className="mb-3 flex items-center gap-2 text-lg font-normal text-gray-700">
                        <Plane className="h-5 w-5" /> Heenvlucht
                      </h4>

                      {outboundFlights.length > 0 ? (
                        <div className="space-y-4">
                          {outboundFlights.map((flight) => (
                            <div
                              key={flight.id}
                              className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm transition-colors hover:border-yellow-400"
                            >
                              <div className="mb-4 flex items-start justify-between">
                                <div className="flex items-center gap-3">
                                  <span className="text-base font-semibold text-gray-900">
                                    {flight.airline}
                                  </span>
                                  <span className="rounded-md border border-gray-200 bg-gray-100 px-2.5 py-1 text-sm font-medium text-gray-700">
                                    {flight.flight_number}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2">
                                  {flight.leg_order > 1 && (
                                    <span className="rounded-full border border-blue-100 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">
                                      Deel {flight.leg_order}
                                    </span>
                                  )}
                                  {/* DEZE KNOP OPENT DE MODAL */}
                                  <button
                                    onClick={() => setEditingFlight(flight)}
                                    className="rounded-lg p-1.5 text-gray-400 transition-colors hover:bg-yellow-50 hover:text-yellow-600"
                                    title="Vlucht wijzigen"
                                  >
                                    <Image
                                      src="/icons/Edit_icon.png"
                                      alt="Bewerken"
                                      width={20}
                                      height={20}
                                      className="h-5 w-5"
                                    />
                                  </button>
                                </div>
                              </div>

                              <div className="flex items-center justify-between">
                                <div className="min-w-0 flex-1">
                                  <div className="text-xl font-bold text-gray-900">
                                    {flight.departure_time?.slice(0, 5)}
                                  </div>
                                  <div
                                    className="mt-1 truncate text-sm text-gray-600"
                                    title={flight.departure_airport}
                                  >
                                    {flight.departure_airport}
                                  </div>
                                </div>

                                <div className="flex flex-col items-center justify-center px-4">
                                  <div className="flex items-center gap-1">
                                    <div className="h-2 w-2 rounded-full bg-gray-300"></div>
                                    <div className="h-[2px] w-12 bg-gray-300"></div>
                                    <Plane className="h-4 w-4 rotate-90 transform text-gray-400" />
                                    <div className="h-[2px] w-12 bg-gray-300"></div>
                                    <div className="h-2 w-2 rounded-full bg-yellow-400"></div>
                                  </div>
                                </div>

                                <div className="min-w-0 flex-1 text-right">
                                  <div className="text-xl font-bold text-gray-900">
                                    {flight.arrival_time?.slice(0, 5)}
                                  </div>
                                  <div
                                    className="mt-1 truncate text-sm text-gray-600"
                                    title={flight.arrival_airport}
                                  >
                                    {flight.arrival_airport}
                                  </div>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="rounded-xl border border-gray-200 bg-white p-6 text-center text-sm text-gray-500 italic shadow-sm">
                          Geen heenvlucht informatie beschikbaar
                        </div>
                      )}
                    </div>

                    {/* KOLOM 2: TERUGVLUCHT(EN) */}
                    <div>
                      <h4 className="mb-3 flex items-center gap-2 text-lg font-normal text-gray-700">
                        <Plane className="h-5 w-5 rotate-180 transform" /> Terugvlucht
                      </h4>

                      {returnFlights.length > 0 ? (
                        <div className="space-y-4">
                          {returnFlights.map((flight) => (
                            <div
                              key={flight.id}
                              className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm transition-colors hover:border-yellow-400"
                            >
                              <div className="mb-4 flex items-start justify-between">
                                <div className="flex items-center gap-3">
                                  <span className="text-base font-semibold text-gray-900">
                                    {flight.airline}
                                  </span>
                                  <span className="rounded-md border border-gray-200 bg-gray-100 px-2.5 py-1 text-sm font-medium text-gray-700">
                                    {flight.flight_number}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2">
                                  {flight.leg_order > 1 && (
                                    <span className="rounded-full border border-blue-100 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">
                                      Deel {flight.leg_order}
                                    </span>
                                  )}
                                  {/* DEZE KNOP OPENT DE MODAL */}
                                  <button
                                    onClick={() => setEditingFlight(flight)}
                                    className="rounded-lg p-1.5 text-gray-400 transition-colors hover:bg-yellow-50 hover:text-yellow-600"
                                    title="Vlucht wijzigen"
                                  >
                                    <Image
                                      src="/icons/Edit_icon.png"
                                      alt="Bewerken"
                                      width={20}
                                      height={20}
                                      className="h-5 w-5"
                                    />
                                  </button>
                                </div>
                              </div>

                              <div className="flex items-center justify-between">
                                <div className="min-w-0 flex-1">
                                  <div className="text-xl font-bold text-gray-900">
                                    {flight.departure_time?.slice(0, 5)}
                                  </div>
                                  <div
                                    className="mt-1 truncate text-sm text-gray-600"
                                    title={flight.departure_airport}
                                  >
                                    {flight.departure_airport}
                                  </div>
                                </div>

                                <div className="flex flex-col items-center justify-center px-4">
                                  <div className="flex items-center gap-1">
                                    <div className="h-2 w-2 rounded-full bg-gray-300"></div>
                                    <div className="h-[2px] w-12 bg-gray-300"></div>
                                    <Plane className="h-4 w-4 rotate-90 transform text-gray-400" />
                                    <div className="h-[2px] w-12 bg-gray-300"></div>
                                    <div className="h-2 w-2 rounded-full bg-yellow-400"></div>
                                  </div>
                                </div>

                                <div className="min-w-0 flex-1 text-right">
                                  <div className="text-xl font-bold text-gray-900">
                                    {flight.arrival_time?.slice(0, 5)}
                                  </div>
                                  <div
                                    className="mt-1 truncate text-sm text-gray-600"
                                    title={flight.arrival_airport}
                                  >
                                    {flight.arrival_airport}
                                  </div>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="rounded-xl border border-gray-200 bg-white p-6 text-center text-sm text-gray-500 italic shadow-sm">
                          Geen terugvlucht informatie beschikbaar
                        </div>
                      )}
                    </div>
                  </div>
                  {/* --- EINDE VLUCHT WEERGAVE --- */}
                </div>
              ) : (
                <p className="text-gray-500">Geen vluchtinformatie beschikbaar</p>
              )}
            </div>

            {/* Verblijf Section */}
            <div className="rounded-lg bg-white p-6 shadow">
              <div className="mb-6 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <SectionTitle
                    title="Verblijf"
                    className="mb-0 border-b-2 border-yellow-400 pb-2"
                  />
                  {editingSection !== 'verblijf' &&
                    editingSection !== 'trip-basic' &&
                    trip?.status !== 'gearchiveerd' && (
                      <EditButton onClick={() => handleEditClick('verblijf')} />
                    )}
                </div>
                {(editingSection === 'verblijf' || editingSection === 'trip-basic') && (
                  <div className="flex items-center space-x-2">
                    <button
                      onClick={handleCancelEdit}
                      className="rounded border border-yellow-400 bg-white px-4 py-2 text-yellow-400 hover:bg-yellow-50"
                    >
                      Annuleren
                    </button>
                    <button
                      onClick={handleSaveEdit}
                      className="rounded bg-yellow-400 px-4 py-2 text-white hover:bg-yellow-500"
                    >
                      Opslaan
                    </button>
                  </div>
                )}
              </div>

              {(() => {
                // Use editData.accommodations if in edit mode and available, otherwise use trip.accommodations
                const accommodationsToDisplay =
                  (editingSection === 'trip-basic' || editingSection === 'verblijf') &&
                  editData.accommodations
                    ? editData.accommodations.filter(
                        (acc: AccommodationDisplay) => !deletedAccommodationIds.includes(acc.id),
                      )
                    : trip?.accommodations || [];

                // Show accommodations even if empty when in edit mode and aantal_steden > 0
                const shouldShowAccommodations =
                  accommodationsToDisplay.length > 0 ||
                  ((editingSection === 'trip-basic' || editingSection === 'verblijf') &&
                    (editData.aantal_steden || trip?.aantal_steden || 0) > 0);

                return shouldShowAccommodations ? (
                  <div className="space-y-6">
                    {accommodationsToDisplay.map(
                      (accommodation: AccommodationDisplay, index: number) => (
                        <div
                          key={accommodation.id}
                          className="rounded-lg border border-gray-200 p-4"
                        >
                          <SectionTitle title={`Stad ${index + 1}`} className="mb-4" />
                          <div className="grid grid-cols-[minmax(200px,400px)_auto_1fr] gap-y-6">
                            <div className="max-w-[400px] space-y-6">
                              <div>
                                <p className="text-lg font-bold text-gray-900">Stad</p>
                                {editingSection === 'verblijf' ||
                                editingSection === 'trip-basic' ? (
                                  <select
                                    value={
                                      editData.accommodations?.[index]?.city || accommodation.city
                                    }
                                    onChange={(e) => {
                                      const newAccommodations = [...editData.accommodations];
                                      newAccommodations[index] = {
                                        ...newAccommodations[index],
                                        city: e.target.value,
                                      };
                                      setEditData({
                                        ...editData,
                                        accommodations: newAccommodations,
                                      });
                                    }}
                                    className="h-9 w-full rounded border border-gray-300 bg-white px-2 py-1 text-lg text-gray-900"
                                  >
                                    {cities.map((city) => (
                                      <option key={city.value} value={city.value}>
                                        {city.label}
                                      </option>
                                    ))}
                                  </select>
                                ) : (
                                  <p className="text-lg text-gray-900">{accommodation.city}</p>
                                )}
                              </div>
                              <div>
                                <p className="text-lg font-bold text-gray-900">Check-in</p>
                                {editingSection === 'verblijf' ||
                                editingSection === 'trip-basic' ? (
                                  <div className="grid grid-cols-2 gap-2">
                                    <input
                                      type="date"
                                      value={
                                        editData.accommodations?.[index]?.check_in_date ||
                                        accommodation.check_in_date
                                      }
                                      onChange={(e) => {
                                        const newAccommodations = [...editData.accommodations];
                                        newAccommodations[index] = {
                                          ...newAccommodations[index],
                                          check_in_date: e.target.value,
                                        };
                                        setEditData({
                                          ...editData,
                                          accommodations: newAccommodations,
                                        });
                                      }}
                                      className="h-9 w-full rounded border border-gray-300 bg-white px-2 py-1 text-lg text-gray-900"
                                    />
                                    <input
                                      type="time"
                                      value={
                                        editData.accommodations?.[index]?.check_in_time ||
                                        accommodation.check_in_time ||
                                        ''
                                      }
                                      onChange={(e) => {
                                        const newAccommodations = [...editData.accommodations];
                                        newAccommodations[index] = {
                                          ...newAccommodations[index],
                                          check_in_time: e.target.value,
                                        };
                                        setEditData({
                                          ...editData,
                                          accommodations: newAccommodations,
                                        });
                                      }}
                                      className="h-9 w-full rounded border border-gray-300 bg-white px-2 py-1 text-lg text-gray-900"
                                    />
                                  </div>
                                ) : (
                                  <p className="text-lg text-gray-900">
                                    {formatDate(accommodation.check_in_date)}
                                    {accommodation.check_in_time &&
                                      ` ${accommodation.check_in_time.substring(0, 5)}`}
                                  </p>
                                )}
                              </div>
                            </div>

                            {/* Spacer tussen kolom 1 en 2 (zelfde als Vlucht sectie) */}
                            <div className="w-27"></div>

                            {/* Kolom 2: Hotel, Check-out */}
                            <div className="space-y-6">
                              <div>
                                <p className="text-lg font-bold text-gray-900">Hotel</p>
                                {editingSection === 'verblijf' ||
                                editingSection === 'trip-basic' ? (
                                  <select
                                    value={
                                      editData.accommodations?.[index]?.hotel_name ||
                                      accommodation.hotel_name
                                    }
                                    onChange={(e) => {
                                      const newAccommodations = [...editData.accommodations];
                                      newAccommodations[index] = {
                                        ...newAccommodations[index],
                                        hotel_name: e.target.value,
                                      };
                                      setEditData({
                                        ...editData,
                                        accommodations: newAccommodations,
                                      });
                                    }}
                                    className="h-9 w-full rounded border border-gray-300 bg-white px-2 py-1 text-lg text-gray-900"
                                  >
                                    <option value="">Selecteer hotel</option>
                                    {getHotelsForCity(
                                      editData.accommodations?.[index]?.city || accommodation.city,
                                    ).map((hotel: HotelOption) => (
                                      <option key={hotel.value} value={hotel.value}>
                                        {hotel.label}
                                      </option>
                                    ))}
                                  </select>
                                ) : (
                                  <p className="text-lg text-gray-900">
                                    {accommodation.hotel_name}
                                  </p>
                                )}
                              </div>
                              <div>
                                <p className="text-lg font-bold text-gray-900">Check-out</p>
                                {editingSection === 'verblijf' ||
                                editingSection === 'trip-basic' ? (
                                  <div className="grid grid-cols-2 gap-2">
                                    <input
                                      type="date"
                                      value={
                                        editData.accommodations?.[index]?.check_out_date ||
                                        accommodation.check_out_date
                                      }
                                      onChange={(e) => {
                                        const newAccommodations = [...editData.accommodations];
                                        newAccommodations[index] = {
                                          ...newAccommodations[index],
                                          check_out_date: e.target.value,
                                        };
                                        setEditData({
                                          ...editData,
                                          accommodations: newAccommodations,
                                        });
                                      }}
                                      className="h-9 w-full rounded border border-gray-300 bg-white px-2 py-1 text-lg text-gray-900"
                                    />
                                    <input
                                      type="time"
                                      value={
                                        editData.accommodations?.[index]?.check_out_time ||
                                        accommodation.check_out_time ||
                                        ''
                                      }
                                      onChange={(e) => {
                                        const newAccommodations = [...editData.accommodations];
                                        newAccommodations[index] = {
                                          ...newAccommodations[index],
                                          check_out_time: e.target.value,
                                        };
                                        setEditData({
                                          ...editData,
                                          accommodations: newAccommodations,
                                        });
                                      }}
                                      className="h-9 w-full rounded border border-gray-300 bg-white px-2 py-1 text-lg text-gray-900"
                                    />
                                  </div>
                                ) : (
                                  <p className="text-lg text-gray-900">
                                    {formatDate(accommodation.check_out_date)}
                                    {accommodation.check_out_time &&
                                      ` ${accommodation.check_out_time.substring(0, 5)}`}
                                  </p>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      ),
                    )}
                  </div>
                ) : (
                  <p className="text-gray-500">Geen verblijfinformatie beschikbaar</p>
                );
              })()}
            </div>

            {/* Transport Section */}
            <div className="rounded-lg bg-white p-6 shadow">
              <div className="mb-6 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <SectionTitle
                    title="Transport"
                    className="mb-0 border-b-2 border-yellow-400 pb-2"
                  />
                  {editingSection !== 'transport' && trip?.status !== 'gearchiveerd' && (
                    <EditButton onClick={() => handleEditClick('transport')} />
                  )}
                </div>
                {editingSection === 'transport' && (
                  <div className="flex items-center space-x-2">
                    <button
                      onClick={handleCancelEdit}
                      className="rounded border border-yellow-400 bg-white px-4 py-2 text-yellow-400 hover:bg-yellow-50"
                    >
                      Annuleren
                    </button>
                    <button
                      onClick={handleSaveEdit}
                      className="rounded bg-yellow-400 px-4 py-2 text-white hover:bg-yellow-500"
                    >
                      Opslaan
                    </button>
                  </div>
                )}
              </div>

              {trip.transport.length > 0 ? (
                <div className="space-y-4">
                  {trip.transport.map((transport, index) => (
                    <div key={transport.id} className="rounded-lg border border-gray-200 p-4">
                      <div className="grid grid-cols-[minmax(200px,400px)_auto_1fr_auto_1fr] gap-y-6">
                        {/* Kolom 1: Route */}
                        <div className="max-w-[400px] space-y-6">
                          <div>
                            <p className="text-lg font-bold text-gray-900">Route</p>
                            {editingSection === 'transport' ? (
                              <input
                                type="text"
                                value={
                                  editData.transport?.[index]?.route_name || transport.route_name
                                }
                                onChange={(e) => {
                                  const newTransport = [...editData.transport];
                                  newTransport[index] = {
                                    ...newTransport[index],
                                    route_name: e.target.value,
                                  };
                                  setEditData({ ...editData, transport: newTransport });
                                }}
                                className="h-9 w-full rounded border border-gray-300 bg-white px-2 py-1 text-lg text-gray-900"
                              />
                            ) : (
                              <p className="text-lg text-gray-900">{transport.route_name}</p>
                            )}
                          </div>
                        </div>

                        {/* Spacer tussen kolom 1 en 2 (zelfde als Vlucht en Verblijf secties) */}
                        <div className="w-27"></div>

                        {/* Kolom 2: Transporttype */}
                        <div className="space-y-6">
                          <div>
                            <p className="text-lg font-bold text-gray-900">Transporttype</p>
                            {editingSection === 'transport' ? (
                              <select
                                value={
                                  editData.transport?.[index]?.transport_type ||
                                  transport.transport_type ||
                                  ''
                                }
                                onChange={(e) => {
                                  const newTransport = [...editData.transport];
                                  newTransport[index] = {
                                    ...newTransport[index],
                                    transport_type: e.target.value,
                                  };
                                  setEditData({ ...editData, transport: newTransport });
                                }}
                                className="h-9 w-full rounded border border-gray-300 bg-white px-2 py-1 text-lg text-gray-900"
                              >
                                <option value="">Selecteer transporttype</option>
                                <option value="Bus">Bus</option>
                                <option value="Trein">Trein</option>
                                <option value="Taxi">Taxi</option>
                                <option value="Privé auto">Privé auto</option>
                              </select>
                            ) : (
                              <p className="text-lg text-gray-900">{transport.transport_type}</p>
                            )}
                          </div>
                        </div>

                        {/* Spacer tussen kolom 2 en 3 (normale ruimte) */}
                        <div className="w-12"></div>

                        {/* Kolom 3: Datum & Tijd */}
                        <div className="space-y-6">
                          <div>
                            <p className="text-lg font-bold text-gray-900">Datum & Tijd</p>
                            {editingSection === 'transport' ? (
                              <div className="flex space-x-2">
                                <input
                                  type="date"
                                  value={
                                    editData.transport?.[index]?.transport_date ||
                                    transport.transport_date
                                  }
                                  onChange={(e) => {
                                    const newTransport = [...editData.transport];
                                    newTransport[index] = {
                                      ...newTransport[index],
                                      transport_date: e.target.value,
                                    };
                                    setEditData({ ...editData, transport: newTransport });
                                  }}
                                  className="h-9 flex-1 rounded border border-gray-300 bg-white px-2 py-1 text-lg text-gray-900"
                                />
                                <input
                                  type="time"
                                  value={
                                    editData.transport?.[index]?.transport_time ||
                                    transport.transport_time
                                  }
                                  onChange={(e) => {
                                    const newTransport = [...editData.transport];
                                    newTransport[index] = {
                                      ...newTransport[index],
                                      transport_time: e.target.value,
                                    };
                                    setEditData({ ...editData, transport: newTransport });
                                  }}
                                  className="h-9 flex-1 rounded border border-gray-300 bg-white px-2 py-1 text-lg text-gray-900"
                                />
                              </div>
                            ) : (
                              <p className="text-lg text-gray-900">
                                {formatDate(transport.transport_date)} -{' '}
                                {formatTime(transport.transport_time)}
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-gray-500">Geen transportinformatie beschikbaar</p>
              )}
            </div>

            {/* Pelgrims Section */}
            <div className="rounded-lg bg-white p-6 shadow">
              <div className="mb-6 flex items-center justify-between">
                <div className="flex items-center">
                  <SectionTitle
                    title={`Pelgrims ${(() => {
                      const filteredPilgrims = getFilteredPilgrims();
                      const totalPilgrims = trip?.pilgrims?.length || 0;
                      if (searchQuery && filteredPilgrims.length !== totalPilgrims) {
                        return `(${filteredPilgrims.length} van ${totalPilgrims})`;
                      }
                      return totalPilgrims > 0 ? `(${totalPilgrims})` : '';
                    })()}`}
                    className="mb-0"
                  />
                </div>
                <div className="flex items-center space-x-4">
                  <div className="relative">
                    <input
                      type="text"
                      placeholder="Zoeken"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="rounded-lg border border-gray-300 py-2 pr-3 pl-10 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                    />
                    <svg
                      className="absolute top-2.5 left-3 h-5 w-5 text-gray-400"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                      />
                    </svg>
                  </div>
                  {trip?.status !== 'gearchiveerd' && (
                    <button
                      onClick={handleAddPilgrimClick}
                      className="rounded-lg bg-yellow-400 px-4 py-2 text-gray-800 transition-colors hover:bg-yellow-500"
                    >
                      Toevoegen
                    </button>
                  )}
                </div>
              </div>

              {trip?.pilgrims && trip.pilgrims.length > 0 && (
                <>
                  {getFilteredPilgrims().length > 0 ? (
                    <>
                      {(() => {
                        const columns: Column<Pilgrim>[] = [
                          {
                            header: 'Voornaam',
                            accessor: 'voornaam',
                            sortable: true,
                            field: 'voornaam',
                          },
                          {
                            header: 'Achternaam',
                            accessor: 'achternaam',
                            sortable: true,
                            field: 'achternaam',
                          },
                          {
                            header: 'Groep',
                            render: (pilgrim) => (
                              <span className="text-gray-800">
                                {(pilgrim as Pilgrim & { group_name?: string }).group_name || '-'}
                              </span>
                            ),
                            sortable: true,
                            field: 'group_name',
                          },
                          {
                            header: '',
                            render: (pilgrim) =>
                              trip?.status !== 'gearchiveerd' ? (
                                <div className="flex items-center justify-center">
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleRemovePilgrimClick(
                                        pilgrim.id,
                                        `${pilgrim.voornaam} ${pilgrim.achternaam}`,
                                      );
                                    }}
                                    disabled={removingPilgrim === pilgrim.id}
                                    className="rounded-lg border border-red-500 px-4 py-1.5 text-base text-red-500 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                                  >
                                    {removingPilgrim === pilgrim.id
                                      ? 'Verwijderen...'
                                      : 'Verwijder'}
                                  </button>
                                </div>
                              ) : null,
                          },
                        ];

                        return (
                          <>
                            <DashboardTable
                              columns={columns}
                              data={getCurrentPagePilgrims()}
                              onRowClick={(pilgrim) => {
                                window.location.href = `/dashboard/organisator/pelgrims/${pilgrim.id}`;
                              }}
                              onSort={(field) => {
                                if (
                                  field === 'voornaam' ||
                                  field === 'achternaam' ||
                                  field === 'group_name'
                                ) {
                                  handleSort(field as 'voornaam' | 'achternaam' | 'group_name');
                                }
                              }}
                              sortField={sortField}
                              sortDirection={sortDirection}
                            />

                            {/* Pagination */}
                            {getTotalPages() > 1 && (
                              <div className="mt-6 flex items-center justify-center space-x-2">
                                {/* Previous button */}
                                <button
                                  onClick={handlePreviousPage}
                                  disabled={currentPage === 1}
                                  className="rounded-md border border-gray-300 bg-white px-3 py-2 text-lg font-medium text-gray-500 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                  Vorige
                                </button>

                                {/* Page numbers */}
                                {Array.from({ length: getTotalPages() }, (_, i) => i + 1).map(
                                  (page) => (
                                    <button
                                      key={page}
                                      onClick={() => handlePageChange(page)}
                                      className={`rounded-md px-3 py-2 text-lg font-medium ${
                                        currentPage === page
                                          ? 'bg-yellow-400 text-gray-800'
                                          : 'border border-gray-300 bg-white text-gray-500 hover:bg-gray-50'
                                      }`}
                                    >
                                      {page}
                                    </button>
                                  ),
                                )}

                                {/* Next button */}
                                <button
                                  onClick={handleNextPage}
                                  disabled={currentPage === getTotalPages()}
                                  className="rounded-md border border-gray-300 bg-white px-3 py-2 text-lg font-medium text-gray-500 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                  Volgende
                                </button>
                              </div>
                            )}
                          </>
                        );
                      })()}
                    </>
                  ) : (
                    <p className="py-8 text-center text-gray-500">
                      Geen pelgrims gevonden die overeenkomen met je zoekopdracht.
                    </p>
                  )}
                </>
              )}
              {(!trip?.pilgrims || trip.pilgrims.length === 0) && (
                <p className="text-gray-500">
                  Er zijn nog geen pelgrims gekoppeld aan deze reis. Importeer pelgrims, zodat deze
                  automatisch aan een groep worden toegevoegd.
                </p>
              )}
            </div>

            {/* Groepen Section */}
            <div className="rounded-lg bg-white p-6 shadow">
              <div className="mb-6 flex items-center justify-between">
                <div className="flex items-center">
                  <SectionTitle title="Groepen" className="mb-0" />
                </div>
                {trip?.status !== 'gearchiveerd' && (
                  <div className="flex items-center space-x-4">
                    <button
                      onClick={handleCreateGroup}
                      disabled={creatingGroup}
                      className="rounded-lg bg-yellow-400 px-4 py-2 text-gray-800 transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {creatingGroup ? 'Aanmaken...' : 'Toevoegen'}
                    </button>
                    <button
                      onClick={handleRefreshGroupsClick}
                      disabled={refreshingGroups}
                      className="p-2 text-gray-400 hover:text-gray-600 disabled:cursor-not-allowed disabled:opacity-50"
                      title="Groepen opnieuw indelen"
                    >
                      <svg
                        className="h-[25px] w-[25px]"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                        />
                      </svg>
                    </button>
                  </div>
                )}
              </div>

              {trip?.groups && trip.groups.length > 0 ? (
                <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
                  {trip.groups.map((group) => (
                    <div
                      key={group.id}
                      className="flex flex-col justify-between rounded-lg border border-gray-200 p-6"
                    >
                      <div>
                        <SectionTitle title={group.group_name} className="mb-2" />
                        <div className="mb-4 space-y-1 text-lg text-gray-600">
                          <p>
                            {group.guide
                              ? `${group.guide.voornaam} ${group.guide.achternaam}`
                              : 'Geen begeleider toegewezen'}
                          </p>
                          <p>{group.pilgrim_count || 0} pelgrims</p>
                        </div>
                      </div>
                      <div className="flex justify-center">
                        <button
                          onClick={() =>
                            router.push(
                              `/dashboard/organisator/reizen/${trip.id}/groepen/${group.id}`,
                            )
                          }
                          className="w-3/5 rounded-lg bg-yellow-400 px-4 py-2 text-gray-800 transition-colors hover:bg-yellow-500"
                        >
                          Bekijken
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-gray-500">
                  Er zijn nog geen groepen aangemaakt. Groepen worden automatisch aangemaakt wanneer
                  pelgrims worden geïmporteerd.
                </p>
              )}
            </div>

            {/* Kamerindeling Section */}
            <div className="rounded-lg bg-white p-6 shadow">
              <div className="mb-6">
                <SectionTitle title="Kamerindeling" className="mb-6" />
              </div>

              <div className="grid grid-cols-2 gap-6">
                {trip.accommodations.map((accommodation) => (
                  <div key={accommodation.id} className="rounded-lg border border-gray-200 p-4">
                    <SectionTitle title={accommodation.city} className="mb-4" />
                    <div className="grid grid-cols-1 gap-4">
                      <div>
                        <p className="text-lg font-bold text-gray-900">Hotel</p>
                        <p className="text-lg text-gray-900">{accommodation.hotel_name}</p>
                      </div>
                      <div>
                        <p className="text-lg font-bold text-gray-900">Kamerbeschikbaarheid</p>
                        <p className="text-lg text-gray-900">
                          {accommodationData[accommodation.id]?.roomTypeCounts?.length > 0
                            ? 'Ingevoerd'
                            : 'Niet ingevoerd'}
                        </p>
                      </div>
                      <div>
                        <p className="text-lg font-bold text-gray-900">Kamerindeling</p>
                        <p className="text-lg text-gray-900">
                          {(() => {
                            const roomTypeCounts =
                              accommodationData[accommodation.id]?.roomTypeCounts?.length || 0;
                            const roomAssignments =
                              accommodationData[accommodation.id]?.roomAssignments?.length || 0;

                            // Kamerindeling is alleen ingevoerd als er kamers zijn EN er assignments zijn
                            if (roomTypeCounts > 0 && roomAssignments > 0) {
                              return 'Ingevoerd';
                            } else if (roomTypeCounts > 0) {
                              return 'Niet ingevoerd';
                            } else {
                              return 'Niet ingevoerd';
                            }
                          })()}
                        </p>
                      </div>
                      <div className="mt-4 flex justify-center">
                        <button
                          onClick={() => handleRoomManagementClick(accommodation.id)}
                          className="w-3/5 rounded-lg bg-yellow-400 px-4 py-2 text-gray-800 transition-colors hover:bg-yellow-500"
                        >
                          Bekijken
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Reisschema Section */}
            <div className="rounded-lg bg-white p-6 shadow">
              <div className="mb-6 flex items-center justify-between">
                <div className="flex items-center">
                  <SectionTitle title="Reisschema" className="mb-0" />
                </div>
                <div className="flex items-center space-x-3">
                  {scheduleData &&
                    scheduleData.entries?.length > 0 &&
                    trip?.status !== 'gearchiveerd' && (
                      <button
                        onClick={handleRefreshSchedule}
                        disabled={loadingSchedule}
                        className="p-2 text-gray-400 hover:text-gray-600 disabled:cursor-not-allowed disabled:opacity-50"
                        title="Reisschema bijwerken met laatste trip gegevens"
                      >
                        {loadingSchedule ? (
                          <div className="h-[25px] w-[25px] animate-spin rounded-full border-b-2 border-gray-400"></div>
                        ) : (
                          <svg
                            className="h-[25px] w-[25px]"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                            />
                          </svg>
                        )}
                      </button>
                    )}
                  {(!scheduleData || scheduleData.entries?.length === 0) &&
                    trip?.status !== 'gearchiveerd' && (
                      <button
                        onClick={handleCreateSchedule}
                        disabled={loadingSchedule}
                        className="flex items-center rounded-lg bg-yellow-400 px-4 py-2 text-gray-800 transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {loadingSchedule ? (
                          <>
                            <div className="mr-2 h-4 w-4 animate-spin rounded-full border-b-2 border-gray-800"></div>
                            Schema aanmaken...
                          </>
                        ) : (
                          'Schema aanmaken'
                        )}
                      </button>
                    )}
                </div>
              </div>
              {scheduleData && scheduleData.entries?.length > 0 ? (
                <TripSchedule
                  key={scheduleRefreshKey}
                  tripId={tripId}
                  startDate={trip?.startdatum || ''}
                  endDate={trip?.einddatum || ''}
                  tripStatus={trip?.status}
                />
              ) : (
                <p className="text-gray-500">Geen reisschema beschikbaar</p>
              )}
            </div>
          </div>
        )}

        {activeTab === 'statistieken' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Left Column */}
            <div className="space-y-6">
              {/* Boekingen & Omzet */}
              <div className="flex h-[450px] flex-col rounded-lg bg-white p-6 shadow">
                <SectionTitle title="Boekingen & Omzet" className="mb-6" />

                {loadingBookings ? (
                  <div className="flex flex-1 items-center justify-center">
                    <div className="flex items-center justify-center">
                      <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-yellow-400"></div>
                      <span className="ml-2 text-gray-600">Laden...</span>
                    </div>
                  </div>
                ) : (
                  <>
                    {/* Key Metrics */}
                    <div className="mb-6 grid grid-cols-3 gap-4">
                      <div className="text-center">
                        <div className="text-3xl font-bold text-yellow-400">
                          {bookingStats.totalBookings}
                        </div>
                        <div className="text-lg text-gray-600">Aantal boekingen</div>
                      </div>
                      <div className="text-center">
                        <div className="text-3xl font-bold text-yellow-400">
                          {bookingStats.totalPilgrims}
                        </div>
                        <div className="text-lg text-gray-600">Aantal pelgrims</div>
                      </div>
                      <div className="text-center">
                        <div className="text-3xl font-bold text-yellow-400">
                          {formatCurrency(bookingStats.totalRevenue)}
                        </div>
                        <div className="text-lg text-gray-600">Totale omzet</div>
                      </div>
                    </div>

                    {/* Recent Bookings */}
                    <div className="flex-1">
                      {bookings.length > 0 ? (
                        (() => {
                          const columns: Column<Booking>[] = [
                            {
                              header: 'Boekingsnr',
                              render: (booking) => (
                                <span className="font-medium text-gray-900">
                                  {booking.booking_number}
                                </span>
                              ),
                            },
                            {
                              header: 'Datum',
                              render: (booking) => (
                                <span className="text-base text-gray-600">
                                  {formatDate(booking.created_at)}
                                </span>
                              ),
                            },
                            {
                              header: 'Bedrag',
                              render: (booking) => (
                                <span className="font-medium text-gray-900">
                                  {formatCurrency(booking.total_amount)}
                                </span>
                              ),
                            },
                            {
                              header: 'Status',
                              render: (booking) => {
                                const status = booking.booking_status as string;
                                if (status === 'confirmed') {
                                  return <span className="text-base text-gray-900">Bevestigd</span>;
                                } else if (status === 'cancelled' || status === 'geannuleerd') {
                                  return (
                                    <span className="text-base text-gray-900">Geannuleerd</span>
                                  );
                                } else if (status === 'pending') {
                                  return (
                                    <span className="text-base font-medium text-orange-600">
                                      In behandeling
                                    </span>
                                  );
                                }
                                return <span className="text-base text-gray-900">{status}</span>;
                              },
                            },
                          ];

                          return (
                            <DashboardTable
                              columns={columns}
                              data={bookings}
                              onRowClick={(booking) => {
                                router.push(`/dashboard/organisator/boekingen/${booking.id}`);
                              }}
                              showActionColumn={true}
                            />
                          );
                        })()
                      ) : (
                        <div className="py-8 text-center">
                          <p className="text-gray-500">Geen boekingen gevonden</p>
                        </div>
                      )}
                    </div>

                    <div className="mt-4">
                      <button
                        onClick={() =>
                          router.push(`/dashboard/organisator/boekingen/overzicht?tripId=${tripId}`)
                        }
                        className="text-lg font-medium text-yellow-400 hover:text-yellow-500"
                      >
                        Bekijk alle boekingen
                      </button>
                    </div>
                  </>
                )}
              </div>

              {/* Medische en bijzondere behoeften */}
              <div className="flex h-[450px] flex-col rounded-lg bg-white p-6 shadow">
                <SectionTitle title="Medische en bijzondere behoeften" className="mb-6" />

                <div className="flex flex-1 items-center justify-center">
                  {loadingMedicalNeeds && (
                    <div className="flex items-center justify-center">
                      <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-yellow-400"></div>
                      <span className="ml-2 text-gray-600">Laden...</span>
                    </div>
                  )}
                  {!loadingMedicalNeeds && !medicalNeedsData && (
                    <div className="text-lg text-gray-400">Geen medische gegevens beschikbaar</div>
                  )}
                  {!loadingMedicalNeeds && medicalNeedsData && (
                    <div className="grid w-full grid-cols-2 gap-8">
                      {/* Medische aandoeningen */}
                      <div className="flex flex-col items-center">
                        <div className="mb-2 text-2xl font-bold text-yellow-400">
                          {medicalNeedsData.medicalConditions.length}
                        </div>
                        <div className="mb-4 text-lg text-gray-600">Medische aandoeningen</div>

                        {medicalNeedsData.medicalConditions.length > 0 ? (
                          <div className="w-full">
                            <PieChart
                              data={[
                                ...medicalNeedsData.medicalConditions.map(
                                  (condition: MedicalConditionDisplay, index: number) => {
                                    // Zachte, warme kleuren die passen bij de gele huisstijl
                                    const colors = [
                                      '#f59e0b', // Amber-500
                                      '#d97706', // Amber-600
                                      '#b45309', // Amber-700
                                      '#92400e', // Amber-800
                                      '#fbbf24', // Amber-400
                                      '#f59e0b', // Amber-500 (fallback)
                                    ];
                                    return {
                                      label: condition.condition,
                                      value: condition.count,
                                      color: colors[index % colors.length],
                                    };
                                  },
                                ),
                                {
                                  label: 'Geen medische aandoeningen',
                                  value:
                                    medicalNeedsData.totalPilgrims -
                                    medicalNeedsData.medicalConditions.reduce(
                                      (sum: number, condition: MedicalConditionDisplay) =>
                                        sum + condition.count,
                                      0,
                                    ),
                                  color: '#e5e7eb', // Gray-200 - grijs zoals "Geen rolstoel"
                                },
                              ]}
                              size={150}
                              showLegend={true}
                              hideFromLegend={['Geen medische aandoeningen']}
                            />
                          </div>
                        ) : (
                          <div className="text-lg text-gray-400">Geen medische aandoeningen</div>
                        )}
                      </div>

                      {/* Mobiliteitsbehoeften */}
                      <div className="flex flex-col items-center border-l border-gray-200 pl-8">
                        <div className="mb-2 text-2xl font-bold text-yellow-400">
                          {medicalNeedsData.mobilityNeeds.rolstoel}
                        </div>
                        <div className="mb-4 text-lg text-gray-600">Rolstoelgebruikers</div>

                        {medicalNeedsData.mobilityNeeds.rolstoel > 0 ? (
                          <div className="w-full">
                            <PieChart
                              data={[
                                {
                                  label: 'Rolstoel',
                                  value: medicalNeedsData.mobilityNeeds.rolstoel,
                                  color: '#f59e0b',
                                },
                                {
                                  label: 'Geen rolstoel',
                                  value:
                                    medicalNeedsData.totalPilgrims -
                                    medicalNeedsData.mobilityNeeds.rolstoel,
                                  color: '#e5e7eb',
                                },
                              ]}
                              size={150}
                              showLegend={true}
                              hideFromLegend={['Geen rolstoel']}
                            />
                          </div>
                        ) : (
                          <div className="text-lg text-gray-400">Geen rolstoelgebruikers</div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Right Column */}
            <div className="space-y-6">
              {/* Kamerbezetting */}
              <div className="flex h-[450px] flex-col rounded-lg bg-white p-6 shadow">
                <SectionTitle title="Kamerbezetting" className="mb-6" />

                <div className="flex flex-1 flex-col px-8">
                  {/* Accommodation Selector */}
                  {roomOccupancyData && roomOccupancyData.accommodations.length > 1 && (
                    <div className="mb-4">
                      <div className="flex space-x-2">
                        {roomOccupancyData.accommodations.map(
                          (accommodation: RoomOccupancyAccommodation) => (
                            <button
                              key={accommodation.id}
                              onClick={() => setSelectedAccommodationId(accommodation.id)}
                              className={`border-b-2 px-3 py-1 text-lg transition-colors ${
                                selectedAccommodationId === accommodation.id
                                  ? 'border-yellow-400 font-bold text-gray-800'
                                  : 'border-transparent text-gray-600 hover:text-gray-800'
                              }`}
                            >
                              {accommodation.city} - {accommodation.hotel_name}
                            </button>
                          ),
                        )}
                      </div>
                    </div>
                  )}

                  {loadingRoomOccupancy && (
                    <div className="flex flex-1 items-center justify-center">
                      <div className="text-gray-500">Laden...</div>
                    </div>
                  )}
                  {!loadingRoomOccupancy && !(roomOccupancyData && selectedAccommodationId) && (
                    <div className="flex flex-1 items-center justify-center">
                      <div className="text-gray-500">Geen kamergegevens beschikbaar</div>
                    </div>
                  )}
                  {!loadingRoomOccupancy &&
                    roomOccupancyData &&
                    selectedAccommodationId &&
                    (() => {
                      const selectedAccommodation = roomOccupancyData.accommodations.find(
                        (acc: RoomOccupancyAccommodation) => acc.id === selectedAccommodationId,
                      );

                      if (!selectedAccommodation) {
                        return (
                          <div className="flex flex-1 items-center justify-center">
                            <div className="text-gray-500">Geen accommodatie geselecteerd</div>
                          </div>
                        );
                      }

                      return (
                        <>
                          {/* Header with occupancy */}
                          <div className="mb-6 text-center">
                            <div className="text-4xl font-bold text-yellow-400">
                              {selectedAccommodation.total_occupied}/
                              {selectedAccommodation.total_rooms}
                            </div>
                            <div className="text-lg text-gray-600">Bezette kamers</div>
                          </div>

                          {/* Room Types */}
                          <div className="space-y-4">
                            {(() => {
                              // Calculate maximum rooms across all room types for consistent sizing
                              const maxRooms = Math.max(
                                ...selectedAccommodation.room_types.map(
                                  (roomType: RoomOccupancyRoomType) => roomType.rooms.length,
                                ),
                              );
                              const gap = 4; // px
                              const defaultSize = 16; // standaard blokgrootte (zoals in legenda)

                              // Bereken hoe breed de blokjes maximaal kunnen zijn
                              const maxPossibleWidth = `calc((100% - (${maxRooms - 1} * ${gap}px)) / ${maxRooms})`;

                              // Gebruik CSS min() om nooit groter te worden dan de standaardmaat
                              const blockWidth = `min(${defaultSize}px, ${maxPossibleWidth})`;

                              return selectedAccommodation.room_types.map(
                                (roomType: RoomOccupancyRoomType) => (
                                  <div key={roomType.room_type} className="w-full">
                                    <div className="flex items-center gap-2">
                                      <span className="w-24 text-lg font-medium text-gray-700">
                                        {roomType.room_type}
                                      </span>
                                      <div className="flex flex-1 items-center gap-[4px]">
                                        {roomType.rooms
                                          .sort(
                                            (
                                              roomA: RoomOccupancyRoom,
                                              roomB: RoomOccupancyRoom,
                                            ) => {
                                              // Sort by occupancy status: occupied first, then free
                                              // Within same status, sort by room number
                                              if (
                                                roomA.is_fully_occupied !== roomB.is_fully_occupied
                                              ) {
                                                return roomA.is_fully_occupied ? -1 : 1;
                                              }
                                              return roomA.room_number.localeCompare(
                                                roomB.room_number,
                                              );
                                            },
                                          )
                                          .map((room: RoomOccupancyRoom) => (
                                            <div
                                              key={room.id}
                                              className={`h-4 rounded ${
                                                room.is_fully_occupied
                                                  ? 'bg-yellow-400'
                                                  : 'bg-gray-300'
                                              }`}
                                              style={{
                                                width: blockWidth,
                                                height: '16px',
                                              }}
                                              title={`Kamer ${room.room_number}: ${room.current_occupancy}/${room.max_occupancy} bezet`}
                                            ></div>
                                          ))}
                                      </div>
                                    </div>
                                  </div>
                                ),
                              );
                            })()}
                          </div>

                          {/* Legend */}
                          <div className="mt-6 flex space-x-4">
                            <div className="flex items-center">
                              <div className="mr-2 h-4 w-4 rounded bg-gray-300"></div>
                              <span className="text-xs text-gray-600">- Vrij</span>
                            </div>
                            <div className="flex items-center">
                              <div className="mr-2 h-4 w-4 rounded bg-yellow-400"></div>
                              <span className="text-xs text-gray-600">- Bezet</span>
                            </div>
                          </div>
                        </>
                      );
                    })()}
                </div>
              </div>

              {/* Configuratie */}
              <div className="flex h-[450px] flex-col rounded-lg bg-white p-6 shadow">
                <SectionTitle title="Configuratie" className="mb-6" />

                <div className="flex-1 overflow-y-auto">
                  <div className="space-y-4">
                    {/* Reis-ID */}
                    <div
                      className="flex items-center justify-between pb-4"
                      style={{ borderBottom: '1px solid #c2c2c2' }}
                    >
                      <label className="text-lg font-medium text-gray-700">Reis-ID</label>
                      <span className="font-mono text-lg text-gray-900">{trip.reiscode}</span>
                    </div>

                    {/* Maximale groepsgrootte */}
                    <div
                      className="flex items-center justify-between pb-4"
                      style={{ borderBottom: '1px solid #c2c2c2' }}
                    >
                      <label className="text-lg font-medium text-gray-700">
                        Maximale groepsgrootte
                      </label>
                      <div className="flex items-center space-x-3">
                        <button
                          onClick={() => handleTripSettingChange('max_groepsgrootte', -1)}
                          className="flex h-8 w-8 items-center justify-center rounded-full bg-gray-200 text-gray-600 transition-colors hover:bg-gray-300"
                          disabled={saving}
                          style={{ pointerEvents: 'auto' }}
                        >
                          <svg
                            className="h-[40px] w-[40px]"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M20 12H4"
                            />
                          </svg>
                        </button>
                        <span className="min-w-[2rem] text-center text-lg font-semibold text-gray-800">
                          {trip.max_groepsgrootte || 15}
                        </span>
                        <button
                          onClick={() => handleTripSettingChange('max_groepsgrootte', 1)}
                          className="flex h-8 w-8 items-center justify-center rounded-full bg-gray-200 text-gray-600 transition-colors hover:bg-gray-300"
                          disabled={saving}
                          style={{ pointerEvents: 'auto' }}
                        >
                          <svg
                            className="h-[40px] w-[40px]"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M12 6v6m0 0v6m0-6h6m-6 0H6"
                            />
                          </svg>
                        </button>
                      </div>
                    </div>

                    {/* Reis publiceren op site */}
                    <div
                      className="flex items-center justify-between pb-4"
                      style={{ borderBottom: '1px solid #c2c2c2' }}
                    >
                      <label className="text-lg font-medium text-gray-700">
                        Reis publiceren op site
                      </label>
                      <button
                        onClick={() => handleTripToggleChange('reis_publiceren_op_site')}
                        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                          trip.reis_publiceren_op_site !== false ? 'bg-yellow-400' : 'bg-gray-200'
                        }`}
                        disabled={saving}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                            trip.reis_publiceren_op_site !== false
                              ? 'translate-x-6'
                              : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>

                    {/* Pushbericht bij wijziging in reisschema */}
                    <div
                      className="flex items-center justify-between pb-4"
                      style={{ borderBottom: '1px solid #c2c2c2' }}
                    >
                      <label className="text-lg font-medium text-gray-700">
                        Pushbericht bij wijziging in reisschema
                      </label>
                      <button
                        onClick={() => handleTripToggleChange('pushbericht_reisschema_wijziging')}
                        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                          trip.pushbericht_reisschema_wijziging !== false
                            ? 'bg-yellow-400'
                            : 'bg-gray-200'
                        }`}
                        disabled={saving}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                            trip.pushbericht_reisschema_wijziging !== false
                              ? 'translate-x-6'
                              : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>

                    {/* Toon reisschema vanaf */}
                    <div
                      className="flex items-center justify-between pb-4"
                      style={{ borderBottom: '1px solid #c2c2c2' }}
                    >
                      <label className="text-lg font-medium text-gray-700">
                        Toon reisschema vanaf (dagen voor vertrek)
                      </label>
                      <div className="flex items-center space-x-3">
                        <button
                          onClick={() =>
                            handleTripSettingChange('toon_reisschema_dagen_voor_vertrek', -1)
                          }
                          className="flex h-8 w-8 items-center justify-center rounded-full bg-gray-200 text-gray-600 transition-colors hover:bg-gray-300"
                          disabled={saving}
                        >
                          <svg
                            className="h-[40px] w-[40px]"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M20 12H4"
                            />
                          </svg>
                        </button>
                        <span className="min-w-[2rem] text-center text-lg font-semibold text-gray-800">
                          {trip.toon_reisschema_dagen_voor_vertrek || 7}
                        </span>
                        <button
                          onClick={() =>
                            handleTripSettingChange('toon_reisschema_dagen_voor_vertrek', 1)
                          }
                          className="flex h-8 w-8 items-center justify-center rounded-full bg-gray-200 text-gray-600 transition-colors hover:bg-gray-300"
                          disabled={saving}
                        >
                          <svg
                            className="h-[40px] w-[40px]"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M12 6v6m0 0v6m0-6h6m-6 0H6"
                            />
                          </svg>
                        </button>
                      </div>
                    </div>

                    {/* Stuur survey aantal dagen na reis */}
                    <div
                      className="flex items-center justify-between pb-4"
                      style={{ borderBottom: '1px solid #c2c2c2' }}
                    >
                      <label className="text-lg font-medium text-gray-700">
                        Stuur survey aantal dagen na reis
                      </label>
                      <div className="flex items-center space-x-3">
                        <button
                          onClick={() => handleTripSettingChange('stuur_survey_dagen_na_reis', -1)}
                          className="flex h-8 w-8 items-center justify-center rounded-full bg-gray-200 text-gray-600 transition-colors hover:bg-gray-300"
                          disabled={saving}
                        >
                          <svg
                            className="h-[40px] w-[40px]"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M20 12H4"
                            />
                          </svg>
                        </button>
                        <span className="min-w-[2rem] text-center text-lg font-semibold text-gray-800">
                          {trip.stuur_survey_dagen_na_reis || 1}
                        </span>
                        <button
                          onClick={() => handleTripSettingChange('stuur_survey_dagen_na_reis', 1)}
                          className="flex h-8 w-8 items-center justify-center rounded-full bg-gray-200 text-gray-600 transition-colors hover:bg-gray-300"
                          disabled={saving}
                        >
                          <svg
                            className="h-[40px] w-[40px]"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M12 6v6m0 0v6m0-6h6m-6 0H6"
                            />
                          </svg>
                        </button>
                      </div>
                    </div>

                    {/* Auto deactiveer pelgrims aantal dagen na reis */}
                    <div className="flex items-center justify-between">
                      <label className="text-lg font-medium text-gray-700">
                        Auto deactiveer pelgrims (dagen na reis)
                      </label>
                      <div className="flex items-center space-x-3">
                        <button
                          onClick={() =>
                            handleTripSettingChange('auto_deactiveer_pelgrims_dagen_na_reis', -1)
                          }
                          className="flex h-8 w-8 items-center justify-center rounded-full bg-gray-200 text-gray-600 transition-colors hover:bg-gray-300"
                          disabled={saving}
                        >
                          <svg
                            className="h-[40px] w-[40px]"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M20 12H4"
                            />
                          </svg>
                        </button>
                        <span className="min-w-[2rem] text-center text-lg font-semibold text-gray-800">
                          {trip.auto_deactiveer_pelgrims_dagen_na_reis ?? 14}
                        </span>
                        <button
                          onClick={() =>
                            handleTripSettingChange('auto_deactiveer_pelgrims_dagen_na_reis', 1)
                          }
                          className="flex h-8 w-8 items-center justify-center rounded-full bg-gray-200 text-gray-600 transition-colors hover:bg-gray-300"
                          disabled={saving}
                        >
                          <svg
                            className="h-[40px] w-[40px]"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M12 6v6m0 0v6m0-6h6m-6 0H6"
                            />
                          </svg>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'boekingen' && (
          <div className="space-y-6">
            {/* Success/Error Messages */}
            {bookingSettingsSuccess && (
              <div className="rounded-md border border-green-200 bg-green-50 p-4">
                <div className="text-green-700">{bookingSettingsSuccess}</div>
              </div>
            )}
            {bookingSettingsError && (
              <div className="rounded-md border border-red-200 bg-red-50 p-4">
                <div className="text-red-700">{bookingSettingsError}</div>
              </div>
            )}

            {bookingSettingsLoading ? (
              <div className="animate-pulse">
                <div className="mb-6 h-8 w-1/4 rounded bg-gray-200"></div>
                <div className="space-y-6">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="rounded-lg bg-white p-6 shadow">
                      <div className="mb-4 h-6 w-1/3 rounded bg-gray-200"></div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {/* Reis online boekbaar Toggle */}
                <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
                  <div className="mb-4 flex items-center justify-between">
                    <div className="flex items-center space-x-3">
                      <SectionTitle title="Reis online boekbaar" />
                      {editingBookingSection !== 'bookable' && (
                        <EditButton
                          onClick={() => {
                            setEditingBookingSection('bookable');
                            setBookingEditData({
                              enable_booking_url:
                                (bookingSettings?.trip_settings?.enable_booking_url as boolean) ||
                                false,
                              trip_is_bookable:
                                (bookingSettings?.trip_settings?.trip_is_bookable as boolean) ||
                                false,
                              is_sold_out:
                                (bookingSettings?.trip_settings?.is_sold_out as boolean) || false,
                            });
                          }}
                        />
                      )}
                    </div>
                    {editingBookingSection === 'bookable' && (
                      <div className="flex space-x-2">
                        <button
                          onClick={() => {
                            setEditingBookingSection(null);
                            setBookingEditData({});
                          }}
                          className="rounded border border-yellow-400 bg-white px-4 py-2 text-sm text-yellow-400 transition-colors hover:bg-yellow-50"
                        >
                          Annuleer
                        </button>
                        <button
                          onClick={saveBookingSettings}
                          disabled={bookingSettingsSaving}
                          className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:opacity-50"
                        >
                          {bookingSettingsSaving ? 'Opslaan...' : 'Opslaan'}
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <p className="font-bold text-gray-800">Reis online boekbaar</p>
                      {editingBookingSection === 'bookable' ? (
                        <label className="relative inline-flex cursor-pointer items-center">
                          <input
                            type="checkbox"
                            checked={bookingEditData.trip_is_bookable || false}
                            onChange={(e) =>
                              setBookingEditData({
                                ...bookingEditData,
                                trip_is_bookable: e.target.checked,
                                enable_booking_url: e.target.checked,
                              })
                            }
                            className="peer sr-only"
                          />
                          <div className="peer h-6 w-11 rounded-full bg-gray-200 peer-checked:bg-yellow-400 peer-focus:ring-4 peer-focus:ring-yellow-300 peer-focus:outline-none after:absolute after:top-[2px] after:left-[2px] after:h-5 after:w-5 after:rounded-full after:border after:border-gray-300 after:bg-white after:transition-all after:content-[''] peer-checked:after:translate-x-full peer-checked:after:border-white"></div>
                        </label>
                      ) : (
                        <div className="flex items-center">
                          <div
                            className={`h-6 w-11 rounded-full ${bookingSettings?.trip_settings?.trip_is_bookable ? 'bg-yellow-400' : 'bg-gray-200'}`}
                          >
                            <div
                              className={`mt-0.5 ml-0.5 h-5 w-5 rounded-full bg-white transition-transform ${bookingSettings?.trip_settings?.trip_is_bookable ? 'translate-x-5' : ''}`}
                            ></div>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Reis uitverkocht */}
                    <div className="flex items-center justify-between">
                      <p className="font-bold text-gray-800">Reis uitverkocht</p>
                      {editingBookingSection === 'bookable' ? (
                        <label className="relative inline-flex cursor-pointer items-center">
                          <input
                            type="checkbox"
                            checked={bookingEditData.is_sold_out || false}
                            onChange={(e) =>
                              setBookingEditData({
                                ...bookingEditData,
                                is_sold_out: e.target.checked,
                              })
                            }
                            className="peer sr-only"
                          />
                          <div className="peer h-6 w-11 rounded-full bg-gray-200 peer-checked:bg-yellow-400 peer-focus:ring-4 peer-focus:ring-yellow-300 peer-focus:outline-none after:absolute after:top-[2px] after:left-[2px] after:h-5 after:w-5 after:rounded-full after:border after:border-gray-300 after:bg-white after:transition-all after:content-[''] peer-checked:after:translate-x-full peer-checked:after:border-white"></div>
                        </label>
                      ) : (
                        <div className="flex items-center">
                          <div
                            className={`h-6 w-11 rounded-full ${bookingSettings?.trip_settings?.is_sold_out ? 'bg-yellow-400' : 'bg-gray-200'}`}
                          >
                            <div
                              className={`mt-0.5 ml-0.5 h-5 w-5 rounded-full bg-white transition-transform ${bookingSettings?.trip_settings?.is_sold_out ? 'translate-x-5' : ''}`}
                            ></div>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Boekings-URL */}
                    {organisationSlug && trip?.slug && (
                      <div className="flex items-center justify-between border-t border-gray-200 pt-2">
                        <p className="font-bold text-gray-800">Boekings-url</p>
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={`${typeof window !== 'undefined' ? window.location.origin : ''}/book/${organisationSlug}/${trip.slug}`}
                            readOnly
                            className="max-w-[1500px] min-w-[900px] rounded border border-gray-300 bg-gray-50 px-3 py-2 text-sm text-gray-700"
                          />
                          <button
                            onClick={async () => {
                              const url = `${window.location.origin}/book/${organisationSlug}/${trip.slug}`;
                              try {
                                await navigator.clipboard.writeText(url);
                                setCopiedUrl(true);
                                setTimeout(() => setCopiedUrl(false), 2000);
                              } catch (error) {
                                console.error('Failed to copy URL:', error);
                              }
                            }}
                            className="rounded p-2 transition-colors hover:bg-gray-100"
                            title="Kopieer URL"
                          >
                            <Copy
                              className={`h-5 w-5 ${copiedUrl ? 'text-green-600' : 'text-gray-600'}`}
                            />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Reisinformatie-modal Section */}
                <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
                  <div className="mb-4 flex items-center justify-between">
                    <div className="flex items-center space-x-3">
                      <SectionTitle title="Reisinformatie-modal" />
                      {editingBookingSection !== 'modal' && (
                        <EditButton
                          onClick={() => {
                            setEditingBookingSection('modal');
                            const modalConfig = getMergedSetting(
                              'modal_config_override',
                              'modal_config',
                              {},
                            );
                            setBookingEditData({
                              modal_config_override: modalConfig,
                            });
                          }}
                        />
                      )}
                    </div>
                    {editingBookingSection === 'modal' && (
                      <div className="flex space-x-2">
                        <button
                          onClick={() => {
                            setEditingBookingSection(null);
                            setBookingEditData({});
                          }}
                          className="rounded border border-yellow-400 bg-white px-4 py-2 text-sm text-yellow-400 transition-colors hover:bg-yellow-50"
                        >
                          Annuleer
                        </button>
                        <button
                          onClick={saveBookingSettings}
                          disabled={bookingSettingsSaving}
                          className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:opacity-50"
                        >
                          {bookingSettingsSaving ? 'Opslaan...' : 'Opslaan'}
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="space-y-4">
                    <div>
                      <p className="mb-1 font-bold text-gray-800">Omslagfoto</p>
                      {editingBookingSection === 'modal' ? (
                        <div className="space-y-3">
                          {/* Current header image preview */}
                          {bookingEditData.modal_config_override?.header_image_url ||
                          getMergedSetting('modal_config_override', 'modal_config', {})
                            ?.header_image_url ||
                          getMergedSetting(
                            'branding_header_image_url',
                            'branding_header_image_url',
                          ) ? (
                            <div className="mb-3">
                              <Image
                                src={
                                  bookingEditData.modal_config_override?.header_image_url ||
                                  getMergedSetting('modal_config_override', 'modal_config', {})
                                    ?.header_image_url ||
                                  getMergedSetting(
                                    'branding_header_image_url',
                                    'branding_header_image_url',
                                  ) ||
                                  ''
                                }
                                alt="Huidige omslagfoto"
                                width={300}
                                height={150}
                                className="max-h-[150px] max-w-[300px] rounded border border-gray-200 bg-white object-cover p-2"
                              />
                            </div>
                          ) : null}

                          {/* File input */}
                          <div className="relative">
                            <input
                              type="file"
                              accept="image/jpeg,image/jpg,image/png,image/webp,image/svg+xml"
                              onChange={handleTripHeaderImageUpload}
                              disabled={uploadingTripHeaderImage}
                              className="hidden"
                              id="trip-header-image-upload-input"
                            />
                            <label
                              htmlFor="trip-header-image-upload-input"
                              className={`inline-flex cursor-pointer items-center rounded px-4 py-2 text-sm transition-colors ${
                                uploadingTripHeaderImage
                                  ? 'cursor-not-allowed bg-gray-300 text-gray-500'
                                  : 'bg-yellow-400 text-gray-800 hover:bg-yellow-500'
                              }`}
                            >
                              {uploadingTripHeaderImage ? (
                                <>
                                  <svg
                                    className="mr-2 -ml-1 h-4 w-4 animate-spin text-gray-800"
                                    xmlns="http://www.w3.org/2000/svg"
                                    fill="none"
                                    viewBox="0 0 24 24"
                                  >
                                    <circle
                                      className="opacity-25"
                                      cx="12"
                                      cy="12"
                                      r="10"
                                      stroke="currentColor"
                                      strokeWidth="4"
                                    ></circle>
                                    <path
                                      className="opacity-75"
                                      fill="currentColor"
                                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                                    ></path>
                                  </svg>
                                  Uploaden...
                                </>
                              ) : (
                                <>
                                  <svg
                                    className="mr-2 h-4 w-4"
                                    fill="none"
                                    stroke="currentColor"
                                    viewBox="0 0 24 24"
                                  >
                                    <path
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                      strokeWidth={2}
                                      d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
                                    />
                                  </svg>
                                  {bookingEditData.modal_config_override?.header_image_url ||
                                  getMergedSetting('modal_config_override', 'modal_config', {})
                                    ?.header_image_url ||
                                  getMergedSetting(
                                    'branding_header_image_url',
                                    'branding_header_image_url',
                                  )
                                    ? 'Omslagfoto vervangen'
                                    : 'Omslagfoto uploaden'}
                                </>
                              )}
                            </label>
                          </div>
                          {bookingEditData.modal_config_override?.header_image_url ||
                          getMergedSetting('modal_config_override', 'modal_config', {})
                            ?.header_image_url ||
                          getMergedSetting(
                            'branding_header_image_url',
                            'branding_header_image_url',
                          ) ? (
                            <p className="text-xs text-gray-500">
                              Klik op &quot;Omslagfoto vervangen&quot; om een nieuwe omslagfoto te
                              uploaden
                            </p>
                          ) : null}
                        </div>
                      ) : (
                        <div>
                          {(() => {
                            const headerImageUrl =
                              getMergedSetting('modal_config_override', 'modal_config', {})
                                ?.header_image_url ||
                              getMergedSetting(
                                'branding_header_image_url',
                                'branding_header_image_url',
                              );
                            return headerImageUrl ? (
                              <div className="mb-2">
                                <Image
                                  src={headerImageUrl}
                                  alt="Omslagfoto"
                                  width={300}
                                  height={150}
                                  className="max-h-[150px] max-w-[300px] rounded border border-gray-200 bg-white object-cover p-2"
                                />
                              </div>
                            ) : (
                              <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">
                                Geen omslagfoto geüpload
                              </p>
                            );
                          })()}
                        </div>
                      )}
                    </div>
                    <div>
                      <p className="mb-1 font-bold text-gray-800">Promotielabel</p>
                      {editingBookingSection === 'modal' ? (
                        <InputField
                          type="text"
                          value={bookingEditData.modal_config_override?.promotion_label || ''}
                          onChange={(value) =>
                            setBookingEditData({
                              ...bookingEditData,
                              modal_config_override: {
                                ...(bookingEditData.modal_config_override || {}),
                                promotion_label: value,
                              },
                            })
                          }
                          placeholder="Mega deal!"
                        />
                      ) : (
                        <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">
                          {getMergedSetting('modal_config_override', 'modal_config', {})
                            ?.promotion_label || '-'}
                        </p>
                      )}
                    </div>
                    {[1, 2, 3, 4, 5].map((num) => (
                      <div key={num}>
                        <p className="mb-1 font-bold text-gray-800">Tekstveld {num}</p>
                        {editingBookingSection === 'modal' ? (
                          <InputField
                            type="text"
                            value={
                              bookingEditData.modal_config_override?.[`text_field_${num}`] || ''
                            }
                            onChange={(value) =>
                              setBookingEditData({
                                ...bookingEditData,
                                modal_config_override: {
                                  ...(bookingEditData.modal_config_override || {}),
                                  [`text_field_${num}`]: value,
                                },
                              })
                            }
                            placeholder={`Tekstveld ${num}`}
                          />
                        ) : (
                          <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">
                            {getMergedSetting('modal_config_override', 'modal_config', {})?.[
                              `text_field_${num}`
                            ] || '-'}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Personen Section */}
                <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
                  <div className="mb-4 flex items-center justify-between">
                    <div className="flex items-center space-x-3">
                      <SectionTitle title="Personen" />
                      {editingBookingSection !== 'personen' && (
                        <EditButton
                          onClick={() => {
                            setEditingBookingSection('personen');
                            // Start with trip override if it exists, otherwise use merged (org default) as starting point
                            const tripOverride =
                              bookingSettings?.trip_settings?.persons_config_override;
                            const personsConfig =
                              tripOverride !== undefined && tripOverride !== null
                                ? tripOverride
                                : getMergedSetting('persons_config_override', 'persons_config', []);
                            // Ensure each person has an id for proper tracking
                            const resolvePersonSortOrder = (
                              person: PersonConfigItem,
                              fallback: number,
                            ): number => {
                              if (person.sortOrder !== undefined) {
                                return person.sortOrder;
                              }
                              if (person.order !== undefined) {
                                return person.order;
                              }
                              return fallback;
                            };
                            const normalizedPersons = Array.isArray(personsConfig)
                              ? personsConfig.map((person: PersonConfigItem, index: number) => ({
                                  id:
                                    person.id ||
                                    `person_${Date.now()}_${index}_${Math.random().toString(36).substr(2, 9)}`,
                                  name: person.name || '',
                                  description: person.description || '',
                                  active: person.active !== undefined ? person.active : true,
                                  sortOrder: resolvePersonSortOrder(person, index),
                                  order: person.order !== undefined ? person.order : index, // Keep for backward compatibility
                                }))
                              : [];
                            setBookingEditData({
                              persons_config_override: normalizedPersons,
                            });
                          }}
                        />
                      )}
                    </div>
                    {editingBookingSection === 'personen' && (
                      <div className="flex space-x-2">
                        <button
                          onClick={() => {
                            setEditingBookingSection(null);
                            setBookingEditData({});
                          }}
                          className="rounded border border-yellow-400 bg-white px-4 py-2 text-sm text-yellow-400 transition-colors hover:bg-yellow-50"
                        >
                          Annuleer
                        </button>
                        <button
                          onClick={saveBookingSettings}
                          disabled={bookingSettingsSaving}
                          className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:opacity-50"
                        >
                          {bookingSettingsSaving ? 'Opslaan...' : 'Opslaan'}
                        </button>
                      </div>
                    )}
                  </div>

                  {editingBookingSection === 'personen' ? (
                    <div className="space-y-4">
                      <div className="overflow-x-auto">
                        <table className="min-w-full">
                          <thead>
                            <tr className="border-b border-gray-200">
                              <th className="px-4 py-2 text-left font-bold text-gray-800">
                                Volgorde
                              </th>
                              <th className="px-4 py-2 text-left font-bold text-gray-800">Naam</th>
                              <th className="px-4 py-2 text-left font-bold text-gray-800">
                                Omschrijving
                              </th>
                              <th className="px-4 py-2 text-left font-bold text-gray-800">
                                Acties
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {bookingEditData.persons_config_override &&
                            Array.isArray(bookingEditData.persons_config_override) &&
                            bookingEditData.persons_config_override.length > 0 ? (
                              bookingEditData.persons_config_override.map(
                                (person: PersonConfigItem, index: number) => (
                                  <tr key={person.id || index} className="border-b border-gray-100">
                                    <td className="px-4 py-2">
                                      <InputField
                                        type="number"
                                        value={person.sortOrder ?? person.order ?? index + 1}
                                        onChange={(value) => {
                                          const updated = [
                                            ...(bookingEditData.persons_config_override || []),
                                          ];
                                          updated[index] = {
                                            ...updated[index],
                                            sortOrder: parseInt(value) || index + 1,
                                            order: parseInt(value) || index + 1, // Keep backward compatibility
                                          };
                                          setBookingEditData({
                                            ...bookingEditData,
                                            persons_config_override: updated,
                                          });
                                        }}
                                      />
                                    </td>
                                    <td className="px-4 py-2">
                                      <InputField
                                        type="text"
                                        value={person.name || ''}
                                        onChange={(value) => {
                                          const updated = [
                                            ...(bookingEditData.persons_config_override || []),
                                          ];
                                          updated[index] = { ...updated[index], name: value };
                                          setBookingEditData({
                                            ...bookingEditData,
                                            persons_config_override: updated,
                                          });
                                        }}
                                      />
                                    </td>
                                    <td className="px-4 py-2">
                                      <InputField
                                        type="text"
                                        value={person.description || ''}
                                        onChange={(value) => {
                                          const updated = [
                                            ...(bookingEditData.persons_config_override || []),
                                          ];
                                          updated[index] = {
                                            ...updated[index],
                                            description: value,
                                          };
                                          setBookingEditData({
                                            ...bookingEditData,
                                            persons_config_override: updated,
                                          });
                                        }}
                                      />
                                    </td>
                                    <td className="px-4 py-2">
                                      <button
                                        onClick={() => {
                                          const updated = [
                                            ...(bookingEditData.persons_config_override || []),
                                          ];
                                          updated.splice(index, 1);
                                          setBookingEditData({
                                            ...bookingEditData,
                                            persons_config_override: updated,
                                          });
                                        }}
                                        className="text-red-500 transition-colors hover:text-red-700"
                                        title="Verwijderen"
                                      >
                                        <svg
                                          className="h-5 w-5"
                                          fill="none"
                                          stroke="currentColor"
                                          viewBox="0 0 24 24"
                                        >
                                          <path
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                            strokeWidth={2}
                                            d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                                          />
                                        </svg>
                                      </button>
                                    </td>
                                  </tr>
                                ),
                              )
                            ) : (
                              <tr>
                                <td colSpan={4} className="px-4 py-4 text-center text-gray-500">
                                  Geen personen geconfigureerd
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                      <button
                        onClick={() => {
                          const currentConfig = bookingEditData.persons_config_override || [];
                          const newPerson = {
                            id: `person_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
                            name: '',
                            description: '',
                            active: true,
                            sortOrder: currentConfig.length,
                            order: currentConfig.length, // Backward compatibility
                          };
                          setBookingEditData({
                            ...bookingEditData,
                            persons_config_override: [...currentConfig, newPerson],
                          });
                        }}
                        className="mt-4 flex items-center space-x-2 rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500"
                      >
                        <svg
                          className="h-5 w-5"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M12 4v16m8-8H4"
                          />
                        </svg>
                        <span>+ Type toevoegen</span>
                      </button>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="min-w-full">
                        <thead>
                          <tr className="border-b border-gray-200">
                            <th className="px-4 py-2 text-left font-bold text-gray-800">
                              Volgorde
                            </th>
                            <th className="px-4 py-2 text-left font-bold text-gray-800">Naam</th>
                            <th className="px-4 py-2 text-left font-bold text-gray-800">
                              Omschrijving
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {(() => {
                            const personsConfig = getMergedSetting(
                              'persons_config_override',
                              'persons_config',
                              [],
                            );
                            return Array.isArray(personsConfig) && personsConfig.length > 0 ? (
                              personsConfig.map((person: PersonConfigItem, index: number) => (
                                <tr key={person.id || index} className="border-b border-gray-100">
                                  <td className="px-4 py-2 text-gray-600">
                                    {person.sortOrder ?? person.order ?? index + 1}
                                  </td>
                                  <td className="px-4 py-2 text-gray-600">{person.name || '-'}</td>
                                  <td className="px-4 py-2 text-gray-600">
                                    {person.description || '-'}
                                  </td>
                                </tr>
                              ))
                            ) : (
                              <tr>
                                <td colSpan={3} className="px-4 py-4 text-center text-gray-500">
                                  Geen personen geconfigureerd
                                </td>
                              </tr>
                            );
                          })()}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Kamertypes Section */}
                <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
                  <div className="mb-4 flex items-center justify-between">
                    <div className="flex items-center space-x-3">
                      <SectionTitle title="Kamertypes" />
                      {editingBookingSection !== 'kamertypes' && (
                        <EditButton
                          onClick={() => {
                            setEditingBookingSection('kamertypes');
                            const roomtypesConfig = getMergedSetting(
                              'roomtypes_config_override',
                              'roomtypes_config',
                              [],
                            );

                            // Get default_room_config from organization settings for pre-fill
                            const orgSettings = bookingSettings?.org_settings || {};
                            const defaultRoomConfig = orgSettings?.default_room_config || [];

                            // Helper function to find matching template by name (case-insensitive)
                            const findDefaultRoomTemplate = (roomTypeName: string) => {
                              if (
                                !Array.isArray(defaultRoomConfig) ||
                                defaultRoomConfig.length === 0
                              ) {
                                return null;
                              }
                              return (
                                defaultRoomConfig.find(
                                  (template: RoomConfigTemplate) =>
                                    template.name &&
                                    roomTypeName &&
                                    template.name.toLowerCase().trim() ===
                                      roomTypeName.toLowerCase().trim(),
                                ) || null
                              );
                            };

                            // Merge with actual room types from room_type_counts (grouped)
                            const merged =
                              bookingSettings?.room_types?.map((rt: RoomTypeEntry) => {
                                const configItem = Array.isArray(roomtypesConfig)
                                  ? roomtypesConfig.find(
                                      (configEntry: RoomConfigTemplate) =>
                                        configEntry.name === rt.room_type ||
                                        configEntry.room_type === rt.room_type,
                                    )
                                  : null;

                                // Get description values from room type
                                let description_1 = rt.description_1 || '';
                                let description_2 = rt.description_2 || '';
                                let description_3 = rt.description_3 || '';
                                let image_url = rt.image_url || null;

                                // Pre-fill from default_room_config if fields are empty
                                if (
                                  !description_1 ||
                                  description_1.trim() === '' ||
                                  !description_2 ||
                                  description_2.trim() === '' ||
                                  !description_3 ||
                                  description_3.trim() === '' ||
                                  !image_url ||
                                  image_url.trim() === ''
                                ) {
                                  const template = findDefaultRoomTemplate(rt.room_type);
                                  if (template) {
                                    // Only fill empty fields, don't overwrite existing values
                                    if (!description_1 || description_1.trim() === '') {
                                      description_1 = template.description_1 || '';
                                    }
                                    if (!description_2 || description_2.trim() === '') {
                                      description_2 = template.description_2 || '';
                                    }
                                    if (!description_3 || description_3.trim() === '') {
                                      description_3 = template.description_3 || '';
                                    }
                                    // Pre-fill image_url from default_room_config if empty
                                    if (!image_url || image_url.trim() === '') {
                                      image_url = template.image_url || null;
                                    }
                                  }
                                }

                                // Handle is_bookable: treat null/undefined as true (default visible)
                                const isBookable =
                                  rt.is_bookable !== undefined && rt.is_bookable !== null
                                    ? rt.is_bookable
                                    : true;

                                return {
                                  // Store all IDs that share this room_type name
                                  all_ids: rt.all_ids || [rt.id],
                                  image_url: image_url, // Use pre-filled image_url
                                  room_type: rt.room_type,
                                  price_per_person: rt.price_per_person || 0,
                                  is_bookable: isBookable,
                                  order: configItem?.order || 1,
                                  name: configItem?.name || rt.room_type,
                                  // Use pre-filled description fields
                                  description_1: description_1,
                                  description_2: description_2,
                                  description_3: description_3,
                                };
                              }) || ([] as RoomTypeEntry[]);
                            setBookingEditData({
                              room_types: merged as RoomTypeEntry[],
                              roomtypes_config_override: roomtypesConfig,
                            });
                          }}
                        />
                      )}
                    </div>
                    {editingBookingSection === 'kamertypes' && (
                      <div className="flex space-x-2">
                        <button
                          onClick={() => {
                            setEditingBookingSection(null);
                            setBookingEditData({});
                          }}
                          className="rounded border border-yellow-400 bg-white px-4 py-2 text-sm text-yellow-400 transition-colors hover:bg-yellow-50"
                        >
                          Annuleer
                        </button>
                        <button
                          onClick={saveBookingSettings}
                          disabled={bookingSettingsSaving}
                          className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:opacity-50"
                        >
                          {bookingSettingsSaving ? 'Opslaan...' : 'Opslaan'}
                        </button>
                      </div>
                    )}
                  </div>

                  {editingBookingSection === 'kamertypes' ? (
                    <div className="overflow-x-auto">
                      <table className="min-w-full">
                        <thead>
                          <tr className="border-b border-gray-200">
                            <th className="px-4 py-2 text-left font-bold text-gray-800">Naam</th>
                            <th className="px-4 py-2 text-left font-bold text-gray-800">Foto</th>
                            <th className="px-4 py-2 text-left font-bold text-gray-800">
                              Tekstveld 1
                            </th>
                            <th className="px-4 py-2 text-left font-bold text-gray-800">
                              Tekstveld 2
                            </th>
                            <th className="px-4 py-2 text-left font-bold text-gray-800">
                              Tekstveld 3
                            </th>
                            <th className="px-4 py-2 text-left font-bold text-gray-800">
                              Prijs per persoon
                            </th>
                            <th className="px-4 py-2 text-left font-bold text-gray-800">
                              Zichtbaar
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {bookingEditData.room_types && bookingEditData.room_types.length > 0 ? (
                            bookingEditData.room_types.map(
                              (roomType: RoomConfigTemplate, index: number) => (
                                <tr
                                  key={roomType.room_type || index}
                                  className="border-b border-gray-100"
                                >
                                  <td className="px-4 py-2">
                                    <p className="font-medium text-gray-800">
                                      {roomType.room_type || '-'}
                                    </p>
                                  </td>
                                  <td className="px-4 py-2">
                                    <div className="space-y-2">
                                      {roomType.image_url ? (
                                        <div className="mb-2">
                                          <Image
                                            src={roomType.image_url}
                                            alt={`Foto voor ${roomType.room_type || 'kamertype'}`}
                                            width={100}
                                            height={100}
                                            className="max-h-[100px] max-w-[100px] rounded border border-gray-200 bg-white object-cover p-1"
                                          />
                                        </div>
                                      ) : null}
                                      <div className="relative">
                                        <input
                                          type="file"
                                          accept="image/jpeg,image/jpg,image/png,image/webp,image/svg+xml"
                                          onChange={(e) => handleTripRoomTypeImageUpload(e, index)}
                                          disabled={
                                            uploadingRoomTypeImages[roomType.room_type || index] ||
                                            false
                                          }
                                          className="hidden"
                                          id={`trip-room-type-image-upload-${roomType.room_type || index}`}
                                        />
                                        <label
                                          htmlFor={`trip-room-type-image-upload-${roomType.room_type || index}`}
                                          className={`inline-flex cursor-pointer items-center rounded px-3 py-1.5 text-xs transition-colors ${
                                            uploadingRoomTypeImages[roomType.room_type || index]
                                              ? 'cursor-not-allowed bg-gray-300 text-gray-500'
                                              : 'bg-yellow-400 text-gray-800 hover:bg-yellow-500'
                                          }`}
                                        >
                                          {uploadingRoomTypeImages[roomType.room_type || index] ? (
                                            <>
                                              <svg
                                                className="mr-1 -ml-1 h-3 w-3 animate-spin text-gray-800"
                                                xmlns="http://www.w3.org/2000/svg"
                                                fill="none"
                                                viewBox="0 0 24 24"
                                              >
                                                <circle
                                                  className="opacity-25"
                                                  cx="12"
                                                  cy="12"
                                                  r="10"
                                                  stroke="currentColor"
                                                  strokeWidth="4"
                                                ></circle>
                                                <path
                                                  className="opacity-75"
                                                  fill="currentColor"
                                                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                                                ></path>
                                              </svg>
                                              Uploaden...
                                            </>
                                          ) : (
                                            <>
                                              <svg
                                                className="mr-1 h-3 w-3"
                                                fill="none"
                                                stroke="currentColor"
                                                viewBox="0 0 24 24"
                                              >
                                                <path
                                                  strokeLinecap="round"
                                                  strokeLinejoin="round"
                                                  strokeWidth={2}
                                                  d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
                                                />
                                              </svg>
                                              {roomType.image_url ? 'Vervangen' : 'Uploaden'}
                                            </>
                                          )}
                                        </label>
                                      </div>
                                    </div>
                                  </td>
                                  <td className="px-4 py-2">
                                    <InputField
                                      type="text"
                                      value={roomType.description_1 || ''}
                                      onChange={(value) => {
                                        const updated = [...(bookingEditData.room_types || [])];
                                        updated[index] = {
                                          ...updated[index],
                                          description_1: value,
                                        };
                                        setBookingEditData({
                                          ...bookingEditData,
                                          room_types: updated,
                                        });
                                      }}
                                    />
                                  </td>
                                  <td className="px-4 py-2">
                                    <InputField
                                      type="text"
                                      value={roomType.description_2 || ''}
                                      onChange={(value) => {
                                        const updated = [...(bookingEditData.room_types || [])];
                                        updated[index] = {
                                          ...updated[index],
                                          description_2: value,
                                        };
                                        setBookingEditData({
                                          ...bookingEditData,
                                          room_types: updated,
                                        });
                                      }}
                                    />
                                  </td>
                                  <td className="px-4 py-2">
                                    <InputField
                                      type="text"
                                      value={roomType.description_3 || ''}
                                      onChange={(value) => {
                                        const updated = [...(bookingEditData.room_types || [])];
                                        updated[index] = {
                                          ...updated[index],
                                          description_3: value,
                                        };
                                        setBookingEditData({
                                          ...bookingEditData,
                                          room_types: updated,
                                        });
                                      }}
                                    />
                                  </td>
                                  <td className="px-4 py-2">
                                    <InputField
                                      type="number"
                                      value={roomType.price_per_person || ''}
                                      onChange={(value) => {
                                        const updated = [...(bookingEditData.room_types || [])];
                                        updated[index] = {
                                          ...updated[index],
                                          price_per_person: parseFloat(value) || 0,
                                        };
                                        setBookingEditData({
                                          ...bookingEditData,
                                          room_types: updated,
                                        });
                                      }}
                                      placeholder="0.00"
                                      min={0}
                                    />
                                  </td>
                                  <td className="px-4 py-2">
                                    <label className="relative inline-flex cursor-pointer items-center">
                                      <input
                                        type="checkbox"
                                        checked={
                                          roomType.is_bookable !== undefined &&
                                          roomType.is_bookable !== null
                                            ? roomType.is_bookable
                                            : true
                                        }
                                        onChange={(e) => {
                                          const updated = [...(bookingEditData.room_types || [])];
                                          updated[index] = {
                                            ...updated[index],
                                            is_bookable: e.target.checked,
                                          };
                                          setBookingEditData({
                                            ...bookingEditData,
                                            room_types: updated,
                                          });
                                        }}
                                        className="peer sr-only"
                                      />
                                      <div className="peer h-6 w-11 rounded-full bg-gray-200 peer-checked:bg-yellow-400 peer-focus:ring-4 peer-focus:ring-yellow-300 peer-focus:outline-none after:absolute after:top-[2px] after:left-[2px] after:h-5 after:w-5 after:rounded-full after:border after:border-gray-300 after:bg-white after:transition-all after:content-[''] peer-checked:after:translate-x-full peer-checked:after:border-white"></div>
                                    </label>
                                  </td>
                                </tr>
                              ),
                            )
                          ) : (
                            <tr>
                              <td colSpan={7} className="px-4 py-4 text-center text-gray-500">
                                Geen kamertypes beschikbaar
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="min-w-full">
                        <thead>
                          <tr className="border-b border-gray-200">
                            <th className="px-4 py-2 text-left font-bold text-gray-800">Naam</th>
                            <th className="px-4 py-2 text-left font-bold text-gray-800">Foto</th>
                            <th className="px-4 py-2 text-left font-bold text-gray-800">
                              Tekstveld 1
                            </th>
                            <th className="px-4 py-2 text-left font-bold text-gray-800">
                              Tekstveld 2
                            </th>
                            <th className="px-4 py-2 text-left font-bold text-gray-800">
                              Tekstveld 3
                            </th>
                            <th className="px-4 py-2 text-left font-bold text-gray-800">
                              Prijs per persoon
                            </th>
                            <th className="px-4 py-2 text-left font-bold text-gray-800">
                              Zichtbaar
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {(() => {
                            const roomtypesConfig = getMergedSetting(
                              'roomtypes_config_override',
                              'roomtypes_config',
                              [],
                            );
                            const roomTypes = bookingSettings?.room_types || [];

                            if (roomTypes.length === 0) {
                              return (
                                <tr>
                                  <td colSpan={7} className="px-4 py-4 text-center text-gray-500">
                                    Geen kamertypes beschikbaar. Voeg eerst accommodaties toe aan
                                    deze reis.
                                  </td>
                                </tr>
                              );
                            }

                            return roomTypes.map((rt: RoomTypeEntry, index: number) => {
                              const configItem = Array.isArray(roomtypesConfig)
                                ? roomtypesConfig.find(
                                    (configEntry: RoomConfigTemplate) =>
                                      configEntry.name === rt.room_type ||
                                      configEntry.room_type === rt.room_type,
                                  )
                                : null;
                              // Handle is_bookable: treat null/undefined as true (default visible)
                              const isBookable =
                                rt.is_bookable !== undefined && rt.is_bookable !== null
                                  ? rt.is_bookable
                                  : true;
                              return (
                                <tr
                                  key={rt.room_type || index}
                                  className="border-b border-gray-100"
                                >
                                  <td className="px-4 py-2 text-gray-600">
                                    <p className="font-medium">
                                      {configItem?.name || rt.room_type || '-'}
                                    </p>
                                  </td>
                                  <td className="px-4 py-2">
                                    {rt.image_url ? (
                                      <Image
                                        src={rt.image_url}
                                        alt={`Foto voor ${rt.room_type || 'kamertype'}`}
                                        width={100}
                                        height={100}
                                        className="max-h-[100px] max-w-[100px] rounded border border-gray-200 bg-white object-cover p-1"
                                      />
                                    ) : (
                                      <span className="text-sm text-gray-400">Geen foto</span>
                                    )}
                                  </td>
                                  <td className="px-4 py-2 text-gray-600">
                                    {rt.description_1 || '-'}
                                  </td>
                                  <td className="px-4 py-2 text-gray-600">
                                    {rt.description_2 || '-'}
                                  </td>
                                  <td className="px-4 py-2 text-gray-600">
                                    {rt.description_3 || '-'}
                                  </td>
                                  <td className="px-4 py-2 text-gray-600">
                                    €
                                    {rt.price_per_person
                                      ? Number(rt.price_per_person).toFixed(2)
                                      : '0.00'}
                                  </td>
                                  <td className="px-4 py-2 text-gray-600">
                                    <div
                                      className={`h-6 w-11 rounded-full ${isBookable ? 'bg-yellow-400' : 'bg-gray-200'}`}
                                    >
                                      <div
                                        className={`mt-0.5 ml-0.5 h-5 w-5 rounded-full bg-white transition-transform ${isBookable ? 'translate-x-5' : ''}`}
                                      ></div>
                                    </div>
                                  </td>
                                </tr>
                              );
                            });
                          })()}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Extra's Section */}
                <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
                  <div className="mb-4 flex items-center justify-between">
                    <div className="flex items-center space-x-3">
                      <SectionTitle title="Extra's" />
                      {editingBookingSection !== 'extras' && (
                        <EditButton
                          onClick={() => {
                            setEditingBookingSection('extras');
                            // Start with trip override if it exists, otherwise use merged (org default) as starting point
                            const tripOverride =
                              bookingSettings?.trip_settings?.extras_config_override;
                            const extrasConfig =
                              tripOverride !== undefined && tripOverride !== null
                                ? tripOverride
                                : getMergedSetting('extras_config_override', 'extras_config', []);
                            // Get default extras_config from organization settings for pre-fill
                            const orgSettings = bookingSettings?.org_settings || {};
                            const defaultExtrasConfig = orgSettings?.extras_config || [];

                            // Helper function to find matching template by name (case-insensitive)
                            const findDefaultExtraTemplate = (extraName: string) => {
                              if (
                                !Array.isArray(defaultExtrasConfig) ||
                                defaultExtrasConfig.length === 0
                              ) {
                                return null;
                              }
                              return (
                                defaultExtrasConfig.find(
                                  (template: ExtraConfigItem) =>
                                    template.name &&
                                    extraName &&
                                    template.name.toLowerCase().trim() ===
                                      extraName.toLowerCase().trim(),
                                ) || null
                              );
                            };

                            // Ensure each extra has an id for proper tracking and pre-fill image_url
                            const normalizedExtras = Array.isArray(extrasConfig)
                              ? extrasConfig.map((extra: ExtraConfigItem, index: number) => {
                                  let image_url = extra.image_url || null;

                                  // Pre-fill from default_extras_config if image_url is empty
                                  if (!image_url || image_url.trim() === '') {
                                    const template = findDefaultExtraTemplate(extra.name || '');
                                    if (template) {
                                      image_url = template.image_url || null;
                                    }
                                  }

                                  return {
                                    id:
                                      extra.id ||
                                      `extra_${Date.now()}_${index}_${Math.random().toString(36).substr(2, 9)}`,
                                    name: extra.name || '',
                                    text_field_1: extra.text_field_1 || '',
                                    text_field_2: extra.text_field_2 || '',
                                    text_field_3: extra.text_field_3 || '',
                                    price_per_person: extra.price_per_person || 0,
                                    order: extra.order !== undefined ? extra.order : index,
                                    image_url: image_url,
                                  };
                                })
                              : [];
                            setBookingEditData({
                              extras_config_override: normalizedExtras,
                            });
                          }}
                        />
                      )}
                    </div>
                    {editingBookingSection === 'extras' && (
                      <div className="flex space-x-2">
                        <button
                          onClick={() => {
                            setEditingBookingSection(null);
                            setBookingEditData({});
                          }}
                          className="rounded border border-yellow-400 bg-white px-4 py-2 text-sm text-yellow-400 transition-colors hover:bg-yellow-50"
                        >
                          Annuleer
                        </button>
                        <button
                          onClick={saveBookingSettings}
                          disabled={bookingSettingsSaving}
                          className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:opacity-50"
                        >
                          {bookingSettingsSaving ? 'Opslaan...' : 'Opslaan'}
                        </button>
                      </div>
                    )}
                  </div>

                  {editingBookingSection === 'extras' ? (
                    <div className="space-y-4">
                      <div className="overflow-x-auto">
                        <table className="min-w-full">
                          <thead>
                            <tr className="border-b border-gray-200">
                              <th className="px-4 py-2 text-left font-bold text-gray-800">
                                Volgorde
                              </th>
                              <th className="px-4 py-2 text-left font-bold text-gray-800">Naam</th>
                              <th className="px-4 py-2 text-left font-bold text-gray-800">Foto</th>
                              <th className="px-4 py-2 text-left font-bold text-gray-800">
                                Tekstveld 1
                              </th>
                              <th className="px-4 py-2 text-left font-bold text-gray-800">
                                Tekstveld 2
                              </th>
                              <th className="px-4 py-2 text-left font-bold text-gray-800">
                                Tekstveld 3
                              </th>
                              <th className="px-4 py-2 text-left font-bold text-gray-800">
                                Prijs per persoon
                              </th>
                              <th className="px-4 py-2 text-left font-bold text-gray-800">
                                Acties
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {bookingEditData.extras_config_override &&
                            Array.isArray(bookingEditData.extras_config_override) &&
                            bookingEditData.extras_config_override.length > 0 ? (
                              bookingEditData.extras_config_override.map(
                                (extra: ExtraConfigItem, index: number) => (
                                  <tr key={extra.id || index} className="border-b border-gray-100">
                                    <td className="px-4 py-2">
                                      <InputField
                                        type="number"
                                        value={extra.order !== undefined ? extra.order : index + 1}
                                        onChange={(value) => {
                                          const updated = [
                                            ...(bookingEditData.extras_config_override || []),
                                          ];
                                          updated[index] = {
                                            ...updated[index],
                                            order: parseInt(value) || index + 1,
                                          };
                                          setBookingEditData({
                                            ...bookingEditData,
                                            extras_config_override: updated,
                                          });
                                        }}
                                      />
                                    </td>
                                    <td className="px-4 py-2">
                                      <InputField
                                        type="text"
                                        value={extra.name || ''}
                                        onChange={(value) => {
                                          const updated = [
                                            ...(bookingEditData.extras_config_override || []),
                                          ];
                                          updated[index] = { ...updated[index], name: value };
                                          setBookingEditData({
                                            ...bookingEditData,
                                            extras_config_override: updated,
                                          });
                                        }}
                                      />
                                    </td>
                                    <td className="px-4 py-2">
                                      <div className="space-y-2">
                                        {extra.image_url ? (
                                          <div className="mb-2">
                                            <Image
                                              src={extra.image_url}
                                              alt={`Foto voor ${extra.name || 'extra'}`}
                                              width={100}
                                              height={100}
                                              className="max-h-[100px] max-w-[100px] rounded border border-gray-200 bg-white object-cover p-1"
                                            />
                                          </div>
                                        ) : null}
                                        <div className="relative">
                                          <input
                                            type="file"
                                            accept="image/jpeg,image/jpg,image/png,image/webp,image/svg+xml"
                                            onChange={(e) => handleTripExtraImageUpload(e, index)}
                                            disabled={
                                              uploadingExtraImages[extra.id || index] || false
                                            }
                                            className="hidden"
                                            id={`trip-extra-image-upload-${extra.id || index}`}
                                          />
                                          <label
                                            htmlFor={`trip-extra-image-upload-${extra.id || index}`}
                                            className={`inline-flex cursor-pointer items-center rounded px-3 py-1.5 text-xs transition-colors ${
                                              uploadingExtraImages[extra.id || index]
                                                ? 'cursor-not-allowed bg-gray-300 text-gray-500'
                                                : 'bg-yellow-400 text-gray-800 hover:bg-yellow-500'
                                            }`}
                                          >
                                            {uploadingExtraImages[extra.id || index] ? (
                                              <>
                                                <svg
                                                  className="mr-1 -ml-1 h-3 w-3 animate-spin text-gray-800"
                                                  xmlns="http://www.w3.org/2000/svg"
                                                  fill="none"
                                                  viewBox="0 0 24 24"
                                                >
                                                  <circle
                                                    className="opacity-25"
                                                    cx="12"
                                                    cy="12"
                                                    r="10"
                                                    stroke="currentColor"
                                                    strokeWidth="4"
                                                  ></circle>
                                                  <path
                                                    className="opacity-75"
                                                    fill="currentColor"
                                                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                                                  ></path>
                                                </svg>
                                                Uploaden...
                                              </>
                                            ) : (
                                              <>
                                                <svg
                                                  className="mr-1 h-3 w-3"
                                                  fill="none"
                                                  stroke="currentColor"
                                                  viewBox="0 0 24 24"
                                                >
                                                  <path
                                                    strokeLinecap="round"
                                                    strokeLinejoin="round"
                                                    strokeWidth={2}
                                                    d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
                                                  />
                                                </svg>
                                                {extra.image_url ? 'Vervangen' : 'Uploaden'}
                                              </>
                                            )}
                                          </label>
                                        </div>
                                      </div>
                                    </td>
                                    <td className="px-4 py-2">
                                      <InputField
                                        type="text"
                                        value={extra.text_field_1 || ''}
                                        onChange={(value) => {
                                          const updated = [
                                            ...(bookingEditData.extras_config_override || []),
                                          ];
                                          updated[index] = {
                                            ...updated[index],
                                            text_field_1: value,
                                          };
                                          setBookingEditData({
                                            ...bookingEditData,
                                            extras_config_override: updated,
                                          });
                                        }}
                                      />
                                    </td>
                                    <td className="px-4 py-2">
                                      <InputField
                                        type="text"
                                        value={extra.text_field_2 || ''}
                                        onChange={(value) => {
                                          const updated = [
                                            ...(bookingEditData.extras_config_override || []),
                                          ];
                                          updated[index] = {
                                            ...updated[index],
                                            text_field_2: value,
                                          };
                                          setBookingEditData({
                                            ...bookingEditData,
                                            extras_config_override: updated,
                                          });
                                        }}
                                      />
                                    </td>
                                    <td className="px-4 py-2">
                                      <InputField
                                        type="text"
                                        value={extra.text_field_3 || ''}
                                        onChange={(value) => {
                                          const updated = [
                                            ...(bookingEditData.extras_config_override || []),
                                          ];
                                          updated[index] = {
                                            ...updated[index],
                                            text_field_3: value,
                                          };
                                          setBookingEditData({
                                            ...bookingEditData,
                                            extras_config_override: updated,
                                          });
                                        }}
                                      />
                                    </td>
                                    <td className="px-4 py-2">
                                      <InputField
                                        type="number"
                                        value={extra.price_per_person || ''}
                                        onChange={(value) => {
                                          const updated = [
                                            ...(bookingEditData.extras_config_override || []),
                                          ];
                                          updated[index] = {
                                            ...updated[index],
                                            price_per_person: parseFloat(value) || 0,
                                          };
                                          setBookingEditData({
                                            ...bookingEditData,
                                            extras_config_override: updated,
                                          });
                                        }}
                                      />
                                    </td>
                                    <td className="px-4 py-2">
                                      <button
                                        onClick={() => {
                                          const updated = [
                                            ...(bookingEditData.extras_config_override || []),
                                          ];
                                          updated.splice(index, 1);
                                          setBookingEditData({
                                            ...bookingEditData,
                                            extras_config_override: updated,
                                          });
                                        }}
                                        className="text-red-500 transition-colors hover:text-red-700"
                                        title="Verwijderen"
                                      >
                                        <svg
                                          className="h-5 w-5"
                                          fill="none"
                                          stroke="currentColor"
                                          viewBox="0 0 24 24"
                                        >
                                          <path
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                            strokeWidth={2}
                                            d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                                          />
                                        </svg>
                                      </button>
                                    </td>
                                  </tr>
                                ),
                              )
                            ) : (
                              <tr>
                                <td colSpan={8} className="px-4 py-4 text-center text-gray-500">
                                  Geen extra&apos;s geconfigureerd
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                      <button
                        onClick={() => {
                          const currentConfig = bookingEditData.extras_config_override || [];
                          const newExtra = {
                            id: `extra_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
                            name: '',
                            text_field_1: '',
                            text_field_2: '',
                            text_field_3: '',
                            price_per_person: 0,
                            order: currentConfig.length,
                            image_url: null,
                          };
                          setBookingEditData({
                            ...bookingEditData,
                            extras_config_override: [...currentConfig, newExtra],
                          });
                        }}
                        className="mt-4 flex items-center space-x-2 rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500"
                      >
                        <svg
                          className="h-5 w-5"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M12 4v16m8-8H4"
                          />
                        </svg>
                        <span>+ Extra toevoegen</span>
                      </button>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="min-w-full">
                        <thead>
                          <tr className="border-b border-gray-200">
                            <th className="px-4 py-2 text-left font-bold text-gray-800">
                              Volgorde
                            </th>
                            <th className="px-4 py-2 text-left font-bold text-gray-800">Naam</th>
                            <th className="px-4 py-2 text-left font-bold text-gray-800">Foto</th>
                            <th className="px-4 py-2 text-left font-bold text-gray-800">
                              Tekstveld 1
                            </th>
                            <th className="px-4 py-2 text-left font-bold text-gray-800">
                              Tekstveld 2
                            </th>
                            <th className="px-4 py-2 text-left font-bold text-gray-800">
                              Tekstveld 3
                            </th>
                            <th className="px-4 py-2 text-left font-bold text-gray-800">
                              Prijs per persoon
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {(() => {
                            const extrasConfig = getMergedSetting(
                              'extras_config_override',
                              'extras_config',
                              [],
                            );
                            return Array.isArray(extrasConfig) && extrasConfig.length > 0 ? (
                              extrasConfig.map((extra: ExtraConfigItem, index: number) => (
                                <tr key={index} className="border-b border-gray-100">
                                  <td className="px-4 py-2 text-gray-600">
                                    {extra.order || index + 1}
                                  </td>
                                  <td className="px-4 py-2 text-gray-600">{extra.name || '-'}</td>
                                  <td className="px-4 py-2">
                                    {extra.image_url ? (
                                      <Image
                                        src={extra.image_url}
                                        alt={`Foto voor ${extra.name || 'extra'}`}
                                        width={100}
                                        height={100}
                                        className="max-h-[100px] max-w-[100px] rounded border border-gray-200 bg-white object-cover p-1"
                                      />
                                    ) : (
                                      <span className="text-sm text-gray-400">Geen foto</span>
                                    )}
                                  </td>
                                  <td className="px-4 py-2 text-gray-600">
                                    {extra.text_field_1 || '-'}
                                  </td>
                                  <td className="px-4 py-2 text-gray-600">
                                    {extra.text_field_2 || '-'}
                                  </td>
                                  <td className="px-4 py-2 text-gray-600">
                                    {extra.text_field_3 || '-'}
                                  </td>
                                  <td className="px-4 py-2 text-gray-600">
                                    €{extra.price_per_person || '0'}
                                  </td>
                                </tr>
                              ))
                            ) : (
                              <tr>
                                <td colSpan={7} className="px-4 py-4 text-center text-gray-500">
                                  Geen extra&apos;s geconfigureerd
                                </td>
                              </tr>
                            );
                          })()}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Aanbetaling Section */}
                <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
                  <div className="mb-4 flex items-center justify-between">
                    <div className="flex items-center space-x-3">
                      <SectionTitle title="Aanbetaling" />
                      {editingBookingSection !== 'aanbetaling' && (
                        <button
                          onClick={() => {
                            setEditingBookingSection('aanbetaling');
                            setBookingEditData({
                              deposit_enabled: getMergedSetting(
                                'deposit_enabled',
                                'deposit_enabled_default',
                                false,
                              ),
                              deposit_percentage: getMergedSetting(
                                'deposit_percentage',
                                'deposit_percentage_default',
                                null,
                              ),
                            });
                          }}
                          className="transition-opacity hover:opacity-80"
                        >
                          <Image
                            src="/icons/Edit_icon.png"
                            alt="Bewerken"
                            width={25}
                            height={30}
                            className="h-[30px] w-[25px]"
                          />
                        </button>
                      )}
                    </div>
                    {editingBookingSection === 'aanbetaling' && (
                      <div className="flex space-x-2">
                        <button
                          onClick={() => {
                            setEditingBookingSection(null);
                            setBookingEditData({});
                          }}
                          className="rounded border border-yellow-400 bg-white px-4 py-2 text-sm text-yellow-400 transition-colors hover:bg-yellow-50"
                        >
                          Annuleer
                        </button>
                        <button
                          onClick={saveBookingSettings}
                          disabled={bookingSettingsSaving}
                          className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:opacity-50"
                        >
                          {bookingSettingsSaving ? 'Opslaan...' : 'Opslaan'}
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="space-y-4">
                    <div className="flex items-center space-x-4">
                      <p className="font-bold text-gray-800">Actief</p>
                      {editingBookingSection === 'aanbetaling' ? (
                        <label className="relative inline-flex cursor-pointer items-center">
                          <input
                            type="checkbox"
                            checked={bookingEditData.deposit_enabled || false}
                            onChange={(e) =>
                              setBookingEditData({
                                ...bookingEditData,
                                deposit_enabled: e.target.checked,
                              })
                            }
                            className="peer sr-only"
                          />
                          <div className="peer h-6 w-11 rounded-full bg-gray-200 peer-checked:bg-yellow-400 peer-focus:ring-4 peer-focus:ring-yellow-300 peer-focus:outline-none after:absolute after:top-[2px] after:left-[2px] after:h-5 after:w-5 after:rounded-full after:border after:border-gray-300 after:bg-white after:transition-all after:content-[''] peer-checked:after:translate-x-full peer-checked:after:border-white"></div>
                        </label>
                      ) : (
                        <div className="flex items-center">
                          <div
                            className={`h-6 w-11 rounded-full ${getMergedSetting('deposit_enabled', 'deposit_enabled_default', false) ? 'bg-yellow-400' : 'bg-gray-200'}`}
                          >
                            <div
                              className={`mt-0.5 ml-0.5 h-5 w-5 rounded-full bg-white transition-transform ${getMergedSetting('deposit_enabled', 'deposit_enabled_default', false) ? 'translate-x-5' : ''}`}
                            ></div>
                          </div>
                        </div>
                      )}
                    </div>
                    <div>
                      <p className="mb-1 font-bold text-gray-800">Percentage</p>
                      {editingBookingSection === 'aanbetaling' ? (
                        <InputField
                          type="number"
                          value={bookingEditData.deposit_percentage || ''}
                          onChange={(value) =>
                            setBookingEditData({
                              ...bookingEditData,
                              deposit_percentage: value ? parseInt(value) : null,
                            })
                          }
                          placeholder="25"
                          min={0}
                          max={100}
                        />
                      ) : (
                        <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">
                          {getMergedSetting(
                            'deposit_percentage',
                            'deposit_percentage_default',
                            null,
                          ) || '-'}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {/* Betaalmethoden Section */}
                <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
                  <div className="mb-4 flex items-center justify-between">
                    <div className="flex items-center space-x-3">
                      <SectionTitle title="Betaalmethoden" />
                      {editingBookingSection !== 'betaalmethoden' && (
                        <EditButton
                          onClick={() => {
                            setEditingBookingSection('betaalmethoden');
                            const paymentProviders = getMergedSetting(
                              'payment_providers',
                              'payment_providers_default',
                              {},
                            );
                            setBookingEditData({
                              payment_providers: paymentProviders,
                            });
                          }}
                        />
                      )}
                    </div>
                    {editingBookingSection === 'betaalmethoden' && (
                      <div className="flex space-x-2">
                        <button
                          onClick={() => {
                            setEditingBookingSection(null);
                            setBookingEditData({});
                          }}
                          className="rounded border border-yellow-400 bg-white px-4 py-2 text-sm text-yellow-400 transition-colors hover:bg-yellow-50"
                        >
                          Annuleer
                        </button>
                        <button
                          onClick={saveBookingSettings}
                          disabled={bookingSettingsSaving}
                          className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:opacity-50"
                        >
                          {bookingSettingsSaving ? 'Opslaan...' : 'Opslaan'}
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="space-y-3">
                    {['IDEAL', 'Bancontact', 'Credit-/Debetkaarten (EER)', 'Contante betaling'].map(
                      (method) => {
                        const methodKey = method.toLowerCase().replace(/[^a-z0-9]/g, '_');
                        return (
                          <div key={method} className="flex items-center justify-between">
                            <p className="font-bold text-gray-800">{method}</p>
                            {editingBookingSection === 'betaalmethoden' ? (
                              <label className="relative inline-flex cursor-pointer items-center">
                                <input
                                  type="checkbox"
                                  checked={bookingEditData.payment_providers?.[methodKey] || false}
                                  onChange={(e) => {
                                    setBookingEditData({
                                      ...bookingEditData,
                                      payment_providers: {
                                        ...(bookingEditData.payment_providers || {}),
                                        [methodKey]: e.target.checked,
                                      },
                                    });
                                  }}
                                  className="peer sr-only"
                                />
                                <div className="peer h-6 w-11 rounded-full bg-gray-200 peer-checked:bg-yellow-400 peer-focus:ring-4 peer-focus:ring-yellow-300 peer-focus:outline-none after:absolute after:top-[2px] after:left-[2px] after:h-5 after:w-5 after:rounded-full after:border after:border-gray-300 after:bg-white after:transition-all after:content-[''] peer-checked:after:translate-x-full peer-checked:after:border-white"></div>
                              </label>
                            ) : (
                              <div className="flex items-center">
                                <div
                                  className={`h-6 w-11 rounded-full ${getMergedSetting('payment_providers', 'payment_providers_default', {})?.[methodKey] ? 'bg-yellow-400' : 'bg-gray-200'}`}
                                >
                                  <div
                                    className={`mt-0.5 ml-0.5 h-5 w-5 rounded-full bg-white transition-transform ${getMergedSetting('payment_providers', 'payment_providers_default', {})?.[methodKey] ? 'translate-x-5' : ''}`}
                                  ></div>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      },
                    )}
                  </div>
                </div>

                {/* Reisinformatie Section */}
                <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
                  <div className="mb-4 flex items-center justify-between">
                    <div className="flex items-center space-x-3">
                      <SectionTitle title="Reisinformatie" />
                      {editingBookingSection !== 'reisinformatie' && (
                        <EditButton
                          onClick={() => {
                            setEditingBookingSection('reisinformatie');
                            // Always check if we need to resolve the template
                            const tripSettings = bookingSettings?.trip_settings || {};
                            const currentOverride = tripSettings.longinfo_override as
                              | string
                              | undefined;

                            // If no override exists, resolve template from organization settings
                            if (!currentOverride || currentOverride.trim() === '') {
                              // Trigger smart prefill to resolve template
                              performSmartPrefill(false);
                            } else {
                              // Use existing override (but check if it needs resolving)
                              // If it contains template variables, resolve it
                              if (currentOverride.includes('{{')) {
                                const template = currentOverride;
                                const flights = bookingSettings?.flights || trip?.flights || [];
                                const accommodations =
                                  bookingSettings?.accommodations || trip?.accommodations || [];
                                const extras = getMergedSetting(
                                  'extras_config_override',
                                  'extras_config',
                                  [],
                                );
                                const extrasArray = Array.isArray(extras) ? extras : [];

                                const resolvedText = resolveTripTemplate(
                                  template,
                                  trip,
                                  accommodations,
                                  flights,
                                  extrasArray,
                                );
                                setBookingEditData({
                                  longinfo_override: resolvedText,
                                });
                              } else {
                                // Already resolved, use as is
                                setBookingEditData({
                                  longinfo_override: currentOverride,
                                });
                              }
                            }
                          }}
                        />
                      )}
                    </div>
                    {editingBookingSection === 'reisinformatie' && (
                      <div className="flex space-x-2">
                        <button
                          onClick={() => {
                            setEditingBookingSection(null);
                            setBookingEditData({});
                          }}
                          className="rounded border border-yellow-400 bg-white px-4 py-2 text-sm text-yellow-400 transition-colors hover:bg-yellow-50"
                        >
                          Annuleer
                        </button>
                        <button
                          onClick={saveBookingSettings}
                          disabled={bookingSettingsSaving}
                          className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:opacity-50"
                        >
                          {bookingSettingsSaving ? 'Opslaan...' : 'Opslaan'}
                        </button>
                      </div>
                    )}
                  </div>

                  {editingBookingSection === 'reisinformatie' ? (
                    <RichTextEditor
                      ref={reisinformatieEditorRef}
                      content={bookingEditData.longinfo_override || ''}
                      onChange={(html) =>
                        setBookingEditData({
                          ...bookingEditData,
                          longinfo_override: html,
                        })
                      }
                    >
                      <div className="mb-2">
                        <div className="mb-2 flex items-center justify-between">
                          <label className="block text-sm font-medium text-gray-700">
                            Variabelen invoegen:
                          </label>
                          <button
                            type="button"
                            onClick={handleResetToTemplate}
                            className="flex items-center space-x-1 text-xs text-gray-600 transition-colors hover:text-gray-800"
                            title="Reset naar sjabloon"
                          >
                            <svg
                              className="h-4 w-4"
                              fill="none"
                              stroke="currentColor"
                              viewBox="0 0 24 24"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                              />
                            </svg>
                            <span>Reset naar sjabloon</span>
                          </button>
                        </div>
                        <TemplateVariableToolbar onInsert={handleInsertTemplateVariable} />
                        <p className="mt-2 text-xs text-gray-500">
                          Klik op een variabele om deze in te voegen op de cursor positie in de
                          editor hierboven.
                        </p>
                      </div>
                    </RichTextEditor>
                  ) : (
                    <div
                      className="border-b border-dashed border-yellow-400 pb-1 text-gray-600"
                      dangerouslySetInnerHTML={{
                        __html: (() => {
                          // Get the value to display
                          const tripSettings = bookingSettings?.trip_settings || {};
                          const orgSettings = bookingSettings?.org_settings || {};
                          const displayValue = (tripSettings.longinfo_override ||
                            orgSettings.longinfo_default ||
                            '') as string;

                          // If it contains template variables and we have trip data, resolve it
                          if (displayValue && displayValue.includes('{{') && trip) {
                            const flights = bookingSettings?.flights || trip?.flights || [];
                            const accommodations =
                              bookingSettings?.accommodations || trip?.accommodations || [];
                            const extras = getMergedSetting(
                              'extras_config_override',
                              'extras_config',
                              [],
                            );
                            const extrasArray = Array.isArray(extras) ? extras : [];
                            return (
                              resolveTripTemplate(
                                displayValue,
                                trip,
                                accommodations,
                                flights,
                                extrasArray,
                              ) || '-'
                            );
                          }

                          return displayValue || '-';
                        })(),
                      }}
                    />
                  )}
                </div>

                {/* Veelgestelde vragen Section */}
                <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
                  <div className="mb-4 flex items-center justify-between">
                    <div className="flex items-center space-x-3">
                      <SectionTitle title="Veelgestelde vragen" />
                      {editingBookingSection !== 'faq' && (
                        <EditButton
                          onClick={() => {
                            setEditingBookingSection('faq');
                            const faq = getMergedSetting('faq', 'faq_default', []);
                            // Normalize FAQ items: ensure each has an id for frontend tracking
                            const normalizedFaq = Array.isArray(faq)
                              ? faq.map((item: FaqItem, index: number) => ({
                                  id:
                                    item.id ||
                                    `faq_${Date.now()}_${index}_${Math.random().toString(36).substr(2, 9)}`,
                                  order: item.order !== undefined ? item.order : index + 1,
                                  question: item.question || '',
                                  answer: item.answer || '',
                                }))
                              : [];
                            setBookingEditData({
                              faq: normalizedFaq,
                            });
                          }}
                        />
                      )}
                    </div>
                    {editingBookingSection === 'faq' && (
                      <div className="flex space-x-2">
                        <button
                          onClick={() => {
                            setEditingBookingSection(null);
                            setBookingEditData({});
                          }}
                          className="rounded border border-yellow-400 bg-white px-4 py-2 text-sm text-yellow-400 transition-colors hover:bg-yellow-50"
                        >
                          Annuleer
                        </button>
                        <button
                          onClick={saveBookingSettings}
                          disabled={bookingSettingsSaving}
                          className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:opacity-50"
                        >
                          {bookingSettingsSaving ? 'Opslaan...' : 'Opslaan'}
                        </button>
                      </div>
                    )}
                  </div>

                  {editingBookingSection === 'faq' ? (
                    <div className="space-y-4">
                      <div className="mb-2 flex items-center justify-end">
                        <button
                          type="button"
                          onClick={handleResetFaqToTemplate}
                          className="flex items-center space-x-1 text-xs text-gray-600 transition-colors hover:text-gray-800"
                          title="Reset naar sjabloon"
                        >
                          <svg
                            className="h-4 w-4"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                            />
                          </svg>
                          <span>Reset naar sjabloon</span>
                        </button>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="min-w-full">
                          <thead>
                            <tr className="border-b border-gray-200">
                              <th className="px-4 py-2 text-left font-bold text-gray-800">
                                Volgorde
                              </th>
                              <th className="px-4 py-2 text-left font-bold text-gray-800">Vraag</th>
                              <th className="px-4 py-2 text-left font-bold text-gray-800">
                                Antwoord
                              </th>
                              <th className="px-4 py-2 text-left font-bold text-gray-800">
                                Acties
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {bookingEditData.faq &&
                            Array.isArray(bookingEditData.faq) &&
                            bookingEditData.faq.length > 0 ? (
                              bookingEditData.faq.map((faq: FaqItem, index: number) => (
                                <tr key={faq.id || index} className="border-b border-gray-100">
                                  <td className="px-4 py-2">
                                    <InputField
                                      type="number"
                                      value={faq.order !== undefined ? faq.order : index + 1}
                                      onChange={(value) => {
                                        const updated = [...(bookingEditData.faq || [])];
                                        updated[index] = {
                                          ...updated[index],
                                          order: parseInt(value) || index + 1,
                                        };
                                        setBookingEditData({ ...bookingEditData, faq: updated });
                                      }}
                                    />
                                  </td>
                                  <td className="px-4 py-2">
                                    <InputField
                                      type="text"
                                      value={faq.question || ''}
                                      onChange={(value) => {
                                        const updated = [...(bookingEditData.faq || [])];
                                        updated[index] = { ...updated[index], question: value };
                                        setBookingEditData({ ...bookingEditData, faq: updated });
                                      }}
                                    />
                                  </td>
                                  <td className="px-4 py-2">
                                    <InputField
                                      type="text"
                                      value={faq.answer || ''}
                                      onChange={(value) => {
                                        const updated = [...(bookingEditData.faq || [])];
                                        updated[index] = { ...updated[index], answer: value };
                                        setBookingEditData({ ...bookingEditData, faq: updated });
                                      }}
                                    />
                                  </td>
                                  <td className="px-4 py-2">
                                    <button
                                      onClick={() => {
                                        const updated = [...(bookingEditData.faq || [])];
                                        updated.splice(index, 1);
                                        setBookingEditData({ ...bookingEditData, faq: updated });
                                      }}
                                      className="text-red-500 transition-colors hover:text-red-700"
                                      title="Verwijderen"
                                    >
                                      <svg
                                        className="h-5 w-5"
                                        fill="none"
                                        stroke="currentColor"
                                        viewBox="0 0 24 24"
                                      >
                                        <path
                                          strokeLinecap="round"
                                          strokeLinejoin="round"
                                          strokeWidth={2}
                                          d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                                        />
                                      </svg>
                                    </button>
                                  </td>
                                </tr>
                              ))
                            ) : (
                              <tr>
                                <td colSpan={4} className="px-4 py-4 text-center text-gray-500">
                                  Geen FAQ&apos;s geconfigureerd
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                      <button
                        onClick={() => {
                          const currentConfig = bookingEditData.faq || [];
                          const newFaq = {
                            id: `faq_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
                            order:
                              currentConfig.length > 0
                                ? Math.max(
                                    ...currentConfig.map((faqItem: FaqItem) => faqItem.order || 0),
                                  ) + 1
                                : currentConfig.length + 1,
                            question: '',
                            answer: '',
                          };
                          setBookingEditData({
                            ...bookingEditData,
                            faq: [...currentConfig, newFaq],
                          });
                        }}
                        className="mt-4 flex items-center space-x-2 rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500"
                      >
                        <svg
                          className="h-5 w-5"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M12 4v16m8-8H4"
                          />
                        </svg>
                        <span>+ Vraag toevoegen</span>
                      </button>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="min-w-full">
                        <thead>
                          <tr className="border-b border-gray-200">
                            <th className="px-4 py-2 text-left font-bold text-gray-800">
                              Volgorde
                            </th>
                            <th className="px-4 py-2 text-left font-bold text-gray-800">Vraag</th>
                            <th className="px-4 py-2 text-left font-bold text-gray-800">
                              Antwoord
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {(() => {
                            const faq = getMergedSetting('faq', 'faq_default', []);
                            return Array.isArray(faq) && faq.length > 0 ? (
                              faq.map((faqItem: FaqItem, index: number) => (
                                <tr key={index} className="border-b border-gray-100">
                                  <td className="px-4 py-2 text-gray-600">
                                    {faqItem.order || index + 1}
                                  </td>
                                  <td className="px-4 py-2 text-gray-600">
                                    {faqItem.question || '-'}
                                  </td>
                                  <td className="px-4 py-2 text-gray-600">
                                    {faqItem.answer || '-'}
                                  </td>
                                </tr>
                              ))
                            ) : (
                              <tr>
                                <td colSpan={3} className="px-4 py-4 text-center text-gray-500">
                                  Geen FAQ&apos;s geconfigureerd
                                </td>
                              </tr>
                            );
                          })()}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </PageContainer>

      {/* Delete Confirmation Modal */}
      <ConfirmationModal
        isOpen={showDeleteModal}
        title="Reis Verwijderen"
        message="Weet je zeker dat je deze reis wilt verwijderen? Dit kan niet ongedaan worden gemaakt. Typ 'verwijder' om te bevestigen."
        confirmationText="verwijder"
        requireTextInput={true}
        onConfirm={handleConfirmDelete}
        onCancel={handleCancelDelete}
        confirmButtonText="Verwijderen"
        cancelButtonText="Annuleren"
      />

      {/* Schedule Overwrite Confirmation Modal */}
      <ConfirmationModal
        isOpen={showScheduleOverwriteModal}
        title="Reisschema Overschrijven"
        message="Er is al een schema aangemaakt voor deze reis. Wil je het overschrijven?"
        confirmationText=""
        onConfirm={handleOverwriteSchedule}
        onCancel={() => setShowScheduleOverwriteModal(false)}
        confirmButtonText="Overschrijven"
        cancelButtonText="Annuleren"
        requireTextInput={false}
      />

      {/* Zero Price Confirmation Modal */}
      <ConfirmationModal
        isOpen={showZeroPriceModal}
        title="Kamerprijs op €0 zetten?"
        message="Je hebt kamertypes met een prijs van €0,00. Deze worden niet getoond op de boekingspagina. Wil je doorgaan?"
        onConfirm={confirmZeroPriceUpdate}
        onCancel={cancelZeroPriceUpdate}
        confirmButtonText="Bevestig"
        cancelButtonText="Annuleer"
        isLoading={bookingSettingsSaving}
      />

      {/* Pilgrim Import Modal */}
      {trip && user && (
        <PilgrimImportModal
          isOpen={showImportModal}
          onClose={() => setShowImportModal(false)}
          tripId={trip.id}
          organisatieId={user.organisatie_id!}
          onImportComplete={loadTrip}
        />
      )}

      {/* Add Pilgrim Choice Modal */}
      <StandardModal
        isOpen={showAddPilgrimChoiceModal}
        title="Pelgrim toevoegen aan reis"
        onClose={handleCloseChoiceModal}
        showCloseButton={false}
      >
        <div className="text-center">
          <p className="mb-8 text-lg text-gray-800">Hoe wil je pelgrims toevoegen aan deze reis?</p>

          <div className="flex justify-center space-x-4">
            <button
              onClick={handleManualAddChoice}
              className="min-w-[180px] rounded-lg bg-yellow-500 px-8 py-3 font-medium text-white transition-colors hover:bg-yellow-600"
            >
              Handmatig toevoegen
            </button>
            <button
              onClick={handleImportChoice}
              className="min-w-[180px] rounded-lg border-2 border-yellow-500 bg-white px-8 py-3 font-medium text-yellow-500 transition-colors hover:bg-yellow-50"
            >
              Importeren
            </button>
          </div>
        </div>
      </StandardModal>

      {/* Manual Add Pilgrim Modal */}
      <StandardModal
        isOpen={showManualAddModal}
        title="Pelgrim toevoegen aan reis"
        onClose={handleCloseManualAddModal}
        showCloseButton={false}
      >
        {availablePilgrims.length === 0 ? (
          <p className="text-center text-lg text-gray-800">
            Alle pelgrims zijn al gekoppeld aan een reis.
          </p>
        ) : (
          <>
            <div className="mb-4">
              <input
                type="text"
                placeholder="Zoeken op naam..."
                className="w-full rounded-md border border-gray-300 p-2"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <div className="max-h-[400px] space-y-4 overflow-y-auto">
              {availablePilgrims
                .filter(
                  (pilgrim) =>
                    searchQuery === '' ||
                    `${pilgrim.voornaam} ${pilgrim.achternaam}`
                      .toLowerCase()
                      .includes(searchQuery.toLowerCase()),
                )
                .sort((pilgrimA, pilgrimB) => {
                  // Sort by voornaam (first name) A-Z
                  const nameA = (pilgrimA.voornaam || '').toLowerCase();
                  const nameB = (pilgrimB.voornaam || '').toLowerCase();
                  return nameA.localeCompare(nameB);
                })
                .map((pilgrim) => (
                  <div
                    key={pilgrim.id}
                    className="flex items-center justify-between rounded-lg border border-gray-200 p-4"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-yellow-400">
                        <span className="text-lg font-semibold text-gray-800">
                          {pilgrim.voornaam.charAt(0).toUpperCase()}
                        </span>
                      </div>
                      <div>
                        <p className="font-medium text-gray-800">
                          {pilgrim.voornaam} {pilgrim.achternaam}
                        </p>
                        <p className="text-lg text-gray-500">{pilgrim.email}</p>
                      </div>
                    </div>
                    <button
                      onClick={() => handleAddPilgrimToTrip(pilgrim.id)}
                      disabled={addingPilgrim === pilgrim.id}
                      className="rounded-lg bg-yellow-500 px-4 py-2 text-white transition-colors hover:bg-yellow-600 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {addingPilgrim === pilgrim.id ? 'Toevoegen...' : 'Toevoegen'}
                    </button>
                  </div>
                ))}
            </div>
          </>
        )}
      </StandardModal>

      {/* Refresh Groups Confirmation Modal */}
      {showRefreshGroupsModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center"
          style={{ backgroundColor: 'rgba(0, 0, 0, 0.2)' }}
          onClick={handleCancelRefreshGroups}
        >
          <div
            className="mx-4 w-full max-w-2xl rounded-2xl bg-white p-12 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="mb-8 text-center text-2xl font-semibold text-yellow-500">
              Groepen opnieuw indelen
            </h3>
            <p className="mb-12 text-center text-lg text-gray-800">
              Weet je zeker dat je alle groepen opnieuw wilt indelen? Alle bestaande groepen worden
              verwijderd en pelgrims worden opnieuw ingedeeld op basis van de huidige maximale
              groepsgrootte.
            </p>
            <div className="flex justify-center space-x-4">
              <button
                onClick={handleCancelRefreshGroups}
                disabled={refreshingGroups}
                className="min-w-[140px] rounded-lg border-2 border-yellow-500 bg-white px-8 py-3 font-medium text-yellow-500 transition-colors hover:bg-yellow-50 disabled:opacity-50"
              >
                Annuleren
              </button>
              <button
                onClick={handleConfirmRefreshGroups}
                disabled={refreshingGroups}
                className="min-w-[140px] rounded-lg bg-yellow-500 px-8 py-3 font-medium text-white transition-colors hover:bg-yellow-600 disabled:opacity-50"
              >
                {refreshingGroups ? 'Bezig...' : 'Opnieuw indelen'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Remove Pilgrim Confirmation Modal */}
      {pilgrimToRemove && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center"
          style={{ backgroundColor: 'rgba(0, 0, 0, 0.2)' }}
          onClick={handleCancelRemovePilgrim}
        >
          <div
            className="mx-4 w-full max-w-2xl rounded-2xl bg-white p-12 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Title */}
            <h3 className="mb-8 text-center text-2xl font-semibold text-yellow-500">
              Pelgrim verwijderen uit reis
            </h3>

            {/* Message */}
            <p className="mb-12 text-center text-lg text-gray-800">
              Weet je zeker dat je de pelgrim uit deze reis wilt verwijderen?
            </p>

            {/* Buttons */}
            <div className="flex justify-center space-x-4">
              <button
                onClick={handleCancelRemovePilgrim}
                disabled={removingPilgrim !== null}
                className="min-w-[140px] rounded-lg border-2 border-yellow-500 bg-white px-8 py-3 font-medium text-yellow-500 transition-colors hover:bg-yellow-50 disabled:opacity-50"
              >
                Annuleren
              </button>
              <button
                onClick={handleConfirmRemovePilgrim}
                disabled={removingPilgrim !== null}
                className="min-w-[140px] rounded-lg bg-yellow-500 px-8 py-3 font-medium text-white transition-colors hover:bg-yellow-600 disabled:opacity-50"
              >
                {removingPilgrim ? 'Verwijderen...' : 'Verwijder'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Accommodation Modal */}
      <StandardModal
        isOpen={showDeleteAccommodationModal}
        title="Accommodatie verwijderen"
        onClose={() => {
          setShowDeleteAccommodationModal(false);
          setAccommodationsToDelete([]);
          // Revert aantal_steden if user cancels
          if (editData._pendingAantalSteden) {
            setEditData({
              ...editData,
              aantal_steden: trip?.aantal_steden || 2,
              _pendingAantalSteden: undefined,
              _excessAccommodations: undefined,
            });
          }
        }}
      >
        <div className="space-y-4">
          <p className="mb-4 text-gray-700">
            Selecteer welke accommodatie(s) u wilt verwijderen. U moet{' '}
            {editData._excessAccommodations || 1} accommodatie(s) verwijderen.
          </p>
          <div className="max-h-[400px] space-y-3 overflow-y-auto">
            {(() => {
              const currentAccommodations = editData.accommodations || trip?.accommodations || [];
              return currentAccommodations.map(
                (accommodation: AccommodationDisplay, index: number) => (
                  <div
                    key={accommodation.id}
                    className={`cursor-pointer rounded-lg border-2 p-4 transition-colors ${
                      accommodationsToDelete.includes(accommodation.id)
                        ? 'border-red-500 bg-red-50'
                        : 'border-gray-200 hover:border-gray-300'
                    }`}
                    onClick={() => {
                      if (accommodationsToDelete.includes(accommodation.id)) {
                        setAccommodationsToDelete(
                          accommodationsToDelete.filter((id) => id !== accommodation.id),
                        );
                      } else {
                        setAccommodationsToDelete([...accommodationsToDelete, accommodation.id]);
                      }
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-semibold text-gray-900">
                          Stad {index + 1}: {accommodation.city || 'Niet ingevuld'}
                        </p>
                        <p className="text-sm text-gray-600">
                          Hotel: {accommodation.hotel_name || 'Niet ingevuld'}
                        </p>
                      </div>
                      <div className="ml-4 flex-shrink-0">
                        <input
                          type="checkbox"
                          checked={accommodationsToDelete.includes(accommodation.id)}
                          onChange={() => {
                            if (accommodationsToDelete.includes(accommodation.id)) {
                              setAccommodationsToDelete(
                                accommodationsToDelete.filter((id) => id !== accommodation.id),
                              );
                            } else {
                              setAccommodationsToDelete([
                                ...accommodationsToDelete,
                                accommodation.id,
                              ]);
                            }
                          }}
                          className="h-5 w-5 rounded border-gray-300 text-red-600 focus:ring-red-500"
                        />
                      </div>
                    </div>
                  </div>
                ),
              );
            })()}
          </div>
          <div className="mt-6 flex justify-end space-x-3 border-t border-gray-200 pt-4">
            <button
              onClick={() => {
                setShowDeleteAccommodationModal(false);
                setAccommodationsToDelete([]);
                // Revert aantal_steden if user cancels
                if (editData._pendingAantalSteden) {
                  setEditData({
                    ...editData,
                    aantal_steden: trip?.aantal_steden || 2,
                    _pendingAantalSteden: undefined,
                    _excessAccommodations: undefined,
                  });
                }
              }}
              className="rounded-lg border border-gray-300 px-4 py-2 text-gray-700 transition-colors hover:bg-gray-50"
            >
              Annuleren
            </button>
            <button
              onClick={() => {
                const excessCount = editData._excessAccommodations || 1;
                if (accommodationsToDelete.length !== excessCount) {
                  setError(
                    `U moet precies ${excessCount} accommodatie(s) selecteren om te verwijderen`,
                  );
                  return;
                }

                // Remove selected accommodations from editData
                const remainingAccommodations = (
                  editData.accommodations ||
                  trip?.accommodations ||
                  []
                ).filter((acc: AccommodationDisplay) => !accommodationsToDelete.includes(acc.id));

                // Mark accommodations for deletion (only if they have real IDs, not temporary ones)
                const realIdsToDelete = accommodationsToDelete.filter(
                  (id) => !id.startsWith('new-'),
                );
                setDeletedAccommodationIds(realIdsToDelete);

                // Update editData with remaining accommodations and final aantal_steden
                setEditData({
                  ...editData,
                  accommodations: remainingAccommodations,
                  aantal_steden: editData._pendingAantalSteden || editData.aantal_steden,
                  _pendingAantalSteden: undefined,
                  _excessAccommodations: undefined,
                });

                setShowDeleteAccommodationModal(false);
                setAccommodationsToDelete([]);
                setError(null);
              }}
              disabled={accommodationsToDelete.length !== (editData._excessAccommodations || 1)}
              className="rounded-lg bg-red-500 px-4 py-2 text-white transition-colors hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Verwijderen ({accommodationsToDelete.length}/{editData._excessAccommodations || 1})
            </button>
          </div>
        </div>
      </StandardModal>

      {/* --- EDIT FLIGHT MODAL --- */}
      {editingFlight && (
        <StandardModal
          title="Vlucht wijzigen"
          isOpen={!!editingFlight}
          onClose={() => setEditingFlight(null)}
          maxWidth="2xl"
          showCloseX={false}
          showCloseButton={false}
        >
          <form onSubmit={handleSaveFlight} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="mb-1 block text-base font-medium text-gray-700">Airline</label>
                <select
                  className="w-full rounded-lg border-2 border-yellow-500 px-3 py-2 focus:border-yellow-500 focus:ring-2 focus:ring-yellow-400"
                  value={editingFlight.airline}
                  onChange={(e) => setEditingFlight({ ...editingFlight, airline: e.target.value })}
                >
                  {airlines.map((airline) => (
                    <option key={airline.value} value={airline.value}>
                      {airline.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-base font-medium text-gray-700">
                  Vluchtnummer
                </label>
                <input
                  type="text"
                  className="w-full rounded-lg border-2 border-yellow-500 px-3 py-2 focus:border-yellow-500 focus:ring-2 focus:ring-yellow-400"
                  value={editingFlight.flight_number}
                  onChange={(e) =>
                    setEditingFlight({ ...editingFlight, flight_number: e.target.value })
                  }
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="mb-1 block text-base font-medium text-gray-700">
                  Vertrektijd
                </label>
                <input
                  type="time"
                  className="w-full rounded-lg border-2 border-yellow-500 px-3 py-2 focus:border-yellow-500 focus:ring-2 focus:ring-yellow-400"
                  value={editingFlight.departure_time}
                  onChange={(e) =>
                    setEditingFlight({ ...editingFlight, departure_time: e.target.value })
                  }
                />
              </div>
              <div>
                <label className="mb-1 block text-base font-medium text-gray-700">
                  Aankomsttijd
                </label>
                <input
                  type="time"
                  className="w-full rounded-lg border-2 border-yellow-500 px-3 py-2 focus:border-yellow-500 focus:ring-2 focus:ring-yellow-400"
                  value={editingFlight.arrival_time}
                  onChange={(e) =>
                    setEditingFlight({ ...editingFlight, arrival_time: e.target.value })
                  }
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-base font-medium text-gray-700">
                Vertrek luchthaven
              </label>
              <select
                className="w-full rounded-lg border-2 border-yellow-500 px-3 py-2 focus:border-yellow-500 focus:ring-2 focus:ring-yellow-400"
                value={editingFlight.departure_airport}
                onChange={(e) =>
                  setEditingFlight({ ...editingFlight, departure_airport: e.target.value })
                }
              >
                {airports.map((airport) => (
                  <option key={airport.value} value={airport.value}>
                    {airport.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-base font-medium text-gray-700">
                Aankomst luchthaven
              </label>
              <select
                className="w-full rounded-lg border-2 border-yellow-500 px-3 py-2 focus:border-yellow-500 focus:ring-2 focus:ring-yellow-400"
                value={editingFlight.arrival_airport}
                onChange={(e) =>
                  setEditingFlight({ ...editingFlight, arrival_airport: e.target.value })
                }
              >
                {airports.map((airport) => (
                  <option key={airport.value} value={airport.value}>
                    {airport.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="mt-6 flex justify-end gap-3 pt-4">
              <button
                type="button"
                onClick={() => setEditingFlight(null)}
                className="rounded-lg border-2 border-yellow-500 bg-white px-4 py-2 font-medium text-yellow-500 transition-colors hover:bg-yellow-50"
              >
                Annuleren
              </button>
              <button
                type="submit"
                disabled={isSavingFlight}
                className="rounded-lg bg-yellow-400 px-4 py-2 font-medium text-gray-900 transition-colors hover:bg-yellow-500 disabled:opacity-50"
              >
                {isSavingFlight ? 'Opslaan...' : 'Opslaan'}
              </button>
            </div>
          </form>
        </StandardModal>
      )}
    </div>
  );
}
