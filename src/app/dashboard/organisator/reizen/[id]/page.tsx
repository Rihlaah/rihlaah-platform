'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import { useParams, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { useQueryClient } from '@tanstack/react-query';
import { Plane } from 'lucide-react';

import { isUnauthorizedFailure } from '@/lib/auth/session-guard';
import { pilgrimHasExtra } from '@/lib/booking-extras/trip-extras-list';
import {
  applyExtraCategory,
  bookingSettingsErrorMessage,
  extraCategoryLabel,
  extrasHaveValidCategories,
  isUpgradeExtra,
  personTypesHaveValidCategories,
  resolveMaxPerPerson,
  upgradeExtrasHaveHotel,
  withCompleteAgeBounds,
  withExplicitMaxPerPerson,
} from '@/lib/booking-settings/booking-categories';
import {
  faqGroupsIn,
  newFaqRowId,
  toEditableFaqItems,
  toSavedFaqItems,
} from '@/lib/booking-settings/trip-faq-items';
import { withUpdatedModalConfig } from '@/lib/booking-settings/trip-photo-lists';
import { removeTripPhotosFromStorage } from '@/lib/booking-settings/trip-photo-upload';
import {
  editableTextItems,
  findTextItemsProblem,
  MAX_TEXT_ITEMS,
  tripOwnTextItems,
  withSavedTextItems,
} from '@/lib/booking-settings/trip-text-items';
import { findVideoUrlProblem, withSavedVideoUrl } from '@/lib/booking-settings/trip-video';
import {
  newTripService,
  pilgrimService,
  roomAssignmentService,
  roomTypeCountsService,
  tripService,
} from '@/lib/database';
import { buildArchivedTripNameUpdate } from '@/lib/helpers/archived-trip-edits';
import { formatGroupGuideNames } from '@/lib/helpers/group-guides';
import {
  PAYMENT_REMINDER_DAYS_ERROR,
  PAYMENT_REMINDER_DAYS_FIELD,
  stepPaymentReminderDays,
} from '@/lib/helpers/payment-reminder-days';
import { hasRole } from '@/lib/helpers/role-utils';
import {
  assertUpgradeHotelsChosen,
  deleteStays,
  saveTripStays,
  UpgradeHotelMissingError,
} from '@/lib/helpers/save-trip-stays';
import { isTripArchived } from '@/lib/helpers/trip-archive';
import { hasTripDeparted } from '@/lib/helpers/trip-departure';
import { calculateTripStatus, getTripStatusColor } from '@/lib/helpers/trip-utils';
import { appLocaleHeaders } from '@/lib/i18n/browser-locale';
import { formatCurrency as formatCurrencyForLocale } from '@/lib/i18n/format';
import { queryKeys } from '@/lib/query-keys';
import { HotelInUseError, upgradeHotelErrorKey } from '@/lib/repositories/upgrade-hotel-repository';
import { resolveRoomTypeImageUrl } from '@/lib/services/booking/room-type-image-resolver';
import { applyChangedRoomPhotos } from '@/lib/services/booking/room-type-photo-save';
import {
  EditConflictError,
  localizeRefusalText,
  TripArchivedError,
  TripPilgrimBookedError,
  tripRefusalErrorText,
} from '@/lib/services/trip/trip-refusals';
import { withSelectedOrganization } from '@/lib/storage/organization-storage';
import { supabase } from '@/lib/supabase/client';
import { withFunctionRegion } from '@/lib/supabase/function-region';
import {
  normalizePersonType,
  parsePersonsConfig,
  validatePersonType,
} from '@/lib/types/person-type';
import {
  accommodationLinkPayload,
  cityOptions,
  hotelOptions,
  stayHotelImageUrl,
} from '@/lib/utils/accommodation-options';
import { formatDateNumeric, formatDateShortWeekday } from '@/lib/utils/date-time';
import {
  airlineOptions,
  airportLabel,
  airportOptions,
  nonEmptyFlightReferenceIds,
  withPlaceholderOption,
} from '@/lib/utils/flight-options';
import { flightZonePayload, zonePatchForAirport } from '@/lib/utils/flight-zones';
import { bookingsDecideRooms } from '@/lib/utils/room-count-mode';
import { resolveTripTemplate } from '@/lib/utils/template-utils';
import { readDeviceTimeZone } from '@/lib/utils/time-zone/device-time-zone';
import {
  resolveAccommodationFormZone,
  resolveTransportFormZone,
  withStorableZone,
  zoneFieldPayload,
} from '@/lib/utils/time-zone/item-zones';
import { findStayZone } from '@/lib/utils/time-zone/stay-zone';
import { summarizeConfirmedBookings } from '@/lib/utils/trip-booking-stats';
import { isHajjTrip } from '@/lib/utils/trip-type';
import { standardHotels } from '@/lib/utils/upgrade-hotels';
import { isUuid } from '@/lib/utils/uuid';
import AppStatusCell from '@/components/app-access/AppStatusCell';
import AppStatusFilter from '@/components/app-access/AppStatusFilter';
import TripAppAccessRow from '@/components/app-access/TripAppAccessRow';
import TemplateVariableToolbar from '@/components/booking/TemplateVariableToolbar';
import DashboardTable, { type Column } from '@/components/dashboard/DashboardTable';
import ExtraFilterSelect from '@/components/dashboard/ExtraFilterSelect';
import {
  GuideListExplanation,
  GuideListReadValue,
  GuideListToggle,
} from '@/components/dashboard/GuideListToggle';
import NoAccountPagesNotice from '@/components/dashboard/NoAccountPagesNotice';
import PageNumberPagination from '@/components/dashboard/PageNumberPagination';
import PilgrimExtrasCell from '@/components/dashboard/PilgrimExtrasCell';
import RecordNotFound from '@/components/dashboard/RecordNotFound';
import {
  TripPilgrimBookingCell,
  TripPilgrimRemoveAction,
} from '@/components/dashboard/TripPilgrimBooking';
import DataField from '@/components/forms/DataField';
import InputField from '@/components/forms/InputField';
import SelectField from '@/components/forms/SelectField';
import HajjReadOnlyNotice from '@/components/hajj/trips/HajjReadOnlyNotice';
import HajjRemovePilgrimDialog from '@/components/hajj/trips/HajjRemovePilgrimDialog';
import TripTypeBadge from '@/components/hajj/trips/TripTypeBadge';
import OrganizerHeader from '@/components/layout/OrganizerHeader';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import SectionTitle from '@/components/layout/SectionTitle';
import ConfirmationModal from '@/components/modals/ConfirmationModal';
import StandardModal from '@/components/modals/StandardModal';
import BookingAddressRows from '@/components/organizer/booking-settings/BookingAddressRows';
import ExtraCategorySelect from '@/components/organizer/booking-settings/ExtraCategorySelect';
import ExtraMaxPerPersonSelect from '@/components/organizer/booking-settings/ExtraMaxPerPersonSelect';
import ExtraMaxPerPersonValue from '@/components/organizer/booking-settings/ExtraMaxPerPersonValue';
import FaqGroupInput, {
  FaqGroupOptions,
} from '@/components/organizer/booking-settings/FaqGroupInput';
import { TripSpokenLanguagesSection } from '@/components/organizer/booking-settings/SpokenLanguagesSettingsSections';
import TripCoverPhotosField from '@/components/organizer/booking-settings/TripCoverPhotosField';
import TripGalleryPhotosCard from '@/components/organizer/booking-settings/TripGalleryPhotosCard';
import TripTextsField from '@/components/organizer/booking-settings/TripTextsField';
import CreateGroupModal from '@/components/organizer/CreateGroupModal';
import ExportsCard from '@/components/organizer/exports/ExportsCard';
import { buildExportRows } from '@/components/organizer/exports/TripExportRows';
import FlightEndTime from '@/components/organizer/FlightEndTime';
import FlightZoneField from '@/components/organizer/FlightZoneField';
import HotelStandardImage from '@/components/organizer/HotelStandardImage';
import OnlineBookableToggle from '@/components/organizer/OnlineBookableToggle';
import PaymentReminderDaysRow from '@/components/organizer/PaymentReminderDaysRow';
import PersonTypeEditRow from '@/components/organizer/person-type/PersonTypeEditRow';
import PersonTypeReadRow from '@/components/organizer/person-type/PersonTypeReadRow';
import TripRoomRunButton from '@/components/organizer/trip-room-run/TripRoomRunButton';
import TripCreatedByLabel from '@/components/organizer/TripCreatedByLabel';
import TripLeadGuideField from '@/components/organizer/TripLeadGuideField';
import { UpgradeWholeBookingHint } from '@/components/organizer/upgrade-hotel/ExtraTemplateStatus';
import HotelInUseDialog from '@/components/organizer/upgrade-hotel/HotelInUseDialog';
import StayRoomCards from '@/components/organizer/upgrade-hotel/StayRoomCards';
import StayUpgradeHotels from '@/components/organizer/upgrade-hotel/StayUpgradeHotels';
import UpgradeHotelField from '@/components/organizer/upgrade-hotel/UpgradeHotelField';
import PieChart from '@/components/PieChart';
import DatedPlaceTime from '@/components/time-zone/DatedPlaceTime';
import TimeZoneSelect from '@/components/time-zone/TimeZoneSelect';
import TripSchedule from '@/components/TripSchedule';
import EditButton from '@/components/ui/EditButton';
import RichTextEditor from '@/components/ui/RichTextEditor';
import { useCurrentUser } from '@/hooks/queries/useCurrentUser';
import { useCreateGroup } from '@/hooks/queries/useGroups';
import { useGuides } from '@/hooks/queries/useGuides';
import {
  useActiveAccommodations,
  useActiveAirlines,
  useActiveAirports,
  useActiveCities,
} from '@/hooks/queries/useReferenceData';
import {
  useDeleteTrip,
  useMedicalNeeds,
  useRefreshGroups,
  useRoomOccupancy,
  useTripDetails,
  useTripSchedule,
} from '@/hooks/queries/useTrips';
import { useAppLocale } from '@/hooks/useAppLocale';
import { useBookingSettingsMessage } from '@/hooks/useBookingSettingsMessage';
import { useDashboardGuard } from '@/hooks/useDashboardGuard';
import { useHajjDeleteTripMessage } from '@/hooks/useHajjDeleteTripMessage';
import { useHajjTraveller } from '@/hooks/useHajjTraveller';
import { useLeftToRight } from '@/hooks/useMoney';
import { useRemovedTripPhotoUrls } from '@/hooks/useRemovedTripPhotoUrls';
import { useSessionGuard } from '@/hooks/useSessionGuard';
import { useSingleRun } from '@/hooks/useSingleRun';
import { useTripAppStatuses } from '@/hooks/useTripAppStatuses';
import { useTripExtrasFilter } from '@/hooks/useTripExtrasFilter';
import { useUpgradeHotelPrices } from '@/hooks/useUpgradeHotelPrices';

import type { RichTextEditorRef } from '@/components/ui/RichTextEditor';
import type { ExtraCategory, ExtraMaxPerPerson } from '@/lib/booking-settings/booking-categories';
import type { StayWriter } from '@/lib/helpers/save-trip-stays';
import type { Translate } from '@/lib/i18n/translate';
import type { HotelReferences } from '@/lib/repositories/upgrade-hotel-repository';
import type { ActivityData } from '@/lib/services/trip/trip-schedule-service';
import type {
  Booking,
  Pilgrim,
  RoomAssignment,
  RoomTypeCount,
  TripAccommodation,
  TripFlight,
  TripWithDetails,
} from '@/lib/types';
import type { PersonTypeConfigInput } from '@/lib/types/person-type';
import type { PilgrimWithGroup } from '@/lib/types/pilgrim';
import type { SelectOption } from '@/lib/utils/accommodation-options';

interface RoomOccupancyRoom {
  id: string;
  room_number: string;
  room_type: string;
  places: number;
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
  wheelchair: number;
}

interface MedicalNeedsData {
  totalPilgrims: number;
  medicalConditions: MedicalConditionCount[];
  mobilityNeeds: MobilityNeeds;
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

interface ExtraConfigItem {
  id?: string;
  code?: string;
  category?: ExtraCategory | null;
  max_per_person?: ExtraMaxPerPerson;
  /** Card #801: the upgrade hotel a Hotel-upgrade extra books. */
  trip_accommodation_id?: string;
  name?: string;
  text_field_1?: string;
  text_field_2?: string;
  text_field_3?: string;
  price_per_person?: number;
  order?: number;
  image_url?: string | null;
  show_in_guide_pilgrim_list?: boolean;
}

interface FaqItem {
  id?: string;
  order?: number;
  question?: string;
  answer?: string;
  category?: string | null;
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
  /** Card #854: first night the room is needed; null = the check-in date. */
  first_night_date?: string | null;
  check_out_date?: string;
  check_in_time?: string;
  check_out_time?: string;
  /** IANA zone of the stay; '' while the form has no zone for it yet. */
  time_zone?: string | null;
  accommodation_id?: string | null;
  /** Card #801: set on an upgrade hotel. */
  upgrade_of_id?: string | null;
}

interface AccommodationHotelRowState {
  currentCityName: string;
  currentHotelName: string;
  hotelSelectOptions: SelectOption[];
  showNoHotelsMessage: boolean;
}

interface SavePayload {
  room_types?: RoomConfigTemplate[];
  roomtypes_config_override?: RoomConfigTemplate[];
  persons_config_override?: PersonTypeConfigInput[];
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
  persons_config_override?: PersonTypeConfigInput[];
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
  slug?: string;
}

interface BookingWithPilgrims extends Booking {
  booking_pilgrims?: { id: string }[];
}

// Only send the slug when it actually changed to a non-empty value.
function normalizeSlugForSave(
  payload: SavePayload,
  currentTrip: { slug?: string | null } | null,
): void {
  if (typeof payload.slug !== 'string') {
    return;
  }
  const trimmedSlug = payload.slug.trim();
  if (!trimmedSlug || trimmedSlug === currentTrip?.slug) {
    delete payload.slug;
  } else {
    payload.slug = trimmedSlug;
  }
}

// Card #579: a departed trip is always saved as not bookable.
function seedTripIsBookable(
  tripSettings: Record<string, unknown> | undefined,
  startDate: string | null | undefined,
): boolean {
  return !hasTripDeparted(startDate) && Boolean(tripSettings?.trip_is_bookable);
}

function buildBookableEditSeed(
  tripSettings: Record<string, unknown> | undefined,
  currentTrip: { slug?: string | null; start_date?: string | null } | null,
): BookingEditRecord {
  return {
    enable_booking_url: (tripSettings?.enable_booking_url as boolean) || false,
    trip_is_bookable: seedTripIsBookable(tripSettings, currentTrip?.start_date),
    is_sold_out: (tripSettings?.is_sold_out as boolean) || false,
    slug: currentTrip?.slug || '',
  };
}

// The stored payment method names double as setting keys; only their label is translated.
const PAYMENT_METHOD_LABEL_KEYS: Record<string, string> = {
  IDEAL: 'ideal',
  Bancontact: 'bancontact',
  'Credit-/Debetkaarten (EER)': 'cards',
  'Contante betaling': 'cash',
};

// The stored transport types are Dutch words; only the label shown for one is translated.
const TRANSPORT_TYPE_KEYS: Record<string, string> = {
  Bus: 'bus',
  Trein: 'train',
  Taxi: 'taxi',
  'Privé auto': 'privateCar',
};

function transportTypeLabel(transportType: string, translate: Translate): string {
  const key = TRANSPORT_TYPE_KEYS[transportType];
  return key ? translate(`transport.types.${key}`) : transportType;
}

function isForeignOrgTrip(
  tripData: { organization_id?: string | null } | null | undefined,
  userOrganizationId: string | null | undefined,
): boolean {
  if (!userOrganizationId || !tripData?.organization_id) {
    return false;
  }
  return tripData.organization_id !== userOrganizationId;
}

// Trip settings whose window shifts pilgrim activation/deactivation timing —
// a change here can move pilgrims in or out of their activation window.
// The moment access starts is saved by TripAppAccessRow (card #825).
const WINDOW_AFFECTING_TRIP_SETTINGS = new Set(['auto_deactivate_pilgrims_days_after_trip']);

function tripSettingErrorMessage(error: unknown, translate: Translate): string {
  if (error instanceof Error && error.message === PAYMENT_REMINDER_DAYS_ERROR) {
    return translate('errors.paymentReminderInvalid');
  }
  return translate('errors.settingUpdateFailed');
}

// Fire-and-forget: asks the Edge Function to re-check this trip's pilgrims
// after a manual change that could move the activation window. Never blocks
// the UI and never surfaces an error — the nightly cron self-heals anything
// missed here.
function requestPilgrimReconcile(tripId: string): void {
  void fetch(`/api/trips/${tripId}/reconcile-pilgrims`, { method: 'POST' }).catch(() => {});
}

// Must match the trip_pilgrims.room_type_booked CHECK constraint.
// Same look as the other field labels of the stay and transport forms.
const TRIP_FORM_LABEL_CLASS = 'mb-1 block text-lg font-bold text-gray-900';

const ROOM_TYPES_BOOKED_ALLOWED = ['1-persoons', '2-persoons', '3-persoons', '4-persoons'];

// Room types this trip's accommodations actually offer for booking, so the
// manual-add modal only lists options the organizer could pick on the
// booking page. Falls back to the full allowed list when nothing bookable
// has been configured yet.
function collectBookableRoomTypes(
  accommodationData: Record<string, { roomTypeCounts: RoomTypeCount[] }>,
): string[] {
  const bookableTypes = new Set<string>();
  Object.values(accommodationData).forEach(({ roomTypeCounts }) => {
    roomTypeCounts.forEach((roomTypeCount) => {
      const isBookable = Boolean((roomTypeCount as { is_bookable?: boolean }).is_bookable);
      if (isBookable && ROOM_TYPES_BOOKED_ALLOWED.includes(roomTypeCount.room_type)) {
        bookableTypes.add(roomTypeCount.room_type);
      }
    });
  });

  const matched = ROOM_TYPES_BOOKED_ALLOWED.filter((roomType) => bookableTypes.has(roomType));
  return matched.length > 0 ? matched : [...ROOM_TYPES_BOOKED_ALLOWED];
}

// Card #866: whether a hotel of the trip can be assigned; null until the room types are read.
function hasRoomAvailability(
  accommodationData: Record<string, { roomTypeCounts: RoomTypeCount[] }>,
): boolean | null {
  const hotels = Object.values(accommodationData);
  return hotels.length > 0 ? hotels.some((hotel) => hotel.roomTypeCounts.length > 0) : null;
}

function resolveTripPersonSortOrder(person: PersonTypeConfigInput, fallback: number): number {
  if (person.sortOrder !== undefined) {
    return person.sortOrder;
  }
  if (person.order !== undefined) {
    return person.order;
  }
  return fallback;
}

/**
 * Normalizes the trip's "Personen" override (or the org default it starts
 * from) into fully-populated rows for the editor: legacy items without
 * `price_rule`/`room_places`/`label_singular` get the shared defaults from
 * `normalizePersonType`, on top of this page's existing id/sortOrder
 * handling for the edit-table.
 */
export function normalizeTripPersonsConfig(rawConfig: unknown): PersonTypeConfigInput[] {
  const parsed = parsePersonsConfig(rawConfig) ?? [];
  return parsed.map((person, index) => {
    const normalized = normalizePersonType(person);
    return {
      ...normalized,
      id: person.id || `person_${Date.now()}_${index}_${Math.random().toString(36).substr(2, 9)}`,
      description: person.description || '',
      active: person.active !== undefined ? person.active : true,
      sortOrder: resolveTripPersonSortOrder(normalized, index),
      order: person.order !== undefined ? person.order : index,
    };
  });
}

/** True when every row passes `validatePersonType` — gates the Personen section save. */
export function tripPersonsAreValid(persons: PersonTypeConfigInput[]): boolean {
  return (
    persons.every((person) => validatePersonType(person).length === 0) &&
    personTypesHaveValidCategories(persons)
  );
}

function parseRoomTypePrice(priceValue: unknown): number | undefined {
  if (priceValue === undefined || priceValue === null || priceValue === '') {
    return undefined;
  }
  const parsed = parseFloat(String(priceValue));
  return isNaN(parsed) ? undefined : parsed;
}

function parseDescriptionField(value: unknown): string | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }
  return String(value).trim() || undefined;
}

/**
 * Expands each Kamertypes edit-table row into one save-payload entry per
 * underlying `room_type_counts` id, carrying price/description/visibility.
 * Capacity (`places`) is deliberately not part of the payload: it is edited
 * on the kamerindeling page only.
 */
export function expandRoomTypesForSave(roomTypes: RoomConfigTemplate[]): RoomConfigTemplate[] {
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
}

// eslint-disable-next-line complexity -- monolithic page component, will be split during architecture refactor
function TripDetailContent() {
  const translate = useTranslations('trips.detail');
  const isolate = useLeftToRight();
  const translateGuideList = useTranslations('trips.guideListToggle');
  const translateRefusals = useTranslations('trips.refusals');
  const translateCategories = useTranslations('trips.categories');
  const translateBookingMessage = useBookingSettingsMessage();
  const translateCommon = useTranslations('common');
  const translateStatus = useTranslations('trips.status');
  const translateSettings = useTranslations('trips.settings');
  const translateTimeZone = useTranslations('trips.timeZone');
  const locale = useAppLocale();
  const params = useParams();
  const router = useRouter();
  const tripId = params.id as string;
  const queryClient = useQueryClient();

  const { data: user, isPending: userPending } = useCurrentUser();
  const { data: cities = [], isPending: citiesPending } = useActiveCities();
  const { data: accommodations = [], isPending: accommodationsPending } = useActiveAccommodations();
  const referenceDataLoading = citiesPending || accommodationsPending;

  // Trip detail read is cached via useTripDetails; a local mirror (seeded by
  // the sync effect below) preserves the page's optimistic setTrip updates and
  // the IDOR guard. Refetches go through queryClient.invalidateQueries.
  const tripDetailsQuery = useTripDetails(tripId);
  const [trip, setTrip] = useState<TripWithDetails | null>(null);
  const [error, setError] = useState<string | null>(null);
  const loading = userPending || tripDetailsQuery.isPending || (!trip && !tripDetailsQuery.isError);
  // Card #506: archived (status or end date passed) trips show no edit controls.
  const tripIsArchived = isTripArchived(trip);
  // Card #766: a Hajj trip has no booking, so nothing about booking is shown or read.
  const tripIsHajj = isHajjTrip(trip);
  const translateUpgradeHotel = useTranslations('trips.upgradeHotel');
  // Card #766: an upgrade hotel is a paid booking extra, so a Hajj trip shows none.
  const hasUpgradeHotels =
    !tripIsHajj &&
    Boolean(trip?.accommodations?.some((stay: TripAccommodation) => stay.upgrade_of_id));
  const upgradeHotels = (trip?.accommodations ?? []).filter(
    (stay: TripAccommodation) => stay.upgrade_of_id,
  );
  // Why the extras cannot be saved yet, or undefined when they can.
  const extrasProblem = (extras: ExtraConfigItem[] = []): string | undefined => {
    if (!extrasHaveValidCategories(extras)) {
      return translate('bookingSettings.errors.extraCategoryRequired');
    }
    const upgradeHotelIds = upgradeHotels.map((stay: TripAccommodation) => stay.id);
    return upgradeExtrasHaveHotel(extras, upgradeHotelIds)
      ? undefined
      : translateUpgradeHotel('extraNeedsHotel');
  };
  const [hotelInUse, setHotelInUse] = useState<HotelReferences | null>(null);
  const tripHasDeparted = hasTripDeparted(trip?.start_date);

  // Scoped mutation hooks (invalidate per the README map).
  const deleteTrip = useDeleteTrip();
  const refreshGroups = useRefreshGroups(tripId);
  const createGroup = useCreateGroup(tripId);
  const guidesQuery = useGuides(trip?.organization_id ?? undefined);

  // Sub-resource reads (error-UX preserved by branching, not try/catch).
  const roomOccupancyQuery = useRoomOccupancy(tripId);
  const medicalNeedsQuery = useMedicalNeeds(tripId);
  const appStatuses = useTripAppStatuses(tripId);
  const { extrasIndex, filterOptions, selectedExtraCode, setSelectedExtraCode } =
    useTripExtrasFilter(tripId);
  const scheduleQuery = useTripSchedule(tripId);
  const [activeTab, setActiveTab] = useState<'reisinformatie' | 'statistieken' | 'boekingen'>(
    'reisinformatie',
  );
  const [accommodationData, setAccommodationData] = useState<
    Record<string, { roomTypeCounts: RoomTypeCount[]; roomAssignments: RoomAssignment[] }>
  >({});
  // Raised after an automatic run: the trip itself is unchanged, its rooms are not.
  const [roomDataVersion, setRoomDataVersion] = useState(0);
  const reloadRoomData = () => setRoomDataVersion((version) => version + 1);
  const bookableRoomTypeOptions = useMemo(
    () => collectBookableRoomTypes(accommodationData),
    [accommodationData],
  );
  const [editingSection, setEditingSection] = useState<string | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [editData, setEditData] = useState<Record<string, any>>({});
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteTripError, setDeleteTripError] = useState<string | null>(null);
  const [showManualAddModal, setShowManualAddModal] = useState(false);
  // Card #819: the last pilgrim added got no activation mail.
  const [noAccountPages, setNoAccountPages] = useState(false);
  // Card #819: why the server refused the last add, said in the dialog itself.
  const [addPilgrimRefusal, setAddPilgrimRefusal] = useState<string | null>(null);
  const [availablePilgrims, setAvailablePilgrims] = useState<Pilgrim[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [addingPilgrim, setAddingPilgrim] = useState<string | null>(null);
  const [selectedPilgrimForAdd, setSelectedPilgrimForAdd] = useState<Pilgrim | null>(null);
  const [roomTypeBookedForAdd, setRoomTypeBookedForAdd] = useState('');
  const [addPilgrimRoomTypeError, setAddPilgrimRoomTypeError] = useState<string | null>(null);
  const [showRefreshGroupsModal, setShowRefreshGroupsModal] = useState(false);
  const [removingPilgrim, setRemovingPilgrim] = useState<string | null>(null);
  const [pilgrimToRemove, setPilgrimToRemove] = useState<{ id: string; name: string } | null>(null);
  const deleteTripMessage = useHajjDeleteTripMessage(
    showDeleteModal && tripIsHajj ? (trip?.id ?? null) : null,
    translate('modals.deleteTrip.message'),
  );
  // Card #773: a traveller of a converted Hajj registration has a removal dialog of its own.
  const hajjTraveller = useHajjTraveller(
    tripIsHajj ? (trip?.id ?? null) : null,
    pilgrimToRemove?.id ?? null,
  );
  const [saving, setSaving] = useState(false);
  const [refreshingGroups, setRefreshingGroups] = useState(false);
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [showCreateGroupModal, setShowCreateGroupModal] = useState(false);

  // Accommodation deletion modal state
  const [showDeleteAccommodationModal, setShowDeleteAccommodationModal] = useState(false);
  const [accommodationsToDelete, setAccommodationsToDelete] = useState<string[]>([]);
  const [deletedAccommodationIds, setDeletedAccommodationIds] = useState<string[]>([]);

  // Room occupancy / medical needs derive from cached queries. Old code
  // swallowed fetch errors to defaults; preserved by branching on query state.
  const [selectedAccommodationId, setSelectedAccommodationId] = useState<string | null>(null);
  const roomOccupancyData: RoomOccupancyData | null =
    roomOccupancyQuery.data ?? (roomOccupancyQuery.isError ? { accommodations: [] } : null);
  const loadingRoomOccupancy = roomOccupancyQuery.isPending;
  const medicalNeedsData: MedicalNeedsData | null = medicalNeedsQuery.data ?? null;
  const loadingMedicalNeeds = medicalNeedsQuery.isPending;

  // Flight editing state
  const [editingFlight, setEditingFlight] = useState<TripFlight | null>(null);

  // Airport/airline reference data. A failed fetch degrades to an empty list:
  // the selects then only carry the placeholder plus the flight's own value.
  const { data: airportList, isLoading: isLoadingAirports } = useActiveAirports();
  const { data: airlineList, isLoading: isLoadingAirlines } = useActiveAirlines();
  const airports = airportList ?? [];
  const airlines = airlineList ?? [];
  const [isSavingFlight, setIsSavingFlight] = useState(false);
  // Set when another organiser changed the flight after this modal loaded it.
  const [flightConflictMessage, setFlightConflictMessage] = useState<string | null>(null);
  useEffect(() => {
    if (!editingFlight) {
      setFlightConflictMessage(null);
    }
  }, [editingFlight]);

  // Schedule read comes from useTripSchedule (error → null, as before).
  // loadingSchedule stays local: it drives the generate/overwrite buttons.
  const scheduleData: ActivityData[] | null = scheduleQuery.data ?? null;
  const [loadingSchedule, setLoadingSchedule] = useState(false);
  const [showScheduleOverwriteModal, setShowScheduleOverwriteModal] = useState(false);
  const [scheduleRefreshKey, setScheduleRefreshKey] = useState(0);

  // Sorting state for pilgrims table
  const [sortField, setSortField] = useState<'first_name' | 'last_name' | 'group_name'>(
    'last_name',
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
  const upgradePrices = useUpgradeHotelPrices(
    tripId,
    hasUpgradeHotels,
    `${activeTab}:${editingBookingSection}`,
  );
  const roomTypesByStay = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(accommodationData).map(([stayId, data]) => [stayId, data.roomTypeCounts]),
      ),
    [accommodationData],
  );
  const [bookingEditData, setBookingEditData] = useState<BookingEditRecord>({});
  // Cover and gallery photos taken out of a list during an edit: their files are
  // deleted after the save, and forgotten when the edit ends without a save.
  const {
    remember: rememberRemovedPhoto,
    forget: forgetRemovedPhotos,
    take: takeRemovedPhotos,
  } = useRemovedTripPhotoUrls();
  // Another section opens or the edit ends: photos taken out earlier were never saved.
  useEffect(() => {
    forgetRemovedPhotos();
  }, [editingBookingSection, forgetRemovedPhotos]);
  const [uploadingRoomTypeImages, setUploadingRoomTypeImages] = useState<Record<string, boolean>>(
    {},
  );
  const [uploadingExtraImages, setUploadingExtraImages] = useState<Record<string, boolean>>({});
  const [organizationSlug, setOrganizationSlug] = useState<string | null>(null);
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

  // Helper function to get filtered pilgrims
  const getFilteredPilgrims = () => {
    if (!trip?.pilgrims) {
      return [];
    }

    return trip.pilgrims.filter((pilgrim) => {
      if (!pilgrimHasExtra(extrasIndex, pilgrim.id, selectedExtraCode)) {
        return false;
      }
      if (!appStatuses.matches(pilgrim.id)) {
        return false;
      }
      if (!searchQuery.trim()) {
        return true;
      }

      const search = searchQuery.toLowerCase().trim();
      const first_name = (pilgrim.first_name || '').toLowerCase().trim();
      const last_name = (pilgrim.last_name || '').toLowerCase().trim();

      // Search only in first_name and last_name - must start with search term
      return first_name.startsWith(search) || last_name.startsWith(search);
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
        first_name: pilgrim.first_name || '',
        last_name: pilgrim.last_name || '',
        group_name: (pilgrim as Pilgrim & { group_name?: string }).group_name || '',
      };
      return fieldMap[sortField] ?? (pilgrim.last_name || '');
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

  // Reset to first page when sorting changes
  const handleSort = (field: 'first_name' | 'last_name' | 'group_name') => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
    setCurrentPage(1); // Reset to first page when sorting changes
  };

  useDashboardGuard();
  const sessionGuard = useSessionGuard({
    values: { editingSection, editData },
    restore: (draft) => {
      setEditingSection(draft.editingSection);
      setEditData(draft.editData);
    },
    isDirty: editingSection !== null,
  });

  // Organization slug — no matching query hook, kept as a direct read.
  useEffect(() => {
    const orgId = user?.organization_id;
    if (!orgId) {
      return;
    }
    let active = true;
    void (async () => {
      try {
        const { data: orgData } = await supabase
          .from('organizations')
          .select('slug')
          .eq('id', orgId)
          .single();
        if (active && orgData?.slug) {
          setOrganizationSlug(orgData.slug);
        }
      } catch {
        // slug is best-effort; ignore load failures
      }
    })();
    return () => {
      active = false;
    };
  }, [user?.organization_id]);

  // Seed the local trip mirror from the cached query + IDOR guard.
  useEffect(() => {
    const tripData = tripDetailsQuery.data;
    if (!tripData) {
      return;
    }
    // Defence-in-depth against cross-org IDOR: even if the backend regressed to
    // leaking foreign-org trips, refuse to render them.
    if (isForeignOrgTrip(tripData, user?.organization_id)) {
      router.replace('/dashboard/organisator/reizen');
      return;
    }
    setTrip(tripData);
  }, [tripDetailsQuery.data, user?.organization_id, router]);

  // Default-select the first accommodation for the occupancy view.
  useEffect(() => {
    const accommodations = roomOccupancyQuery.data?.accommodations;
    if (!selectedAccommodationId && accommodations && accommodations.length > 0) {
      setSelectedAccommodationId(accommodations[0].id);
    }
  }, [roomOccupancyQuery.data, selectedAccommodationId]);

  // Reset to first page when trip data changes
  useEffect(() => {
    setCurrentPage(1);
  }, [trip?.pilgrims]);

  // Reset to first page when search query changes
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, selectedExtraCode, appStatuses.selectedStatus]);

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
          } catch {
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
  }, [trip, roomDataVersion]);

  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (updateTimeout) {
        clearTimeout(updateTimeout);
      }
    };
  }, [updateTimeout]);

  // Refetch the cached trip detail (replaces the old imperative loadTrip()).
  const refreshTrip = useCallback(
    () => queryClient.invalidateQueries({ queryKey: queryKeys.trips.detail(tripId) }),
    [queryClient, tripId],
  );

  // Load bookings and calculate statistics
  // eslint-disable-next-line complexity -- booking stats calculation with multiple data transforms
  const loadBookingStats = useCallback(async () => {
    if (!tripId || !user?.organization_id) {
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
        .eq('organization_id', user.organization_id)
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

      // Statistics count confirmed bookings only, matching the pilgrim header.
      const summary = summarizeConfirmedBookings(allBookings);
      let totalRevenue = summary.totalRevenue;

      // Get cancellation fees from credit notes for cancelled bookings (optional)
      const cancelledBookingIds = allBookings
        .filter(
          (booking) =>
            (booking.booking_status as string) === 'cancelled' ||
            (booking.booking_status as string) === 'cancelled',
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

      // The table shows the two most recent counted bookings (already newest first).
      setBookings(summary.countedBookings.slice(0, 2) as Booking[]);
      setBookingStats({
        totalBookings: summary.totalBookings,
        totalPilgrims: summary.totalPilgrims,
        totalRevenue,
      });
    } catch {
      setBookings([]);
      setBookingStats({
        totalBookings: 0,
        totalPilgrims: 0,
        totalRevenue: 0,
      });
    } finally {
      setLoadingBookings(false);
    }
  }, [tripId, user?.organization_id]);

  const handleCreateSchedule = async () => {
    if (!tripId) {
      return;
    }

    if (trip?.status === 'archived') {
      setError(translate('errors.archivedSchedule'));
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
        await queryClient.invalidateQueries({ queryKey: queryKeys.trips.schedule(tripId) });
      } else {
        // intentionally ignored
      }
    } catch {
      // intentionally ignored
    } finally {
      setLoadingSchedule(false);
    }
  };

  const handleOverwriteSchedule = async () => {
    if (!tripId) {
      return;
    }

    if (trip?.status === 'archived') {
      setError(translate('errors.archivedSchedule'));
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
        await queryClient.invalidateQueries({ queryKey: queryKeys.trips.schedule(tripId) });
      } else {
        // intentionally ignored
      }
    } catch {
      // intentionally ignored
    } finally {
      setLoadingSchedule(false);
    }
  };

  // Load booking settings
  // eslint-disable-next-line complexity -- fetches and merges settings from multiple sources
  const loadBookingSettings = useCallback(async () => {
    if (!tripId || !user || tripIsHajj) {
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
        .eq('organization_id', user.organization_id)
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
        const found = roomTypes.find(
          (rt) =>
            (rt as unknown as Record<string, unknown>)[fieldName] != null &&
            (rt as unknown as Record<string, unknown>)[fieldName] !== '',
        );
        return (
          ((found as unknown as Record<string, unknown>)?.[fieldName] as string) ||
          (fallback as string) ||
          null
        );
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
        // Same photo order as the booking page and the site API (card #757).
        filledFields.image_url =
          resolveRoomTypeImageUrl(roomTypeName, [
            tripSettings?.roomtypes_config_override,
            orgSettings?.roomtypes_config,
            defaultRoomConfig,
          ]) ?? filledFields.image_url;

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
      setBookingSettingsError(
        err instanceof Error ? err.message : translate('bookingSettings.errors.loadFailed'),
      );
    } finally {
      setBookingSettingsLoading(false);
    }
  }, [tripId, user, trip, tripIsHajj, translate]);

  // Load booking settings when booking tab is active
  useEffect(() => {
    if (activeTab === 'boekingen' && tripId && user) {
      loadBookingSettings();
    }
  }, [activeTab, tripId, user, loadBookingSettings]);

  // Load bookings data when statistics tab is active
  useEffect(() => {
    if (activeTab === 'statistieken' && tripId && user && !tripIsHajj) {
      loadBookingStats();
    }
  }, [activeTab, tripId, user, tripIsHajj, loadBookingStats]);

  // Helper function to get merged settings (trip override or org default)

  const getMergedSetting = useCallback(
    (tripKey: string, orgKey: string, defaultValue: unknown = null): unknown => {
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

  const organizationModalConfig = bookingSettings?.org_settings?.modal_config;
  const photoOwner = tripId ? { tripId } : undefined;

  // The dialog config to edit: the trip's own settings, else the organisation's. The labelled
  // texts are the trip's own only, so the organisation's defaults are not copied into the trip.
  const modalConfigForEditing = (): BookingEditRecord['modal_config_override'] => ({
    ...(getMergedSetting('modal_config_override', 'modal_config', {}) as Record<string, unknown>),
    text_items: tripOwnTextItems(bookingSettings?.trip_settings?.modal_config_override),
  });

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

      const resolvedText = resolveTripTemplate({
        template: template as string,
        trip,
        accommodations,
        flights,
        extras: extrasArray,
      });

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
    const normalizedFaq = toEditableFaqItems(orgSettings.faq_default, newFaqRowId);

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

  // Cover and gallery photos change the dialog config being edited; a slow upload
  // hands over an update, so it never overwrites what was typed meanwhile.
  const updateEditedModalConfig = (update: (config: unknown) => unknown) => {
    setBookingEditData((prev: BookingEditRecord) => withUpdatedModalConfig(prev, update));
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
      return translate('bookingSettings.errors.imageType');
    }
    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      return translate('bookingSettings.errors.imageTooLarge');
    }
    return null;
  };

  const validateUploadPrerequisites = (): string | null => {
    if (!tripId) {
      return translate('bookingSettings.errors.tripIdMissing');
    }
    if (!user?.organization_id) {
      return translate('bookingSettings.errors.organizationIdMissing');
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
      throw new Error(errorData.error || translate('bookingSettings.errors.uploadFailed'));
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
      setBookingSettingsError(translate('bookingSettings.errors.roomTypeNotFound'));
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
      formData.append('organizationId', user!.organization_id!);
      formData.append('roomTypeName', roomTypeName);
      formData.append('tripId', tripId!);

      const imageUrl = await uploadImageToApi('/api/upload/room-type-image', formData);

      const updated = [...(bookingEditData.room_types || [])];
      updated[index] = { ...updated[index], image_url: imageUrl };
      setBookingEditData({ ...bookingEditData, room_types: updated });
    } catch (error) {
      setBookingSettingsError(
        error instanceof Error
          ? error.message
          : translate('bookingSettings.errors.uploadRoomTypeFailed'),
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
      setBookingSettingsError(translate('bookingSettings.errors.extraNotFound'));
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
      formData.append('organizationId', user!.organization_id!);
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
      setBookingSettingsError(
        error instanceof Error
          ? error.message
          : translate('bookingSettings.errors.uploadExtraFailed'),
      );
    } finally {
      setUploadingExtraImages((prev) => ({ ...prev, [extra.id || index]: false }));
    }
  };

  const stripTemporaryIds = <T extends { id?: string }>(items: T[]): Omit<T, 'id'>[] => {
    return items.map((item) => {
      const { id: _id, ...rest } = item;
      return rest;
    });
  };

  const applyRoomTypesForSave = (payload: SavePayload) => {
    if (!payload.room_types || !Array.isArray(payload.room_types)) {
      return;
    }
    const editedRoomTypes = bookingEditData.room_types as RoomConfigTemplate[];
    payload.room_types = expandRoomTypesForSave(payload.room_types);

    if (Array.isArray(payload.roomtypes_config_override)) {
      payload.roomtypes_config_override = applyChangedRoomPhotos(
        payload.roomtypes_config_override,
        editedRoomTypes,
        (bookingSettings?.room_types || []) as RoomConfigTemplate[],
      );
    } else {
      payload.roomtypes_config_override = (bookingEditData.room_types as RoomConfigTemplate[]).map(
        (rt: RoomConfigTemplate) => ({
          order: rt.order || 1,
          name: rt.name || rt.room_type,
          text_field_1: rt.text_field_1 || '',
          text_field_2: rt.text_field_2 || '',
          text_field_3: rt.text_field_3 || '',
          price_per_person: rt.price_per_person || 0,
          image_url: rt.image_url || null,
        }),
      );
    }
  };

  const _prepareBookingSettingsPayload = (): SavePayload => {
    const payload: SavePayload = { ...bookingEditData };
    normalizeSlugForSave(payload, trip);

    applyRoomTypesForSave(payload);

    if (payload.persons_config_override && Array.isArray(payload.persons_config_override)) {
      payload.persons_config_override = (
        stripTemporaryIds(payload.persons_config_override) as PersonTypeConfigInput[]
      ).map(withCompleteAgeBounds);
    }

    if (payload.extras_config_override && Array.isArray(payload.extras_config_override)) {
      payload.extras_config_override = (
        stripTemporaryIds(payload.extras_config_override) as ExtraConfigItem[]
      ).map(withExplicitMaxPerPerson);
    }

    if (payload.faq && Array.isArray(payload.faq)) {
      payload.faq = toSavedFaqItems(payload.faq) as FaqItem[];
    }

    return withSavedVideoUrl(withSavedTextItems(payload, organizationModalConfig));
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
      const edgeFunctionUrl = withFunctionRegion(
        withSelectedOrganization(
          `${cleanUrl}/functions/v1/organizer-trip-booking-settings?trip_id=${tripId}`,
        ),
      );

      const response = await fetch(edgeFunctionUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
          ...appLocaleHeaders(),
        },
        body: JSON.stringify(payload),
      });

      // Parse response once
      const responseText = await response.text();

      let data: ApiErrorResponse;
      try {
        data = JSON.parse(responseText);
      } catch (parseErr: unknown) {
        throw new Error(`Invalid JSON response: ${responseText.substring(0, 200)}`, {
          cause: parseErr,
        });
      }

      if (!response.ok) {
        const categoryMessage = bookingSettingsErrorMessage(data.error?.message);
        if (categoryMessage) {
          throw new Error(translateBookingMessage(categoryMessage));
        }
        const errorMessage = data.error?.message || 'Failed to save settings';
        const errorDetails = data.error?.details;
        throw new Error(errorMessage + (errorDetails ? `: ${errorDetails}` : ''));
      }

      // Update is_sold_out in trip_booking_settings if it was changed
      // This will be handled by the Edge Function, but we include it in the payload
      // The Edge Function will update trip_booking_settings.is_sold_out

      const savedSlug = typeof payload.slug === 'string' ? payload.slug : null;
      if (savedSlug) {
        setTrip((prev) => (prev ? { ...prev, slug: savedSlug } : prev));
      }

      const removedPhotoUrls = takeRemovedPhotos();
      setEditingBookingSection(null);
      setBookingEditData({});
      setBookingSettingsSuccess(translate('bookingSettings.saved'));

      // Small delay to ensure database transaction is committed
      await new Promise((resolve) => setTimeout(resolve, 500));

      // The save is committed: delete the photo files that were taken out of the lists.
      // A failure is logged by the call and never fails the save.
      void removeTripPhotosFromStorage({ tripId, urls: removedPhotoUrls });

      // Reload settings to get fresh data from database
      await loadBookingSettings();

      // Clear success message after 3 seconds
      setTimeout(() => setBookingSettingsSuccess(null), 3000);
    } catch (err: unknown) {
      setBookingSettingsError(
        err instanceof Error ? err.message : translate('bookingSettings.errors.saveFailed'),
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

    const persons = bookingEditData.persons_config_override || [];
    if (!tripPersonsAreValid(persons)) {
      setBookingSettingsError(translate('bookingSettings.errors.invalidPersons'));
      return;
    }

    const extraError = extrasProblem(bookingEditData.extras_config_override);
    if (extraError) {
      setBookingSettingsError(extraError);
      return;
    }

    const textsProblem = findTextItemsProblem(
      editableTextItems(bookingEditData.modal_config_override),
    );
    if (textsProblem) {
      setBookingSettingsError(
        translate(`bookingSettings.textItems.errors.${textsProblem}`, { max: MAX_TEXT_ITEMS }),
      );
      return;
    }

    if (findVideoUrlProblem(bookingEditData.modal_config_override)) {
      setBookingSettingsError(translate('bookingSettings.videoInvalid'));
      return;
    }

    // Check if there are any room types with price_per_person === 0, null, or empty
    if (hasRoomWithoutPrice(bookingEditData.room_types)) {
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

    if (trip?.status === 'archived') {
      setError(translate('errors.archivedSchedule'));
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
        await queryClient.invalidateQueries({ queryKey: queryKeys.trips.schedule(tripId) });

        // Force refresh of the TripSchedule component by updating the key
        // This will cause the component to re-mount and fetch fresh data
        setScheduleRefreshKey((prev) => prev + 1);
      } else {
        // intentionally ignored
      }
    } catch {
      // intentionally ignored
    } finally {
      setLoadingSchedule(false);
    }
  };

  const formatDate = (dateString: string | undefined) => {
    if (!dateString) {
      return '-';
    }
    return formatDateNumeric(dateString, undefined, locale) || '-';
  };

  const formatCurrency = (amount: number | null | undefined): string => {
    if (amount === null || amount === undefined) {
      return '€ 0,00';
    }
    return formatCurrencyForLocale(amount, locale);
  };

  // The zone shown for a stay: its own, else the one of its city (card #681).
  const toAccommodationEditRow = (acc: TripAccommodation) => ({
    id: acc.id,
    ...(acc.upgrade_of_id ? { upgrade_of_id: acc.upgrade_of_id } : {}),
    city: acc.city,
    hotel_name: acc.hotel_name,
    check_in_date: acc.check_in_date,
    check_out_date: acc.check_out_date,
    check_in_time: acc.check_in_time || '',
    check_out_time: acc.check_out_time || '',
    first_night_date: acc.first_night_date ?? '',
    time_zone: resolveAccommodationFormZone({
      storedZone: acc.time_zone,
      city: acc.city,
      cities,
      deviceZone: readDeviceTimeZone(),
    }),
  });

  const initTripBasicEditData = () => {
    if (!trip) {
      return;
    }
    setEditData({
      trip_name: trip.trip_name,
      start_date: trip.start_date,
      end_date: trip.end_date,
      city_count: trip.city_count,
      lead_guide_id: trip.lead_guide_id ?? null,
      accommodations: trip.accommodations.map(toAccommodationEditRow),
    });
    setDeletedAccommodationIds([]);
  };

  const initVluchtEditData = () => {
    if (!trip) {
      return;
    }
    setEditData({
      // Airport/airline text columns are deliberately absent: they are
      // derived by a database trigger from the reference ids below.
      flights: trip.flights.map((flight) => ({
        id: flight.id,
        flight_type: flight.flight_type,
        leg_order: flight.leg_order,
        connection_type: flight.connection_type,
        flight_number: flight.flight_number,
        departure_time: flight.departure_time,
        arrival_time: flight.arrival_time,
        departure_date: flight.departure_date,
        departure_airport_id: flight.departure_airport_id ?? '',
        arrival_airport_id: flight.arrival_airport_id ?? '',
        airline_id: flight.airline_id ?? '',
      })),
    });
  };

  const initVerblijfEditData = () => {
    if (!trip) {
      return;
    }
    setEditData({
      accommodations: trip.accommodations.map(toAccommodationEditRow),
    });
  };

  const initTransportEditData = () => {
    if (!trip) {
      return;
    }
    setEditData({
      transport: trip.transport.map((trans) => ({
        id: trans.id,
        route_name: trans.route_name,
        transport_type: trans.transport_type,
        transport_date: trans.transport_date,
        transport_time: trans.transport_time,
        time_zone: resolveTransportFormZone({
          storedZone: trans.time_zone,
          date: trans.transport_date,
          stays: trip.accommodations,
          deviceZone: readDeviceTimeZone(),
        }),
      })),
    });
  };

  const sectionInitializers: Record<string, () => void> = {
    'trip-basic': initTripBasicEditData,
    vlucht: initVluchtEditData,
    verblijf: initVerblijfEditData,
    transport: initTransportEditData,
  };

  const handleEditClick = (section: string) => {
    if (trip?.status === 'archived' && section !== 'trip-basic') {
      setError(translate('errors.archivedNoEdit'));
      return;
    }
    setEditingSection(section);
    sectionInitializers[section]?.();
  };

  // Card #787: the stay's link to the hotel master data, from the city and hotel it now holds.
  const accommodationLinkFor = (accommodation: AccommodationDisplay) =>
    accommodationLinkPayload({
      accommodations,
      cities,
      current: { city: accommodation.city, hotel_name: accommodation.hotel_name },
      stored: trip?.accommodations?.find((stay) => stay.id === accommodation.id),
    });

  // Card #854: an empty first night is stored as NULL, so the stay starts on its check-in date.
  const firstNightPayload = (accommodation: AccommodationDisplay) => ({
    first_night_date: accommodation.first_night_date || null,
  });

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

    return {
      ...payload,
      ...firstNightPayload(accommodation),
      ...zoneFieldPayload(accommodation.time_zone),
      ...accommodationLinkFor(accommodation),
    };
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
    return {
      ...updatePayload,
      ...firstNightPayload(accommodation),
      ...zoneFieldPayload(accommodation.time_zone),
      ...accommodationLinkFor(accommodation),
    };
  };

  // Card #801: upgrade hotels are written after their standard hotel, with the hotel only.
  const stayWriter = (
    tripId: string,
    saveStandard: (row: AccommodationDisplay) => Promise<string>,
  ): StayWriter<AccommodationDisplay> => ({
    remove: (id) => tripService.deleteAccommodation(id),
    saveStandard,
    createUpgrade: async (hotel) => {
      const upgradeId = await tripService.createUpgradeHotel(tripId, hotel);
      // Card #853: the automatic assignment makes rooms only for the room types of a hotel.
      if (bookingsDecideRooms(trip?.room_count_mode)) {
        await newTripService.copyRoomTypes(hotel.upgrade_of_id, upgradeId);
      }
    },
    updateUpgrade: async (id, hotel) => {
      await tripService.updateAccommodation(id, hotel);
    },
    linkFor: (row, city) => accommodationLinkFor({ ...row, city }),
  });

  const saveAccommodationChanges = async (options: {
    tripId: string;
    accommodations: AccommodationDisplay[];
    startDate: string | undefined;
    endDate: string | undefined;
  }) => {
    await saveTripStays({
      rows: options.accommodations,
      deletedIds: [],
      stored: trip?.accommodations ?? [],
      writer: stayWriter(options.tripId, async (accommodation) => {
        if (accommodation.id.startsWith('new-')) {
          const newPayload = buildNewAccommodationPayload(
            accommodation,
            options.startDate,
            options.endDate,
          );
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const created = await tripService.createAccommodation(options.tripId, newPayload as any);
          return created?.id ?? accommodation.id;
        }
        const updatePayload = buildAccommodationUpdatePayload(accommodation);
        await tripService.updateAccommodation(accommodation.id, updatePayload);
        return accommodation.id;
      }),
    });
  };

  // Card #562: an archived trip may only be renamed; its dates stay locked.
  const saveArchivedTripBasicInfo = async () => {
    if (!trip) {
      return;
    }
    const nameUpdate = buildArchivedTripNameUpdate(editData.trip_name, trip.trip_name);
    if (!nameUpdate) {
      setError(translate('errors.noChanges'));
      return;
    }
    await tripService.update(trip.id, nameUpdate);
  };

  const saveActiveTripBasicInfo = async () => {
    if (!trip) {
      return;
    }
    const { accommodations: _accommodations, ...tripUpdateData } = editData;
    const datesChanged =
      editData.start_date !== trip.start_date || editData.end_date !== trip.end_date;

    // Deletes come first, so a refused hotel delete writes nothing (card #801).
    assertUpgradeHotelsChosen(editData.accommodations ?? []);
    await deleteStays(deletedAccommodationIds, trip.accommodations, (id) =>
      tripService.deleteAccommodation(id),
    );

    await tripService.update(trip.id, tripUpdateData);

    if (datesChanged) {
      requestPilgrimReconcile(trip.id);
    }

    if (editData.accommodations) {
      await saveAccommodationChanges({
        tripId: trip.id,
        accommodations: editData.accommodations,
        startDate: editData.start_date || trip.start_date,
        endDate: editData.end_date || trip.end_date,
      });
    }
  };

  const saveTripBasicSection = async () => {
    if (!trip) {
      return;
    }
    if (trip.status === 'archived') {
      await saveArchivedTripBasicInfo();
    } else {
      await saveActiveTripBasicInfo();
    }
  };

  const saveFlightSection = async () => {
    for (const flight of editData.flights) {
      await tripService.updateFlight(
        flight.id,
        {
          flight_type: flight.flight_type,
          leg_order: flight.leg_order,
          connection_type: flight.connection_type,
          flight_number: flight.flight_number,
          departure_time: flight.departure_time,
          arrival_time: flight.arrival_time,
          departure_date: flight.departure_date || undefined,
          ...nonEmptyFlightReferenceIds(flight),
        },
        flight.updated_at,
      );
    }
  };

  const saveAccommodationSection = async () => {
    if (!trip) {
      return;
    }
    await saveTripStays<AccommodationDisplay>({
      rows: editData.accommodations,
      deletedIds: deletedAccommodationIds,
      stored: trip.accommodations,
      writer: stayWriter(trip.id, async (accommodation) => {
        if (accommodation.id && accommodation.id.startsWith('new-')) {
          const created = await tripService.createAccommodation(trip.id, {
            city: accommodation.city,
            hotel_name: accommodation.hotel_name,
            check_in_date: accommodation.check_in_date as string,
            check_out_date: accommodation.check_out_date as string,
            check_in_time: accommodation.check_in_time || undefined,
            check_out_time: accommodation.check_out_time || undefined,
            ...firstNightPayload(accommodation),
            ...zoneFieldPayload(accommodation.time_zone),
            ...accommodationLinkFor(accommodation),
          });
          return created?.id ?? accommodation.id;
        }
        await tripService.updateAccommodation(accommodation.id, {
          ...withStorableZone(accommodation),
          ...firstNightPayload(accommodation),
          ...accommodationLinkFor(accommodation),
        });
        return accommodation.id;
      }),
    });
  };

  const saveTransportSection = async () => {
    for (const transport of editData.transport) {
      await tripService.updateTransport(transport.id, withStorableZone(transport));
    }
  };

  const reloadTripAfterSave = async () => {
    if (!trip || !editingSection) {
      return;
    }
    // Section mutations already hit the DB via tripService; invalidation
    // refetches the cached trip (and rooms for accommodation edits).
    await queryClient.invalidateQueries({ queryKey: queryKeys.trips.detail(tripId) });
    // The reizen overview caches its own summary list; without invalidating it a
    // just-edited name/date keeps showing stale there until a manual refresh.
    // Mirrors invalidateTripWrite in useTrips.ts (detail + list on every write).
    const organizationId = user?.organization_id;
    if (organizationId) {
      await queryClient.invalidateQueries({ queryKey: queryKeys.trips.list(organizationId) });
    }
    if (editingSection === 'verblijf' || editingSection === 'trip-basic') {
      await queryClient.invalidateQueries({ queryKey: queryKeys.rooms.root });
    }
  };

  const saveEdit = async () => {
    if (!trip || !editingSection) {
      return;
    }
    if (!(await sessionGuard.ensureSession())) {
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
      await handleSaveFailure(err);
    }
  };

  // Card #793: a second click while the first save still runs created the stays again.
  const { run: handleSaveEdit, isRunning: isSavingEdit } = useSingleRun(saveEdit);

  const handleSaveFailure = async (err: unknown) => {
    if (isUnauthorizedFailure(err)) {
      sessionGuard.handleSessionExpired();
      return;
    }
    if (err instanceof HotelInUseError) {
      // Some stays may already be deleted: show the trip as it is stored now.
      handleCancelEdit();
      setHotelInUse(err.references);
      await reloadTripAfterSave();
      return;
    }
    if (err instanceof UpgradeHotelMissingError) {
      setError(translateUpgradeHotel('missingHotel'));
      return;
    }
    const errorMessage = err instanceof Error ? err.message : translate('errors.saveFailed');
    const refusal = upgradeHotelErrorKey(errorMessage);
    setError(refusal ? translateUpgradeHotel(`errors.${refusal}`) : errorMessage);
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
    setFlightConflictMessage(null);
    try {
      // 1. Update in Database. Only the reference ids are sent — a trigger
      // derives the airport/airline text — and an id left empty (no matching
      // reference row) is omitted so the stored text survives.
      const savedFlight = await tripService.updateFlight(
        editingFlight.id,
        {
          flight_number: editingFlight.flight_number,
          departure_time: editingFlight.departure_time,
          arrival_time: editingFlight.arrival_time,
          departure_date: editingFlight.departure_date || undefined,
          ...flightZonePayload(editingFlight),
          ...nonEmptyFlightReferenceIds({
            departure_airport_id: editingFlight.departure_airport_id,
            arrival_airport_id: editingFlight.arrival_airport_id,
            airline_id: editingFlight.airline_id,
          }),
        },
        editingFlight.updated_at,
      );

      // 2. Update Local State (zodat je de wijziging direct ziet zonder refresh)
      setTrip((prev) =>
        prev
          ? {
              ...prev,
              flights: prev.flights.map((flight) =>
                flight.id === editingFlight.id
                  ? { ...editingFlight, updated_at: savedFlight.updated_at }
                  : flight,
              ),
            }
          : null,
      );

      // Keep the cached trip detail consistent with the raw flight update.
      void queryClient.invalidateQueries({ queryKey: queryKeys.trips.detail(tripId) });

      setEditingFlight(null);
    } catch (err: unknown) {
      if (err instanceof EditConflictError) {
        setFlightConflictMessage(localizeRefusalText(err.message, translateRefusals));
      } else {
        alert(translate('errors.flightSaveFailed'));
      }
    } finally {
      setIsSavingFlight(false);
    }
  };

  const patchEditingFlight = (patch: Partial<TripFlight>) => {
    setEditingFlight((prev) => (prev ? { ...prev, ...patch } : prev));
  };

  // The id is what gets saved; the label is mirrored into the legacy text
  // field so the flight cards keep rendering without a refetch. Picking the
  // "(niet in lijst)" option only drops the link — the stored text stays.
  const selectFlightAirport = (
    field: 'departure_airport' | 'arrival_airport',
    airportId: string,
  ) => {
    const selected = airports.find((airport) => airport.id === airportId);
    const zoneEnd = field === 'departure_airport' ? 'departure' : 'arrival';
    if (!selected) {
      patchEditingFlight({ [`${field}_id`]: '' });
      return;
    }
    patchEditingFlight({
      [`${field}_id`]: airportId,
      [field]: airportLabel(selected),
      ...zonePatchForAirport(zoneEnd, selected),
    });
  };

  const selectFlightAirline = (airlineId: string) => {
    const selected = airlines.find((airline) => airline.id === airlineId);
    if (!selected) {
      patchEditingFlight({ airline_id: '' });
      return;
    }
    patchEditingFlight({ airline_id: airlineId, airline: selected.name });
  };

  // Options for the edit modal: the active rows plus whatever this flight
  // already points at, so a deactivated airport/airline stays selected and an
  // unmatched text value shows up as "<text> (niet in lijst)".
  const airportPlaceholder = isLoadingAirports
    ? translate('flight.loading')
    : translate('flight.selectAirport');
  const editingFlightDepartureChoices = withPlaceholderOption(
    airportOptions(airports, {
      id: editingFlight?.departure_airport_id,
      label: editingFlight?.departure_airport,
    }),
    airportPlaceholder,
  );
  const editingFlightArrivalChoices = withPlaceholderOption(
    airportOptions(airports, {
      id: editingFlight?.arrival_airport_id,
      label: editingFlight?.arrival_airport,
    }),
    airportPlaceholder,
  );
  const editingFlightAirlineChoices = withPlaceholderOption(
    airlineOptions(airlines, { id: editingFlight?.airline_id, label: editingFlight?.airline }),
    isLoadingAirlines ? translate('flight.loading') : translate('flight.selectAirline'),
  );

  // Zone of one end: the airport's own zone, or a select when it has none.
  const editingFlightZoneField = (end: 'departure' | 'arrival') => {
    if (!editingFlight) {
      return null;
    }
    const airportId =
      end === 'departure' ? editingFlight.departure_airport_id : editingFlight.arrival_airport_id;
    const zoneKey = `${end}_time_zone` as const;
    return (
      <FlightZoneField
        end={end}
        airportZone={airports.find((airport) => airport.id === airportId)?.time_zone}
        value={editingFlight[zoneKey] ?? ''}
        date={editingFlight.departure_date}
        onChange={(zone) => patchEditingFlight({ [zoneKey]: zone })}
      />
    );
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
      setDeleteTripError(null);
      await deleteTrip.mutateAsync(trip.id);
      router.push('/dashboard/organisator/reizen');
    } catch (deleteError) {
      // Keep the dialog open with the server's Dutch reason (e.g. TRIP_HAS_BOOKINGS).
      setDeleteTripError(
        deleteError instanceof Error ? deleteError.message : translate('errors.deleteTripFailed'),
      );
      setShowDeleteModal(true);
    }
  };

  const handleCancelDelete = () => {
    setShowDeleteModal(false);
    setDeleteTripError(null);
  };

  const handleRemovePilgrimClick = (pilgrimId: string, pilgrimName: string) => {
    if (trip?.status === 'archived') {
      setError(translate('errors.archivedPilgrimRemove'));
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
      // Refetch the cached trip to refresh the pilgrim list.
      await refreshTrip();
      setPilgrimToRemove(null);
    } catch (removeError) {
      setError(
        removeError instanceof TripPilgrimBookedError || removeError instanceof TripArchivedError
          ? tripRefusalErrorText(removeError, translateRefusals)
          : translate('errors.removePilgrimFailed'),
      );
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

  const handleCreateGroup = async (guideIds: string[]) => {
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

      // Create new group (the hook invalidates groups.byTrip + trips.detail).
      await createGroup.mutateAsync([
        {
          trip_id: trip.id,
          group_name: groupName,
          guide_ids: guideIds,
          max_pilgrims: trip.max_group_size || 15,
        },
      ]);
      setShowCreateGroupModal(false);
    } catch {
      setError(translate('errors.createGroupFailed'));
    } finally {
      setCreatingGroup(false);
    }
  };

  // Pilgrim management functions
  const handleAddPilgrimClick = async () => {
    if (trip?.status === 'archived') {
      setError(translate('errors.archivedPilgrimAdd'));
      return;
    }
    setNoAccountPages(false);
    setAddPilgrimRefusal(null);
    setShowManualAddModal(true);

    try {
      if (!trip || !user?.organization_id) {
        setError(translate('errors.tripInfoMissing'));
        return;
      }

      // Get pilgrims available for this trip (not linked to any active trip)
      const availablePilgrims = await pilgrimService.getAvailableForTrip(
        trip.id,
        user.organization_id,
      );
      setAvailablePilgrims(availablePilgrims);
    } catch {
      setError(translate('errors.loadAvailablePilgrimsFailed'));
    }
  };

  const handleSelectPilgrimForAdd = (pilgrim: Pilgrim) => {
    setSelectedPilgrimForAdd(pilgrim);
    setRoomTypeBookedForAdd('');
    setAddPilgrimRoomTypeError(null);
    setAddPilgrimRefusal(null);
  };

  const handleBackToPilgrimList = () => {
    setAddPilgrimRefusal(null);
    setSelectedPilgrimForAdd(null);
    setRoomTypeBookedForAdd('');
    setAddPilgrimRoomTypeError(null);
  };

  const handleAddPilgrimToTrip = async () => {
    if (!trip || !selectedPilgrimForAdd) {
      return;
    }

    if (!roomTypeBookedForAdd) {
      setAddPilgrimRoomTypeError(translate('errors.selectRoomType'));
      return;
    }

    const pilgrimId = selectedPilgrimForAdd.id;

    try {
      setAddingPilgrim(pilgrimId);
      setAddPilgrimRefusal(null);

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
        body: JSON.stringify({ pilgrimId, roomTypeBooked: roomTypeBookedForAdd }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        // Card #819: the server says why in the reader's language.
        if (errorData.code === 'APP_DISABLED') {
          setAddPilgrimRefusal(errorData.error);
          return;
        }
        throw new Error(errorData.error || 'Failed to add pilgrim to trip');
      }

      const added = (await response.json()) as { accountPagesMissing?: boolean };
      setNoAccountPages(added.accountPagesMissing === true);

      // Refetch the cached trip data
      await refreshTrip();

      // Update available pilgrims list and reset back to the list step
      setAvailablePilgrims((prev) => prev.filter((pilgrim) => pilgrim.id !== pilgrimId));
      setSelectedPilgrimForAdd(null);
      setRoomTypeBookedForAdd('');
    } catch {
      setError(translate('errors.addPilgrimFailed'));
    } finally {
      setAddingPilgrim(null);
    }
  };

  const handleCloseManualAddModal = () => {
    setShowManualAddModal(false);
    setSearchQuery('');
    setAvailablePilgrims([]);
    setSelectedPilgrimForAdd(null);
    setRoomTypeBookedForAdd('');
    setAddPilgrimRoomTypeError(null);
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

      // The hook POSTs /refresh-groups and invalidates groups.byTrip + trips.detail.
      await refreshGroups.mutateAsync();
      setShowRefreshGroupsModal(false);
    } catch {
      setError(translate('errors.refreshGroupsFailed'));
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

      if (WINDOW_AFFECTING_TRIP_SETTINGS.has(field)) {
        requestPilgrimReconcile(trip.id);
      }

      // Refetch the cached trip data
      await refreshTrip();
    } catch (error: unknown) {
      setError(tripSettingErrorMessage(error, translate));
    } finally {
      setSaving(false);
    }
  };

  // Trip-specific settings handlers with debounce
  const handleTripSettingChange = (field: string, delta: number) => {
    if (!trip || trip.hajj_read_only) {
      return;
    }

    // Clear existing timeout
    if (updateTimeout) {
      clearTimeout(updateTimeout);
    }

    // Calculate new value
    const currentValue = (trip[field as keyof typeof trip] as number) || 15;
    const newValue =
      field === PAYMENT_REMINDER_DAYS_FIELD
        ? stepPaymentReminderDays(trip.payment_reminder_days_before_departure, delta)
        : Math.max(1, Math.min(365, currentValue + delta));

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

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganizerHeader currentPage="reizen" />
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
        <OrganizerHeader currentPage="reizen" />
        <PageContainer>
          <div className="text-center">
            <h1 className="text-2xl font-bold text-gray-900">{translate('notFound.title')}</h1>
            <p className="mt-2 text-gray-600">{translate('notFound.message')}</p>
            <button
              onClick={() => router.push('/dashboard/organisator/reizen')}
              className="mt-4 rounded-lg bg-yellow-400 px-4 py-2 text-gray-800 transition-colors hover:bg-yellow-500"
            >
              {translate('notFound.back')}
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

  // Card #562: renaming an archived trip ('trip-basic') leaves the accommodations locked.
  const isAccommodationEditMode =
    editingSection === 'verblijf' || (editingSection === 'trip-basic' && !tripIsArchived);
  const archivedRenameUnchanged =
    tripIsArchived &&
    buildArchivedTripNameUpdate(editData.trip_name, trip?.trip_name ?? '') === null;

  const updateAccommodationField = (
    index: number,
    field: keyof AccommodationDisplay,
    value: string,
  ) => {
    const updated = [...editData.accommodations];
    updated[index] = { ...updated[index], [field]: value };
    setEditData({ ...editData, accommodations: updated });
  };

  const updateAccommodationCity = (index: number, cityName: string) => {
    const updated = [...editData.accommodations];
    // Changing the city invalidates the previously selected hotel.
    // The zone follows the new city (the server derives it the same way).
    const time_zone = resolveAccommodationFormZone({
      storedZone: null,
      city: cityName,
      cities,
      deviceZone: readDeviceTimeZone(),
    });
    updated[index] = { ...updated[index], city: cityName, hotel_name: '', time_zone };
    // Card #801: its upgrade hotel is in the old city too.
    const stayId = updated[index].id;
    const rows = updated.map((row: AccommodationDisplay) =>
      row.upgrade_of_id === stayId ? { ...row, city: cityName, hotel_name: '' } : row,
    );
    setEditData({ ...editData, accommodations: rows });
  };

  const renderAccommodationCityField = (accommodation: AccommodationDisplay, index: number) => {
    if (isAccommodationEditMode) {
      const currentCityName = editData.accommodations?.[index]?.city || accommodation.city;
      return (
        <select
          value={referenceDataLoading ? '' : currentCityName}
          onChange={(e) => updateAccommodationCity(index, e.target.value)}
          className="h-9 w-full rounded border border-gray-300 bg-white px-2 py-1 text-lg text-gray-900"
          disabled={referenceDataLoading}
        >
          {referenceDataLoading && <option value="">{translate('flight.loading')}</option>}
          {!referenceDataLoading &&
            cityOptions(cities, accommodation.city).map((city) => (
              <option key={city.value} value={city.value}>
                {city.label}
              </option>
            ))}
        </select>
      );
    }
    return <p className="text-lg text-gray-900">{accommodation.city}</p>;
  };

  const renderAccommodationCheckinField = (accommodation: AccommodationDisplay, index: number) => {
    if (isAccommodationEditMode) {
      return (
        <div className="grid grid-cols-2 gap-2">
          <input
            type="date"
            value={editData.accommodations?.[index]?.check_in_date || accommodation.check_in_date}
            onChange={(e) => updateAccommodationField(index, 'check_in_date', e.target.value)}
            className="h-9 w-full rounded border border-gray-300 bg-white px-2 py-1 text-lg text-gray-900"
          />
          <input
            type="time"
            value={
              editData.accommodations?.[index]?.check_in_time || accommodation.check_in_time || ''
            }
            onChange={(e) => updateAccommodationField(index, 'check_in_time', e.target.value)}
            className="h-9 w-full rounded border border-gray-300 bg-white px-2 py-1 text-lg text-gray-900"
          />
        </div>
      );
    }
    return (
      <p className="text-lg text-gray-900">
        <DatedPlaceTime
          date={accommodation.check_in_date ?? ''}
          formatDateLabel={formatDate}
          time={accommodation.check_in_time}
          zone={accommodation.time_zone}
        />
      </p>
    );
  };

  const getAccommodationHotelRowState = (
    accommodation: AccommodationDisplay,
    index: number,
  ): AccommodationHotelRowState => {
    const currentCityName = editData.accommodations?.[index]?.city || accommodation.city;
    const currentHotelName =
      editData.accommodations?.[index]?.hotel_name || accommodation.hotel_name;
    // The stored hotel only stays offered while the row still shows the city
    // it was booked in; after a city change it belongs to another list.
    const storedHotelForCity =
      currentCityName === accommodation.city ? accommodation.hotel_name : null;
    const hotelSelectOptions = hotelOptions({
      accommodations,
      cities,
      cityName: currentCityName,
      currentHotelName: storedHotelForCity,
    });
    const showNoHotelsMessage =
      !referenceDataLoading && !!currentCityName && hotelSelectOptions.length === 0;

    return { currentCityName, currentHotelName, hotelSelectOptions, showNoHotelsMessage };
  };

  // Zone of the stay, derived from its city; the organiser may change it (card #681).
  const renderAccommodationZoneField = (accommodation: AccommodationDisplay, index: number) => (
    <TimeZoneSelect
      id={`accommodation-time-zone-${index}`}
      labelClassName={TRIP_FORM_LABEL_CLASS}
      placeholder={translateTimeZone('choose')}
      value={editData.accommodations?.[index]?.time_zone ?? ''}
      date={editData.accommodations?.[index]?.check_in_date || accommodation.check_in_date}
      onChange={(zone) => updateAccommodationField(index, 'time_zone', zone)}
    />
  );

  const renderAccommodationHotelField = (accommodation: AccommodationDisplay, index: number) => {
    if (!isAccommodationEditMode) {
      return (
        <p dir="auto" className="text-lg text-gray-900">
          <bdi>{accommodation.hotel_name}</bdi>
        </p>
      );
    }

    const { currentCityName, currentHotelName, hotelSelectOptions, showNoHotelsMessage } =
      getAccommodationHotelRowState(accommodation, index);

    return (
      <>
        <select
          value={referenceDataLoading ? '' : currentHotelName}
          onChange={(e) => updateAccommodationField(index, 'hotel_name', e.target.value)}
          className="h-9 w-full rounded border border-gray-300 bg-white px-2 py-1 text-lg text-gray-900"
          disabled={referenceDataLoading}
        >
          <option value="">
            {referenceDataLoading
              ? translate('flight.loading')
              : translate('accommodation.selectHotel')}
          </option>
          {!referenceDataLoading &&
            hotelSelectOptions.map((hotel) => (
              <option key={hotel.value} value={hotel.value}>
                {hotel.label}
              </option>
            ))}
        </select>
        {showNoHotelsMessage && (
          <p className="mt-1 text-sm text-gray-500">
            {translate('accommodation.noHotels', { city: isolate(currentCityName) })}
          </p>
        )}
      </>
    );
  };

  const renderAccommodationCheckoutField = (accommodation: AccommodationDisplay, index: number) => {
    if (isAccommodationEditMode) {
      return (
        <div className="grid grid-cols-2 gap-2">
          <input
            type="date"
            value={editData.accommodations?.[index]?.check_out_date || accommodation.check_out_date}
            onChange={(e) => updateAccommodationField(index, 'check_out_date', e.target.value)}
            className="h-9 w-full rounded border border-gray-300 bg-white px-2 py-1 text-lg text-gray-900"
          />
          <input
            type="time"
            value={
              editData.accommodations?.[index]?.check_out_time || accommodation.check_out_time || ''
            }
            onChange={(e) => updateAccommodationField(index, 'check_out_time', e.target.value)}
            className="h-9 w-full rounded border border-gray-300 bg-white px-2 py-1 text-lg text-gray-900"
          />
        </div>
      );
    }
    return (
      <p className="text-lg text-gray-900">
        <DatedPlaceTime
          date={accommodation.check_out_date ?? ''}
          formatDateLabel={formatDate}
          time={accommodation.check_out_time}
          zone={accommodation.time_zone}
        />
      </p>
    );
  };

  // Card #854: editable in the form; otherwise named only when the stay has an own first night.
  const renderAccommodationFirstNight = (accommodation: AccommodationDisplay, index: number) => {
    if (isAccommodationEditMode) {
      const inputId = `accommodation-first-night-${index}`;
      return (
        <div className="mt-2">
          <label htmlFor={inputId} className="block text-base font-bold text-gray-900">
            {translate('accommodation.firstNightLabel')}
          </label>
          <input
            id={inputId}
            type="date"
            value={editData.accommodations?.[index]?.first_night_date ?? ''}
            onChange={(e) => updateAccommodationField(index, 'first_night_date', e.target.value)}
            aria-describedby={`${inputId}-hint`}
            className="h-9 w-full rounded border border-gray-300 bg-white px-2 py-1 text-lg text-gray-900"
          />
          <p id={`${inputId}-hint`} className="mt-1 text-sm text-gray-500">
            {translate('accommodation.firstNightHint')}
          </p>
        </div>
      );
    }
    return accommodation.first_night_date ? (
      <p className="mt-1 text-base text-gray-600">
        {translate('accommodation.firstNight', {
          date: formatDate(accommodation.first_night_date),
        })}
      </p>
    ) : null;
  };

  // The stay as the form holds it, else as stored.
  const shownStay = (accommodation: AccommodationDisplay): AccommodationDisplay =>
    (isAccommodationEditMode &&
      editData.accommodations?.find((row: AccommodationDisplay) => row.id === accommodation.id)) ||
    accommodation;

  const changeStayRows = (rows: AccommodationDisplay[], removedId?: string) => {
    setEditData({ ...editData, accommodations: rows });
    if (removedId) {
      setDeletedAccommodationIds([...deletedAccommodationIds, removedId]);
    }
  };

  const renderUpgradeHotels = (accommodation: AccommodationDisplay) =>
    tripIsHajj ? null : (
      <StayUpgradeHotels
        standard={shownStay(accommodation)}
        rows={
          (isAccommodationEditMode && editData.accommodations) ||
          ((trip?.accommodations ?? []) as AccommodationDisplay[])
        }
        cities={cities}
        accommodations={accommodations}
        roomTypes={roomTypesByStay}
        prices={upgradePrices}
        onChange={isAccommodationEditMode ? changeStayRows : undefined}
        locked={tripIsArchived && hasUpgradeHotels}
      />
    );

  // `position` is the city number; the fields are addressed by their row in the form.
  const renderAccommodationCard = (
    accommodation: AccommodationDisplay,
    position: number,
    index: number,
  ) => (
    <div key={accommodation.id} className="rounded-lg border border-gray-200 p-4">
      <SectionTitle
        title={translate('accommodation.cityTitle', { number: position + 1 })}
        className="mb-4"
      />
      {/* The image sits beside the stay details and wraps below them when there is no room. */}
      <div className="flex flex-wrap items-start gap-6">
        <div className="grid min-w-[min(100%,560px)] flex-1 grid-cols-[minmax(200px,400px)_auto_1fr] gap-y-6">
          <div className="max-w-[400px] space-y-6">
            <div>
              <p className="text-lg font-bold text-gray-900">{translate('accommodation.city')}</p>
              {renderAccommodationCityField(accommodation, index)}
            </div>
            <div>
              <p className="text-lg font-bold text-gray-900">
                {translate('accommodation.checkIn')}
              </p>
              {renderAccommodationCheckinField(accommodation, index)}
              {renderAccommodationFirstNight(accommodation, index)}
            </div>
            {isAccommodationEditMode && renderAccommodationZoneField(accommodation, index)}
          </div>
          <div className="w-27"></div>
          <div className="space-y-6">
            <div>
              <p className="text-lg font-bold text-gray-900">{translate('accommodation.hotel')}</p>
              {renderAccommodationHotelField(accommodation, index)}
            </div>
            <div>
              <p className="text-lg font-bold text-gray-900">
                {translate('accommodation.checkOut')}
              </p>
              {renderAccommodationCheckoutField(accommodation, index)}
            </div>
          </div>
        </div>
        <HotelStandardImage
          imageUrl={stayHotelImageUrl({ accommodations, cities, stay: accommodation })}
        />
      </div>
      {renderUpgradeHotels(accommodation)}
    </div>
  );

  // One card per city: an upgrade hotel is shown inside its standard hotel's card (card #801).
  const resolveAccommodationsToDisplay = () => {
    if (isAccommodationEditMode && editData.accommodations) {
      return standardHotels<AccommodationDisplay>(editData.accommodations).filter(
        (acc: AccommodationDisplay) => !deletedAccommodationIds.includes(acc.id),
      );
    }
    return standardHotels<AccommodationDisplay>(trip?.accommodations || []);
  };

  const formRowIndex = (accommodation: AccommodationDisplay, position: number): number =>
    isAccommodationEditMode && editData.accommodations
      ? editData.accommodations.findIndex(
          (row: AccommodationDisplay) => row.id === accommodation.id,
        )
      : position;

  const resolveAccommodationsShouldShow = (accommodationsToDisplay: AccommodationDisplay[]) => {
    const steden = editData.city_count || trip?.city_count || 0;
    return accommodationsToDisplay.length > 0 || (isAccommodationEditMode && steden > 0);
  };

  const updateTransportField = (index: number, field: string, value: string) => {
    const updated = [...editData.transport];
    updated[index] = { ...updated[index], [field]: value };
    setEditData({ ...editData, transport: updated });
  };

  const renderTransportRouteField = (transport: { route_name: string }, index: number) => {
    if (editingSection === 'transport') {
      return (
        <input
          type="text"
          value={editData.transport?.[index]?.route_name || transport.route_name}
          onChange={(e) => updateTransportField(index, 'route_name', e.target.value)}
          className="h-9 w-full rounded border border-gray-300 bg-white px-2 py-1 text-lg text-gray-900"
        />
      );
    }
    return <p className="text-lg text-gray-900">{transport.route_name}</p>;
  };

  const renderTransportTypeField = (transport: { transport_type: string }, index: number) => {
    if (editingSection === 'transport') {
      return (
        <select
          value={editData.transport?.[index]?.transport_type || transport.transport_type || ''}
          onChange={(e) => updateTransportField(index, 'transport_type', e.target.value)}
          className="h-9 w-full rounded border border-gray-300 bg-white px-2 py-1 text-lg text-gray-900"
        >
          <option value="">{translate('transport.selectType')}</option>
          {Object.keys(TRANSPORT_TYPE_KEYS).map((transportType) => (
            <option key={transportType} value={transportType}>
              {transportTypeLabel(transportType, translate)}
            </option>
          ))}
        </select>
      );
    }
    return (
      <p className="text-lg text-gray-900">
        {transportTypeLabel(transport.transport_type, translate)}
      </p>
    );
  };

  // Zone of the transfer, with a hint when the group stays in another zone that day.
  const renderTransportZoneField = (index: number, date: string) => (
    <TimeZoneSelect
      id={`transport-time-zone-${index}`}
      labelClassName={TRIP_FORM_LABEL_CLASS}
      placeholder={translateTimeZone('choose')}
      value={editData.transport?.[index]?.time_zone ?? ''}
      date={date}
      stay={findStayZone(trip?.accommodations ?? [], date)}
      onChange={(zone) => updateTransportField(index, 'time_zone', zone)}
    />
  );

  const renderTransportDateTimeInputs = (
    transport: { transport_date: string; transport_time: string },
    index: number,
  ) => {
    const date = editData.transport?.[index]?.transport_date || transport.transport_date;
    return (
      <div className="space-y-3">
        <div className="flex space-x-2 rtl:space-x-reverse">
          <input
            type="date"
            value={date}
            onChange={(e) => updateTransportField(index, 'transport_date', e.target.value)}
            className="h-9 flex-1 rounded border border-gray-300 bg-white px-2 py-1 text-lg text-gray-900"
          />
          <input
            type="time"
            value={editData.transport?.[index]?.transport_time || transport.transport_time}
            onChange={(e) => updateTransportField(index, 'transport_time', e.target.value)}
            className="h-9 flex-1 rounded border border-gray-300 bg-white px-2 py-1 text-lg text-gray-900"
          />
        </div>
        {renderTransportZoneField(index, date)}
      </div>
    );
  };

  const renderTransportDateTimeField = (
    transport: { transport_date: string; transport_time: string; time_zone?: string | null },
    index: number,
  ) => {
    if (editingSection === 'transport') {
      return renderTransportDateTimeInputs(transport, index);
    }
    return (
      <p className="text-lg text-gray-900">
        <DatedPlaceTime
          date={transport.transport_date}
          formatDateLabel={formatDate}
          time={transport.transport_time}
          zone={transport.time_zone}
          separator=" - "
        />
      </p>
    );
  };

  const renderTransportCard = (
    transport: {
      id: string;
      route_name: string;
      transport_type: string;
      transport_date: string;
      transport_time: string;
      time_zone?: string | null;
    },
    index: number,
  ) => (
    <div key={transport.id} className="rounded-lg border border-gray-200 p-4">
      <div className="grid grid-cols-[minmax(200px,400px)_auto_1fr_auto_1fr] gap-y-6">
        <div className="max-w-[400px] space-y-6">
          <div>
            <p className="text-lg font-bold text-gray-900">{translate('transport.route')}</p>
            {renderTransportRouteField(transport, index)}
          </div>
        </div>
        <div className="w-27"></div>
        <div className="space-y-6">
          <div>
            <p className="text-lg font-bold text-gray-900">{translate('transport.type')}</p>
            {renderTransportTypeField(transport, index)}
          </div>
        </div>
        <div className="w-12"></div>
        <div className="space-y-6">
          <div>
            <p className="text-lg font-bold text-gray-900">{translate('transport.dateTime')}</p>
            {renderTransportDateTimeField(transport, index)}
          </div>
        </div>
      </div>
    </div>
  );

  const fillRoomTypeDescriptionsFromTemplate = (
    fields: {
      description_1: string;
      description_2: string;
      description_3: string;
      image_url: string | null;
    },
    template: RoomConfigTemplate,
  ) => {
    const filled = { ...fields };
    if (!filled.description_1) {
      filled.description_1 = template.description_1 ?? '';
    }
    if (!filled.description_2) {
      filled.description_2 = template.description_2 ?? '';
    }
    if (!filled.description_3) {
      filled.description_3 = template.description_3 ?? '';
    }
    if (!filled.image_url) {
      filled.image_url = template.image_url ?? null;
    }
    return filled;
  };

  const resolveRoomTypeDescriptions = (
    rt: RoomTypeEntry,
    findDefaultRoomTemplate: (name: string) => RoomConfigTemplate | null,
  ) => {
    const fields = {
      description_1: rt.description_1 ?? '',
      description_2: rt.description_2 ?? '',
      description_3: rt.description_3 ?? '',
      image_url: rt.image_url ?? null,
    };
    const hasEmptyField =
      !fields.description_1 || !fields.description_2 || !fields.description_3 || !fields.image_url;
    if (!hasEmptyField) {
      return fields;
    }
    const template = findDefaultRoomTemplate(rt.room_type);
    if (!template) {
      return fields;
    }
    return fillRoomTypeDescriptionsFromTemplate(fields, template);
  };

  const resolveConfigItemForRoomType = (
    roomtypesConfig: unknown,
    roomType: string,
  ): RoomConfigTemplate | null => {
    if (!Array.isArray(roomtypesConfig)) {
      return null;
    }
    return (
      (roomtypesConfig as RoomConfigTemplate[]).find(
        (entry) => entry.name === roomType || entry.room_type === roomType,
      ) ?? null
    );
  };

  const buildRoomTypeEntryFromTemplate = (
    rt: RoomTypeEntry,
    roomtypesConfig: unknown,
    findDefaultRoomTemplate: (name: string) => RoomConfigTemplate | null,
  ) => {
    const configItem = resolveConfigItemForRoomType(roomtypesConfig, rt.room_type);
    const descriptions = resolveRoomTypeDescriptions(rt, findDefaultRoomTemplate);
    const isBookable = rt.is_bookable ?? true;
    return {
      ...rt,
      all_ids: rt.all_ids ?? [rt.id],
      image_url: descriptions.image_url,
      room_type: rt.room_type,
      price_per_person: rt.price_per_person ?? 0,
      is_bookable: isBookable,
      order: configItem?.order ?? 1,
      name: configItem?.name ?? rt.room_type,
      description_1: descriptions.description_1,
      description_2: descriptions.description_2,
      description_3: descriptions.description_3,
    };
  };

  const findRoomTemplateByName = (
    defaultRoomConfig: RoomConfigTemplate[],
    roomTypeName: string,
  ): RoomConfigTemplate | null => {
    if (!Array.isArray(defaultRoomConfig) || defaultRoomConfig.length === 0) {
      return null;
    }
    return (
      defaultRoomConfig.find(
        (template) =>
          template.name &&
          roomTypeName &&
          template.name.toLowerCase().trim() === roomTypeName.toLowerCase().trim(),
      ) || null
    );
  };

  const handleKamertypesEditClick = () => {
    setEditingBookingSection('kamertypes');
    const roomtypesConfig = getMergedSetting('roomtypes_config_override', 'roomtypes_config', []);
    const orgSettings = bookingSettings?.org_settings || {};
    const defaultRoomConfig = (orgSettings?.default_room_config || []) as RoomConfigTemplate[];
    const findDefaultRoomTemplate = (name: string) =>
      findRoomTemplateByName(defaultRoomConfig, name);
    const merged =
      bookingSettings?.room_types?.map((rt: RoomTypeEntry) =>
        buildRoomTypeEntryFromTemplate(rt, roomtypesConfig, findDefaultRoomTemplate),
      ) || ([] as RoomTypeEntry[]);
    setBookingEditData({
      room_types: merged as RoomTypeEntry[],
      roomtypes_config_override: roomtypesConfig,
    });
  };

  const findExtraTemplateByName = (
    defaultExtrasConfig: ExtraConfigItem[],
    extraName: string,
  ): ExtraConfigItem | null => {
    if (!Array.isArray(defaultExtrasConfig) || defaultExtrasConfig.length === 0) {
      return null;
    }
    return (
      defaultExtrasConfig.find(
        (template) =>
          template.name &&
          extraName &&
          template.name.toLowerCase().trim() === extraName.toLowerCase().trim(),
      ) || null
    );
  };

  const generateExtraId = (existingId: string | undefined, index: number): string => {
    if (existingId) {
      return existingId;
    }
    return `extra_${Date.now()}_${index}_${Math.random().toString(36).substr(2, 9)}`;
  };

  const resolveExtraImageUrl = (
    extra: ExtraConfigItem,
    defaultExtrasConfig: ExtraConfigItem[],
  ): string | null => {
    if (extra.image_url) {
      return extra.image_url;
    }
    const template = findExtraTemplateByName(defaultExtrasConfig, extra.name ?? '');
    return template?.image_url ?? null;
  };

  const resolveGuideListFlag = (
    extra: ExtraConfigItem,
    defaultExtrasConfig: ExtraConfigItem[],
  ): boolean => {
    if (typeof extra.show_in_guide_pilgrim_list === 'boolean') {
      return extra.show_in_guide_pilgrim_list;
    }
    const template = findExtraTemplateByName(defaultExtrasConfig, extra.name ?? '');
    return template?.show_in_guide_pilgrim_list === true;
  };

  const normalizeExtraForEdit = (
    extra: ExtraConfigItem,
    index: number,
    defaultExtrasConfig: ExtraConfigItem[],
  ): ExtraConfigItem => ({
    ...extra,
    id: generateExtraId(extra.id, index),
    category: extra.category ?? null,
    max_per_person: resolveMaxPerPerson(extra),
    name: extra.name ?? '',
    text_field_1: extra.text_field_1 ?? '',
    text_field_2: extra.text_field_2 ?? '',
    text_field_3: extra.text_field_3 ?? '',
    price_per_person: extra.price_per_person ?? 0,
    order: extra.order !== undefined ? extra.order : index,
    image_url: resolveExtraImageUrl(extra, defaultExtrasConfig),
    show_in_guide_pilgrim_list: resolveGuideListFlag(extra, defaultExtrasConfig),
  });

  const handleExtrasEditClick = () => {
    setEditingBookingSection('extras');
    const tripOverride = bookingSettings?.trip_settings?.extras_config_override;
    const extrasConfig =
      tripOverride !== undefined && tripOverride !== null
        ? tripOverride
        : getMergedSetting('extras_config_override', 'extras_config', []);
    const orgSettings = bookingSettings?.org_settings || {};
    const defaultExtrasConfig = (orgSettings?.extras_config || []) as ExtraConfigItem[];
    const normalizedExtras = Array.isArray(extrasConfig)
      ? (extrasConfig as ExtraConfigItem[]).map((extra, index) =>
          normalizeExtraForEdit(extra, index, defaultExtrasConfig),
        )
      : [];
    setBookingEditData({ extras_config_override: normalizedExtras });
  };

  const patchExtrasConfig = (index: number, patch: Partial<ExtraConfigItem>) => {
    const updated = [...(bookingEditData.extras_config_override || [])];
    updated[index] = { ...updated[index], ...patch };
    setBookingEditData({ ...bookingEditData, extras_config_override: updated });
  };

  const updateExtrasConfigField = (index: number, field: keyof ExtraConfigItem, value: unknown) =>
    patchExtrasConfig(index, { [field]: value });

  const renderExtrasEditImageCell = (extra: ExtraConfigItem, index: number) => {
    const uploadKey = extra.id || index;
    const isUploading = uploadingExtraImages[uploadKey] || false;
    const buttonClass = isUploading
      ? 'cursor-not-allowed bg-gray-300 text-gray-500'
      : 'bg-yellow-400 text-gray-800 hover:bg-yellow-500';
    return (
      <div className="space-y-2">
        {extra.image_url ? (
          <div className="mb-2">
            <Image
              src={extra.image_url}
              alt={translate('upload.photoFor', {
                name: extra.name || translate('upload.extraFallbackName'),
              })}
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
            disabled={isUploading}
            className="hidden"
            id={`trip-extra-image-upload-${uploadKey}`}
          />
          <label
            htmlFor={`trip-extra-image-upload-${uploadKey}`}
            className={`inline-flex cursor-pointer items-center rounded px-3 py-1.5 text-xs transition-colors ${buttonClass}`}
          >
            {isUploading ? (
              <>
                <svg
                  className="-ms-1 me-1 h-3 w-3 animate-spin text-gray-800"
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
                {translate('upload.uploading')}
              </>
            ) : (
              <>
                <svg className="me-1 h-3 w-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
                  />
                </svg>
                {extra.image_url ? translate('upload.replace') : translate('upload.upload')}
              </>
            )}
          </label>
        </div>
      </div>
    );
  };

  const renderExtrasEditRow = (extra: ExtraConfigItem, index: number) => (
    <tr key={extra.id || index} className="border-b border-gray-100">
      <td className="px-4 py-2">
        <InputField
          type="number"
          value={extra.order !== undefined ? extra.order : index + 1}
          onChange={(value) =>
            updateExtrasConfigField(index, 'order', parseInt(value) || index + 1)
          }
        />
      </td>
      <td className="px-4 py-2">
        <InputField
          type="text"
          value={extra.name || ''}
          onChange={(value) => updateExtrasConfigField(index, 'name', value)}
        />
      </td>
      <td className="px-4 py-2">
        <ExtraCategorySelect
          value={extra.category}
          onChange={(category) =>
            patchExtrasConfig(index, {
              ...applyExtraCategory({}, category),
              ...(category === 'hotel_upgrade' ? {} : { trip_accommodation_id: undefined }),
            })
          }
        />
        <UpgradeWholeBookingHint extra={extra} />
      </td>
      {showsUpgradeColumn(bookingEditData.extras_config_override) && (
        <td className="px-4 py-2">
          <UpgradeHotelField
            extra={extra}
            hotels={upgradeHotels}
            onChange={(hotelId) => updateExtrasConfigField(index, 'trip_accommodation_id', hotelId)}
          />
        </td>
      )}
      <td className="px-4 py-2">
        <ExtraMaxPerPersonSelect
          extra={extra}
          onChange={(maximum) => updateExtrasConfigField(index, 'max_per_person', maximum)}
        />
      </td>
      <td className="px-4 py-2">{renderExtrasEditImageCell(extra, index)}</td>
      <td className="px-4 py-2">
        <InputField
          type="text"
          value={extra.text_field_1 || ''}
          onChange={(value) => updateExtrasConfigField(index, 'text_field_1', value)}
        />
      </td>
      <td className="px-4 py-2">
        <InputField
          type="text"
          value={extra.text_field_2 || ''}
          onChange={(value) => updateExtrasConfigField(index, 'text_field_2', value)}
        />
      </td>
      <td className="px-4 py-2">
        <InputField
          type="text"
          value={extra.text_field_3 || ''}
          onChange={(value) => updateExtrasConfigField(index, 'text_field_3', value)}
        />
      </td>
      <td className="px-4 py-2">
        <InputField
          type="number"
          value={extra.price_per_person || ''}
          onChange={(value) =>
            updateExtrasConfigField(index, 'price_per_person', parseFloat(value) || 0)
          }
        />
      </td>
      <td className="px-4 py-2">
        <GuideListToggle
          extraName={extra.name || ''}
          checked={extra.show_in_guide_pilgrim_list === true}
          onChange={(checked) =>
            updateExtrasConfigField(index, 'show_in_guide_pilgrim_list', checked)
          }
        />
      </td>
      <td className="px-4 py-2">
        <button
          onClick={() => {
            const updated = [...(bookingEditData.extras_config_override || [])];
            updated.splice(index, 1);
            setBookingEditData({ ...bookingEditData, extras_config_override: updated });
          }}
          className="text-red-500 transition-colors hover:text-red-700"
          title={translateCommon('actions.delete')}
        >
          <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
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
  );

  const renderRoomTypeImageCell = (roomType: RoomConfigTemplate, index: number) => {
    const uploadKey = roomType.room_type || index;
    const isUploading = uploadingRoomTypeImages[uploadKey] || false;
    const buttonClass = isUploading
      ? 'cursor-not-allowed bg-gray-300 text-gray-500'
      : 'bg-yellow-400 text-gray-800 hover:bg-yellow-500';
    return (
      <div className="space-y-2">
        {roomType.image_url ? (
          <div className="mb-2">
            <Image
              src={roomType.image_url}
              alt={translate('upload.photoFor', {
                name: roomType.room_type || translate('upload.roomTypeFallbackName'),
              })}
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
            disabled={isUploading}
            className="hidden"
            id={`trip-room-type-image-upload-${uploadKey}`}
          />
          <label
            htmlFor={`trip-room-type-image-upload-${uploadKey}`}
            className={`inline-flex cursor-pointer items-center rounded px-3 py-1.5 text-xs transition-colors ${buttonClass}`}
          >
            {isUploading ? (
              <>
                <svg
                  className="-ms-1 me-1 h-3 w-3 animate-spin text-gray-800"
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
                {translate('upload.uploading')}
              </>
            ) : (
              <>
                <svg className="me-1 h-3 w-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
                  />
                </svg>
                {roomType.image_url ? translate('upload.replace') : translate('upload.upload')}
              </>
            )}
          </label>
        </div>
      </div>
    );
  };

  const resolveIsBookable = (value: unknown): boolean => (value ?? true) as boolean;

  const handleRoomTypeFieldChange = (
    index: number,
    field: keyof RoomConfigTemplate,
    value: unknown,
  ) => {
    const updated = [...(bookingEditData.room_types || [])];
    updated[index] = { ...updated[index], [field]: value };
    setBookingEditData({ ...bookingEditData, room_types: updated });
  };

  const renderRoomTypeEditRow = (roomType: RoomConfigTemplate, index: number) => (
    <tr key={roomType.room_type || index} className="border-b border-gray-100">
      <td className="px-4 py-2">
        <p className="font-medium text-gray-800">{roomType.room_type || '-'}</p>
      </td>
      <td className="px-4 py-2">{renderRoomTypeImageCell(roomType, index)}</td>
      <td className="px-4 py-2">
        <InputField
          type="text"
          value={roomType.description_1 || ''}
          onChange={(value) => handleRoomTypeFieldChange(index, 'description_1', value)}
        />
      </td>
      <td className="px-4 py-2">
        <InputField
          type="text"
          value={roomType.description_2 || ''}
          onChange={(value) => handleRoomTypeFieldChange(index, 'description_2', value)}
        />
      </td>
      <td className="px-4 py-2">
        <InputField
          type="text"
          value={roomType.description_3 || ''}
          onChange={(value) => handleRoomTypeFieldChange(index, 'description_3', value)}
        />
      </td>
      <td className="px-4 py-2">
        <InputField
          type="number"
          value={roomType.price_per_person || ''}
          onChange={(value) =>
            handleRoomTypeFieldChange(index, 'price_per_person', parseFloat(value) || 0)
          }
          placeholder="0.00"
          min={0}
        />
      </td>
      <td className="px-4 py-2">
        <label className="relative inline-flex cursor-pointer items-center">
          <input
            type="checkbox"
            checked={resolveIsBookable(roomType.is_bookable)}
            onChange={(e) => handleRoomTypeFieldChange(index, 'is_bookable', e.target.checked)}
            className="peer sr-only"
          />
          <div className="peer h-6 w-11 rounded-full bg-gray-200 peer-checked:bg-yellow-400 peer-focus:ring-4 peer-focus:ring-yellow-300 peer-focus:outline-none after:absolute after:top-[2px] after:left-[2px] after:h-5 after:w-5 after:rounded-full after:border after:border-gray-300 after:bg-white after:transition-all after:content-[''] peer-checked:after:translate-x-full peer-checked:after:border-white rtl:after:right-[2px] rtl:after:left-auto rtl:peer-checked:after:-translate-x-full"></div>
        </label>
      </td>
    </tr>
  );

  const initializeReisinformatieEditData = () => {
    setEditingBookingSection('reisinformatie');
    const tripSettings = bookingSettings?.trip_settings || {};
    const currentLonginfo = (tripSettings.longinfo_override as string) || '';
    setBookingEditData({ longinfo_override: currentLonginfo });
  };

  const getLonginfoTemplateData = () => {
    const flights = bookingSettings?.flights || trip?.flights || [];
    const accommodations = bookingSettings?.accommodations || trip?.accommodations || [];
    const extras = getMergedSetting('extras_config_override', 'extras_config', []);
    const extrasArray = Array.isArray(extras) ? extras : [];
    return { flights, accommodations, extras: extrasArray };
  };

  const resolveDisplayLonginfo = (): string => {
    const tripSettings = bookingSettings?.trip_settings || {};
    const rawLonginfo = (tripSettings.longinfo_override as string) || '';
    if (!trip || !rawLonginfo) {
      return rawLonginfo;
    }
    return resolveTripTemplate({ template: rawLonginfo, trip, ...getLonginfoTemplateData() });
  };

  const renderRoomTypeViewImage = (rt: RoomTypeEntry) => {
    if (rt.image_url) {
      return (
        <Image
          src={rt.image_url}
          alt={translate('upload.photoFor', {
            name: rt.room_type || translate('upload.roomTypeFallbackName'),
          })}
          width={100}
          height={100}
          className="max-h-[100px] max-w-[100px] rounded border border-gray-200 bg-white object-cover p-1"
        />
      );
    }
    return <span className="text-sm text-gray-400">{translate('upload.noPhoto')}</span>;
  };

  const renderBookableIndicator = (isBookable: boolean) => (
    <div className={`h-6 w-11 rounded-full ${isBookable ? 'bg-yellow-400' : 'bg-gray-200'}`}>
      <div
        className={`ms-0.5 mt-0.5 h-5 w-5 rounded-full bg-white transition-transform ${isBookable ? 'translate-x-5 rtl:-translate-x-5' : ''}`}
      ></div>
    </div>
  );

  const renderRoomTypeViewRow = (rt: RoomTypeEntry, index: number, roomtypesConfig: unknown) => {
    const configItem = resolveConfigItemForRoomType(roomtypesConfig, rt.room_type);
    const displayName = configItem?.name || rt.room_type || '-';
    const isBookable = (rt.is_bookable ?? true) as boolean;
    const priceFormatted = rt.price_per_person ? Number(rt.price_per_person).toFixed(2) : '0.00';
    return (
      <tr key={rt.room_type || index} className="border-b border-gray-100">
        <td className="px-4 py-2 text-gray-600">
          <p className="font-medium">
            <bdi>{displayName}</bdi>
          </p>
        </td>
        <td className="px-4 py-2">{renderRoomTypeViewImage(rt)}</td>
        <td className="px-4 py-2 text-gray-600">{rt.description_1 || '-'}</td>
        <td className="px-4 py-2 text-gray-600">{rt.description_2 || '-'}</td>
        <td className="px-4 py-2 text-gray-600">{rt.description_3 || '-'}</td>
        <td className="px-4 py-2 text-gray-600">€{priceFormatted}</td>
        <td className="px-4 py-2 text-gray-600">{renderBookableIndicator(isBookable)}</td>
      </tr>
    );
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader currentPage="reizen" />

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
                {translate('tabs.tripInfo')}
              </button>
              <button
                onClick={() => setActiveTab('statistieken')}
                className={`flex-1 px-4 py-2 text-lg font-medium ${
                  activeTab === 'statistieken'
                    ? 'border-b-2 border-yellow-400 text-gray-900'
                    : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                {translate('tabs.statistics')}
              </button>
              {!tripIsHajj && (
                <button
                  onClick={() => setActiveTab('boekingen')}
                  className={`flex-1 px-4 py-2 text-lg font-medium ${
                    activeTab === 'boekingen'
                      ? 'border-b-2 border-yellow-400 text-gray-900'
                      : 'text-gray-500 hover:text-gray-700'
                  }`}
                >
                  {translate('tabs.bookingSettings')}
                </button>
              )}
            </nav>
          </div>
        </div>

        {trip && <HajjReadOnlyNotice trip={trip} />}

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
                      value={editData.trip_name || ''}
                      onChange={(e) => setEditData({ ...editData, trip_name: e.target.value })}
                      dir="auto"
                      className="w-[460px] rounded border border-gray-300 bg-white px-2 py-1 text-2xl font-bold text-gray-800"
                    />
                    <div className="flex items-center space-x-2 rtl:space-x-reverse">
                      <button
                        onClick={handleDeleteTrip}
                        className="rounded bg-red-500 px-4 py-2 text-white hover:bg-red-600"
                      >
                        {translateCommon('actions.delete')}
                      </button>
                      <button
                        onClick={handleCancelEdit}
                        className="rounded border border-yellow-400 bg-white px-4 py-2 text-yellow-400 hover:bg-yellow-50"
                      >
                        {translateCommon('actions.cancel')}
                      </button>
                      <button
                        onClick={handleSaveEdit}
                        className={`rounded px-4 py-2 ${
                          archivedRenameUnchanged || isSavingEdit
                            ? 'cursor-not-allowed bg-gray-300 text-gray-500'
                            : 'bg-yellow-400 text-white hover:bg-yellow-500'
                        }`}
                        disabled={archivedRenameUnchanged || isSavingEdit}
                      >
                        {translateCommon('actions.save')}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-3">
                    <PageTitle title={trip.trip_name} className="mb-0" />
                    <TripTypeBadge trip={trip} />
                    {/* Card #562: shown on archived trips too, to rename them. */}
                    {/* Card #766: not on a read-only Hajj trip. */}
                    {!trip.hajj_read_only && (
                      <EditButton onClick={() => handleEditClick('trip-basic')} />
                    )}
                  </div>
                )}
              </div>

              <TripCreatedByLabel
                createdOnBehalfByAdmin={trip.created_on_behalf_by_admin}
                organizationId={trip.organization_id}
              />

              {/* Trip Details Grid */}
              <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
                <div>
                  {editingSection === 'trip-basic' ? (
                    <>
                      <label className="mb-1 block text-sm font-medium text-gray-700">
                        {translate('fields.startDate')}
                      </label>
                      <input
                        type="date"
                        value={editData.start_date || ''}
                        onChange={(e) => setEditData({ ...editData, start_date: e.target.value })}
                        disabled={tripIsArchived}
                        className={`h-9 w-full rounded border border-gray-300 px-2 py-1 text-lg ${
                          tripIsArchived
                            ? 'cursor-not-allowed bg-gray-100 text-gray-500'
                            : 'bg-white text-gray-900'
                        }`}
                      />
                    </>
                  ) : (
                    <DataField
                      label={translate('fields.startDate')}
                      value={formatDate(trip.start_date)}
                    />
                  )}
                </div>
                <div>
                  {editingSection === 'trip-basic' ? (
                    <>
                      <label className="mb-1 block text-sm font-medium text-gray-700">
                        {translate('fields.endDate')}
                      </label>
                      <input
                        type="date"
                        value={editData.end_date || ''}
                        onChange={(e) => setEditData({ ...editData, end_date: e.target.value })}
                        disabled={tripIsArchived}
                        className={`h-9 w-full rounded border border-gray-300 px-2 py-1 text-lg ${
                          tripIsArchived
                            ? 'cursor-not-allowed bg-gray-100 text-gray-500'
                            : 'bg-white text-gray-900'
                        }`}
                      />
                    </>
                  ) : (
                    <DataField
                      label={translate('fields.endDate')}
                      value={formatDate(trip.end_date)}
                    />
                  )}
                </div>
                <div>
                  {editingSection === 'trip-basic' ? (
                    <>
                      <label className="mb-1 block text-sm font-medium text-gray-700">
                        {translate('fields.cityCount')}
                      </label>
                      <select
                        value={editData.city_count || 2}
                        onChange={(e) => {
                          const newAantalSteden = parseInt(e.target.value);
                          const currentAccommodations =
                            editData.accommodations || trip?.accommodations || [];
                          // Card #801: an upgrade hotel is not a city.
                          const currentAccommodationsCount =
                            standardHotels<AccommodationDisplay>(currentAccommodations).length;

                          // If increasing city_count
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
                                time_zone: '',
                              });
                            }

                            setEditData({
                              ...editData,
                              city_count: newAantalSteden,
                              accommodations: newAccommodations,
                            });
                          }
                          // If decreasing city_count
                          else if (newAantalSteden < currentAccommodationsCount) {
                            // Show modal to let user select which accommodations to delete
                            const excessCount = currentAccommodationsCount - newAantalSteden;
                            setAccommodationsToDelete([]); // Start with no accommodations selected
                            setShowDeleteAccommodationModal(true);

                            // Store the new city_count temporarily (will be applied after modal confirmation)
                            setEditData({
                              ...editData,
                              city_count: newAantalSteden,
                              _pendingAantalSteden: newAantalSteden,
                              _excessAccommodations: excessCount,
                            });
                          }
                          // If city_count stays the same
                          else {
                            setEditData({ ...editData, city_count: newAantalSteden });
                          }
                        }}
                        disabled={trip?.status === 'archived'}
                        className={`h-9 w-full rounded border border-gray-300 px-2 py-1 text-center text-lg text-gray-900 ${
                          trip?.status === 'archived'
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
                          : trip.city_count || '2';
                      return (
                        <DataField label={translate('fields.cityCount')} value={uniqueCities} />
                      );
                    })()
                  )}
                </div>
                <div>
                  <DataField
                    label={translate('fields.status')}
                    value={(() => {
                      const status = calculateTripStatus(trip.start_date, trip.end_date);
                      return (
                        <span
                          className={`inline-flex rounded-full px-2 py-1 text-base font-semibold ${getTripStatusColor(status)}`}
                        >
                          {translateStatus(status)}
                        </span>
                      );
                    })()}
                  />
                </div>
              </div>
              {editingSection === 'trip-basic' && (
                <div className="mt-4 w-1/4">
                  <TripLeadGuideField
                    organizationId={trip.organization_id}
                    leadGuideId={editData.lead_guide_id}
                    disabled={tripIsArchived}
                    onChange={(change) => setEditData({ ...editData, ...change })}
                  />
                </div>
              )}
            </div>

            {/* Vlucht Section */}
            <div className="rounded-lg bg-white p-6 shadow">
              <div className="mb-6 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <SectionTitle
                    title={translate('sections.flight')}
                    className="mb-0 border-b-2 border-yellow-400 pb-2"
                  />
                </div>
                {editingSection === 'vlucht' && (
                  <div className="flex items-center space-x-2 rtl:space-x-reverse">
                    <button
                      onClick={handleCancelEdit}
                      className="rounded border border-yellow-400 bg-white px-4 py-2 text-yellow-400 hover:bg-yellow-50"
                    >
                      {translateCommon('actions.cancel')}
                    </button>
                    <button
                      onClick={handleSaveEdit}
                      disabled={isSavingEdit}
                      className="rounded bg-yellow-400 px-4 py-2 text-white hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {translateCommon('actions.save')}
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
                        <Plane className="h-5 w-5 rtl:-scale-x-100" />{' '}
                        {translate('flight.outbound')}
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
                                      {translate('flight.part', { number: flight.leg_order })}
                                    </span>
                                  )}
                                  {/* DEZE KNOP OPENT DE MODAL — card #562: niet op gearchiveerde reizen */}
                                  {!tripIsArchived && (
                                    <button
                                      onClick={() => setEditingFlight(flight)}
                                      className="rounded-lg p-1.5 text-gray-400 transition-colors hover:bg-yellow-50 hover:text-yellow-600"
                                      title={translate('flight.edit')}
                                    >
                                      <Image
                                        src="/icons/Edit_icon.png"
                                        alt={translateCommon('actions.edit')}
                                        width={20}
                                        height={20}
                                        className="h-5 w-5"
                                      />
                                    </button>
                                  )}
                                </div>
                              </div>

                              <div className="flex items-stretch justify-between">
                                <div className="flex min-w-0 flex-1 flex-col">
                                  <div className="text-xl font-bold text-gray-900">
                                    <FlightEndTime
                                      flight={flight}
                                      end="departure"
                                      className="block"
                                    />
                                  </div>
                                  <div className="mt-0.5 text-xs font-medium text-gray-500">
                                    {formatDateShortWeekday(
                                      flight.departure_date,
                                      undefined,
                                      locale,
                                    )}
                                  </div>
                                  <div
                                    className="mt-auto truncate pt-1 text-sm text-gray-600"
                                    title={flight.departure_airport}
                                  >
                                    {flight.departure_airport}
                                  </div>
                                </div>

                                <div className="flex flex-col items-center justify-start px-4 pt-1.5">
                                  <div className="flex items-center gap-1">
                                    <div className="h-2 w-2 rounded-full bg-gray-300"></div>
                                    <div className="h-[2px] w-12 bg-gray-300"></div>
                                    <Plane className="h-4 w-4 rotate-90 transform text-gray-400 rtl:rotate-180" />
                                    <div className="h-[2px] w-12 bg-gray-300"></div>
                                    <div className="h-2 w-2 rounded-full bg-yellow-400"></div>
                                  </div>
                                </div>

                                <div className="flex min-w-0 flex-1 flex-col text-end">
                                  <div className="text-xl font-bold text-gray-900">
                                    <FlightEndTime
                                      flight={flight}
                                      end="arrival"
                                      className="block"
                                    />
                                  </div>
                                  <div
                                    aria-hidden="true"
                                    className="invisible mt-0.5 text-xs font-medium text-gray-500"
                                  >
                                    &nbsp;
                                  </div>
                                  <div
                                    className="mt-auto truncate pt-1 text-sm text-gray-600"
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
                          {translate('flight.noOutbound')}
                        </div>
                      )}
                    </div>

                    {/* KOLOM 2: TERUGVLUCHT(EN) */}
                    <div>
                      <h4 className="mb-3 flex items-center gap-2 text-lg font-normal text-gray-700">
                        <Plane className="h-5 w-5 rotate-180 transform rtl:-scale-x-100" />{' '}
                        {translate('flight.return')}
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
                                      {translate('flight.part', { number: flight.leg_order })}
                                    </span>
                                  )}
                                  {/* DEZE KNOP OPENT DE MODAL — card #562: niet op gearchiveerde reizen */}
                                  {!tripIsArchived && (
                                    <button
                                      onClick={() => setEditingFlight(flight)}
                                      className="rounded-lg p-1.5 text-gray-400 transition-colors hover:bg-yellow-50 hover:text-yellow-600"
                                      title={translate('flight.edit')}
                                    >
                                      <Image
                                        src="/icons/Edit_icon.png"
                                        alt={translateCommon('actions.edit')}
                                        width={20}
                                        height={20}
                                        className="h-5 w-5"
                                      />
                                    </button>
                                  )}
                                </div>
                              </div>

                              <div className="flex items-stretch justify-between">
                                <div className="flex min-w-0 flex-1 flex-col">
                                  <div className="text-xl font-bold text-gray-900">
                                    <FlightEndTime
                                      flight={flight}
                                      end="departure"
                                      className="block"
                                    />
                                  </div>
                                  <div className="mt-0.5 text-xs font-medium text-gray-500">
                                    {formatDateShortWeekday(
                                      flight.departure_date,
                                      undefined,
                                      locale,
                                    )}
                                  </div>
                                  <div
                                    className="mt-auto truncate pt-1 text-sm text-gray-600"
                                    title={flight.departure_airport}
                                  >
                                    {flight.departure_airport}
                                  </div>
                                </div>

                                <div className="flex flex-col items-center justify-start px-4 pt-1.5">
                                  <div className="flex items-center gap-1">
                                    <div className="h-2 w-2 rounded-full bg-gray-300"></div>
                                    <div className="h-[2px] w-12 bg-gray-300"></div>
                                    <Plane className="h-4 w-4 rotate-90 transform text-gray-400 rtl:rotate-180" />
                                    <div className="h-[2px] w-12 bg-gray-300"></div>
                                    <div className="h-2 w-2 rounded-full bg-yellow-400"></div>
                                  </div>
                                </div>

                                <div className="flex min-w-0 flex-1 flex-col text-end">
                                  <div className="text-xl font-bold text-gray-900">
                                    <FlightEndTime
                                      flight={flight}
                                      end="arrival"
                                      className="block"
                                    />
                                  </div>
                                  <div
                                    aria-hidden="true"
                                    className="invisible mt-0.5 text-xs font-medium text-gray-500"
                                  >
                                    &nbsp;
                                  </div>
                                  <div
                                    className="mt-auto truncate pt-1 text-sm text-gray-600"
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
                          {translate('flight.noReturn')}
                        </div>
                      )}
                    </div>
                  </div>
                  {/* --- EINDE VLUCHT WEERGAVE --- */}
                </div>
              ) : (
                <p className="text-gray-500">{translate('flight.none')}</p>
              )}
            </div>

            {/* Verblijf Section */}
            <div className="rounded-lg bg-white p-6 shadow">
              <div className="mb-6 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <SectionTitle
                    title={translate('sections.stay')}
                    className="mb-0 border-b-2 border-yellow-400 pb-2"
                  />
                  {editingSection !== 'verblijf' &&
                    editingSection !== 'trip-basic' &&
                    trip?.status !== 'archived' && (
                      <EditButton onClick={() => handleEditClick('verblijf')} />
                    )}
                  {tripIsArchived && hasUpgradeHotels && (
                    <span className="rounded-full bg-gray-100 px-3 py-1 text-sm font-semibold text-gray-700">
                      {translateUpgradeHotel('archivedBadge')}
                    </span>
                  )}
                </div>
                {isAccommodationEditMode && (
                  <div className="flex items-center space-x-2 rtl:space-x-reverse">
                    <button
                      onClick={handleCancelEdit}
                      className="rounded border border-yellow-400 bg-white px-4 py-2 text-yellow-400 hover:bg-yellow-50"
                    >
                      {translateCommon('actions.cancel')}
                    </button>
                    <button
                      onClick={handleSaveEdit}
                      disabled={isSavingEdit}
                      className="rounded bg-yellow-400 px-4 py-2 text-white hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {translateCommon('actions.save')}
                    </button>
                  </div>
                )}
              </div>

              {(() => {
                const accommodationsToDisplay = resolveAccommodationsToDisplay();
                const shouldShow = resolveAccommodationsShouldShow(accommodationsToDisplay);
                if (!shouldShow) {
                  return <p className="text-gray-500">{translate('accommodation.none')}</p>;
                }
                return (
                  <div className="space-y-6">
                    {tripIsArchived && hasUpgradeHotels && (
                      <p className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-blue-900">
                        {translateUpgradeHotel('archivedNotice')}
                      </p>
                    )}
                    {accommodationsToDisplay.map(
                      (accommodation: AccommodationDisplay, position: number) =>
                        renderAccommodationCard(
                          accommodation,
                          position,
                          formRowIndex(accommodation, position),
                        ),
                    )}
                  </div>
                );
              })()}
            </div>

            {/* Transport Section */}
            <div className="rounded-lg bg-white p-6 shadow">
              <div className="mb-6 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <SectionTitle
                    title={translate('sections.transport')}
                    className="mb-0 border-b-2 border-yellow-400 pb-2"
                  />
                  {editingSection !== 'transport' && trip?.status !== 'archived' && (
                    <EditButton onClick={() => handleEditClick('transport')} />
                  )}
                </div>
                {editingSection === 'transport' && (
                  <div className="flex items-center space-x-2 rtl:space-x-reverse">
                    <button
                      onClick={handleCancelEdit}
                      className="rounded border border-yellow-400 bg-white px-4 py-2 text-yellow-400 hover:bg-yellow-50"
                    >
                      {translateCommon('actions.cancel')}
                    </button>
                    <button
                      onClick={handleSaveEdit}
                      disabled={isSavingEdit}
                      className="rounded bg-yellow-400 px-4 py-2 text-white hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {translateCommon('actions.save')}
                    </button>
                  </div>
                )}
              </div>

              {trip.transport.length > 0 ? (
                <div className="space-y-4">
                  {trip.transport.map((transport, index) => renderTransportCard(transport, index))}
                </div>
              ) : (
                <p className="text-gray-500">{translate('transport.none')}</p>
              )}
            </div>

            {/* Pelgrims Section */}
            <div className="rounded-lg bg-white p-6 shadow">
              <div className="mb-6 flex items-center justify-between">
                <div className="flex items-center">
                  <SectionTitle
                    title={(() => {
                      const filteredPilgrims = getFilteredPilgrims();
                      const totalPilgrims = trip?.pilgrims?.length || 0;
                      if (
                        (searchQuery || selectedExtraCode || appStatuses.selectedStatus) &&
                        filteredPilgrims.length !== totalPilgrims
                      ) {
                        return translate('pilgrims.titleFiltered', {
                          shown: filteredPilgrims.length,
                          total: totalPilgrims,
                        });
                      }
                      return totalPilgrims > 0
                        ? translate('pilgrims.titleWithCount', { count: totalPilgrims })
                        : translate('pilgrims.title');
                    })()}
                    className="mb-0"
                  />
                </div>
                <div className="flex items-center space-x-4 rtl:space-x-reverse">
                  {!tripIsHajj && filterOptions.length > 0 && (
                    <ExtraFilterSelect
                      options={filterOptions}
                      value={selectedExtraCode}
                      onChange={setSelectedExtraCode}
                    />
                  )}
                  <div className="relative">
                    <input
                      type="text"
                      placeholder={translateCommon('actions.search')}
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="rounded-lg border border-gray-300 py-2 ps-10 pe-3 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                    />
                    <svg
                      className="absolute start-3 top-2.5 h-5 w-5 text-gray-400"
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
                  {trip?.status !== 'archived' && (
                    <button
                      onClick={handleAddPilgrimClick}
                      className="rounded-lg bg-yellow-400 px-4 py-2 text-gray-800 transition-colors hover:bg-yellow-500"
                    >
                      {translateCommon('actions.add')}
                    </button>
                  )}
                </div>
              </div>

              {trip?.pilgrims && trip.pilgrims.length > 0 && (
                <>
                  <AppStatusFilter
                    totals={appStatuses.totals}
                    selected={appStatuses.selectedStatus}
                    onChange={appStatuses.setSelectedStatus}
                  />
                  {getFilteredPilgrims().length > 0 ? (
                    <>
                      {(() => {
                        // Card #766: what a booking fills, so not on a Hajj trip.
                        const bookingColumns: Column<Pilgrim>[] = [
                          {
                            header: translate('pilgrims.columns.extras'),
                            render: (pilgrim) => (
                              <PilgrimExtrasCell
                                pilgrimName={`${pilgrim.first_name} ${pilgrim.last_name}`}
                                extras={extrasIndex.get(pilgrim.id)}
                              />
                            ),
                          },
                          {
                            header: translate('pilgrims.columns.booking'),
                            render: (pilgrim) => (
                              <TripPilgrimBookingCell pilgrim={pilgrim as PilgrimWithGroup} />
                            ),
                          },
                        ];
                        const columns: Column<Pilgrim>[] = [
                          {
                            header: translate('pilgrims.columns.firstName'),
                            accessor: 'first_name',
                            sortable: true,
                            field: 'first_name',
                          },
                          {
                            header: translate('pilgrims.columns.lastName'),
                            accessor: 'last_name',
                            sortable: true,
                            field: 'last_name',
                          },
                          {
                            header: translate('pilgrims.columns.group'),
                            render: (pilgrim) => (
                              <span className="text-gray-800">
                                {(pilgrim as Pilgrim & { group_name?: string }).group_name || '-'}
                              </span>
                            ),
                            sortable: true,
                            field: 'group_name',
                          },
                          {
                            header: translate('pilgrims.columns.appStatus'),
                            render: (pilgrim) => (
                              <AppStatusCell appStatus={appStatuses.byPilgrim.get(pilgrim.id)} />
                            ),
                          },
                          ...(tripIsHajj ? [] : bookingColumns),
                          {
                            header: '',
                            render: (pilgrim) =>
                              trip?.status !== 'archived' ? (
                                <div className="flex items-center justify-center">
                                  <TripPilgrimRemoveAction
                                    pilgrim={pilgrim as PilgrimWithGroup}
                                    isRemoving={removingPilgrim === pilgrim.id}
                                    onRemove={() =>
                                      handleRemovePilgrimClick(
                                        pilgrim.id,
                                        `${pilgrim.first_name} ${pilgrim.last_name}`,
                                      )
                                    }
                                  />
                                </div>
                              ) : null,
                          },
                        ];

                        return (
                          <>
                            <DashboardTable
                              maskRows
                              columns={columns}
                              data={getCurrentPagePilgrims()}
                              onRowClick={(pilgrim) => {
                                router.push(`/dashboard/organisator/pelgrims/${pilgrim.id}`);
                              }}
                              onSort={(field) => {
                                if (
                                  field === 'first_name' ||
                                  field === 'last_name' ||
                                  field === 'group_name'
                                ) {
                                  handleSort(field as 'first_name' | 'last_name' | 'group_name');
                                }
                              }}
                              sortField={sortField}
                              sortDirection={sortDirection}
                            />

                            {/* Pagination */}
                            {getTotalPages() > 1 && (
                              <PageNumberPagination
                                currentPage={currentPage}
                                totalPages={getTotalPages()}
                                onPageChange={handlePageChange}
                              />
                            )}
                          </>
                        );
                      })()}
                    </>
                  ) : (
                    <p className="py-8 text-center text-gray-500">
                      {translate('pilgrims.noMatch')}
                    </p>
                  )}
                </>
              )}
              {(!trip?.pilgrims || trip.pilgrims.length === 0) && (
                <p className="text-gray-500">{translate('pilgrims.none')}</p>
              )}
            </div>

            {/* Groepen Section */}
            <div className="rounded-lg bg-white p-6 shadow">
              <div className="mb-6 flex items-center justify-between">
                <div className="flex items-center">
                  <SectionTitle title={translate('sections.groups')} className="mb-0" />
                </div>
                {trip?.status !== 'archived' && (
                  <div className="flex items-center space-x-4 rtl:space-x-reverse">
                    <button
                      onClick={() => setShowCreateGroupModal(true)}
                      disabled={creatingGroup}
                      className="rounded-lg bg-yellow-400 px-4 py-2 text-gray-800 transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {creatingGroup
                        ? translate('groups.creating')
                        : translateCommon('actions.add')}
                    </button>
                    {(trip?.groups ?? []).length === 0 ? (
                      <button
                        onClick={handleConfirmRefreshGroups}
                        disabled={refreshingGroups}
                        className="rounded-lg bg-yellow-400 px-4 py-2 text-gray-800 transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {refreshingGroups
                          ? translateCommon('status.busy')
                          : translate('groups.arrange')}
                      </button>
                    ) : (
                      <button
                        onClick={handleRefreshGroupsClick}
                        disabled={refreshingGroups}
                        className="p-2 text-gray-400 hover:text-gray-600 disabled:cursor-not-allowed disabled:opacity-50"
                        title={translate('groups.rearrange')}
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
                    )}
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
                            {formatGroupGuideNames(
                              group.guides,
                              translate('groups.noGuide'),
                              locale,
                            )}
                          </p>
                          <p>
                            {translate('groups.pilgrimCount', { count: group.pilgrim_count || 0 })}
                          </p>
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
                          {translateCommon('actions.view')}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-gray-500">{translate('groups.none')}</p>
              )}
            </div>

            {/* Kamerindeling Section */}
            <div className="rounded-lg bg-white p-6 shadow">
              <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                <SectionTitle title={translate('sections.rooms')} className="mb-0" />
                {!tripIsArchived && (
                  <TripRoomRunButton
                    tripId={trip.id}
                    hasAvailability={hasRoomAvailability(accommodationData)}
                    onRoomsChanged={reloadRoomData}
                  />
                )}
              </div>

              <div className="grid grid-cols-2 gap-6">
                <StayRoomCards
                  accommodations={trip.accommodations}
                  statusOf={(id) => ({
                    hasRoomTypes: Boolean(accommodationData[id]?.roomTypeCounts?.length),
                    hasAssignments: Boolean(accommodationData[id]?.roomAssignments?.length),
                  })}
                  onView={handleRoomManagementClick}
                  renderHotel={(accommodation) => (
                    <div key={accommodation.id} className="rounded-lg border border-gray-200 p-4">
                      <SectionTitle title={accommodation.city} className="mb-4" />
                      <div className="grid grid-cols-1 gap-4">
                        <div>
                          <p className="text-lg font-bold text-gray-900">
                            {translate('accommodation.hotel')}
                          </p>
                          <p dir="auto" className="text-lg text-gray-900">
                            <bdi>{accommodation.hotel_name}</bdi>
                          </p>
                        </div>
                        <div>
                          <p className="text-lg font-bold text-gray-900">
                            {translate('rooms.availability')}
                          </p>
                          <p className="text-lg text-gray-900">
                            {accommodationData[accommodation.id]?.roomTypeCounts?.length > 0
                              ? translate('rooms.entered')
                              : translate('rooms.notEntered')}
                          </p>
                        </div>
                        <div>
                          <p className="text-lg font-bold text-gray-900">
                            {translate('sections.rooms')}
                          </p>
                          <p className="text-lg text-gray-900">
                            {(() => {
                              const roomTypeCounts =
                                accommodationData[accommodation.id]?.roomTypeCounts?.length || 0;
                              const roomAssignments =
                                accommodationData[accommodation.id]?.roomAssignments?.length || 0;

                              // Kamerindeling is alleen ingevoerd als er kamers zijn EN er assignments zijn
                              if (roomTypeCounts > 0 && roomAssignments > 0) {
                                return translate('rooms.entered');
                              } else if (roomTypeCounts > 0) {
                                return translate('rooms.notEntered');
                              } else {
                                return translate('rooms.notEntered');
                              }
                            })()}
                          </p>
                        </div>
                        <div className="mt-4 flex justify-center">
                          <button
                            onClick={() => handleRoomManagementClick(accommodation.id)}
                            className="w-3/5 rounded-lg bg-yellow-400 px-4 py-2 text-gray-800 transition-colors hover:bg-yellow-500"
                          >
                            {translateCommon('actions.view')}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                />
              </div>
            </div>

            {/* Reisschema Section */}
            <div className="rounded-lg bg-white p-6 shadow">
              <div className="mb-6 flex items-center justify-between">
                <div className="flex items-center">
                  <SectionTitle title={translate('sections.schedule')} className="mb-0" />
                </div>
                <div className="flex items-center space-x-3 rtl:space-x-reverse">
                  {scheduleData && scheduleData.length > 0 && trip?.status !== 'archived' && (
                    <button
                      onClick={handleRefreshSchedule}
                      disabled={loadingSchedule}
                      className="p-2 text-gray-400 hover:text-gray-600 disabled:cursor-not-allowed disabled:opacity-50"
                      title={translate('schedule.refresh')}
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
                  {(!scheduleData || scheduleData.length === 0) && trip?.status !== 'archived' && (
                    <button
                      onClick={handleCreateSchedule}
                      disabled={loadingSchedule}
                      className="flex items-center rounded-lg bg-yellow-400 px-4 py-2 text-gray-800 transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {loadingSchedule ? (
                        <>
                          <div className="me-2 h-4 w-4 animate-spin rounded-full border-b-2 border-gray-800"></div>
                          {translate('schedule.creating')}
                        </>
                      ) : (
                        translate('schedule.create')
                      )}
                    </button>
                  )}
                </div>
              </div>
              {scheduleData && scheduleData.length > 0 ? (
                <TripSchedule
                  key={scheduleRefreshKey}
                  tripId={tripId}
                  startDate={trip?.start_date || ''}
                  endDate={trip?.end_date || ''}
                  tripStatus={trip?.status}
                  accommodations={trip?.accommodations}
                />
              ) : (
                <p className="text-gray-500">{translate('schedule.none')}</p>
              )}
            </div>
          </div>
        )}

        {activeTab === 'statistieken' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Left Column */}
            <div className="space-y-6">
              {/* Boekingen & Omzet */}
              {!tripIsHajj && (
                <div className="flex h-[450px] flex-col rounded-lg bg-white p-6 shadow">
                  <SectionTitle title={translate('sections.bookingsRevenue')} className="mb-6" />

                  {loadingBookings ? (
                    <div className="flex flex-1 items-center justify-center">
                      <div className="flex items-center justify-center">
                        <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-yellow-400"></div>
                        <span className="ms-2 text-gray-600">
                          {translateCommon('status.loading')}
                        </span>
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
                          <div className="text-lg text-gray-600">
                            {translate('stats.bookingCount')}
                          </div>
                        </div>
                        <div className="text-center">
                          <div className="text-3xl font-bold text-yellow-400">
                            {bookingStats.totalPilgrims}
                          </div>
                          <div className="text-lg text-gray-600">
                            {translate('stats.pilgrimCount')}
                          </div>
                        </div>
                        <div className="text-center">
                          <div className="text-3xl font-bold text-yellow-400">
                            {formatCurrency(bookingStats.totalRevenue)}
                          </div>
                          <div className="text-lg text-gray-600">{translate('stats.revenue')}</div>
                        </div>
                      </div>

                      {/* Recent Bookings */}
                      <div className="flex-1">
                        {bookings.length > 0 ? (
                          (() => {
                            const columns: Column<Booking>[] = [
                              {
                                header: translate('stats.bookingNumber'),
                                render: (booking) => (
                                  <span className="font-medium text-gray-900">
                                    {booking.booking_number}
                                  </span>
                                ),
                              },
                              {
                                header: translate('stats.date'),
                                render: (booking) => (
                                  <span className="text-base text-gray-600">
                                    {formatDate(booking.created_at)}
                                  </span>
                                ),
                              },
                              {
                                header: translate('stats.amount'),
                                render: (booking) => (
                                  <span className="font-medium text-gray-900">
                                    {formatCurrency(booking.total_amount)}
                                  </span>
                                ),
                              },
                              {
                                header: translate('fields.status'),
                                render: (booking) => {
                                  const status = booking.booking_status as string;
                                  if (status === 'confirmed') {
                                    return (
                                      <span className="text-base text-gray-900">
                                        {translate('stats.status.confirmed')}
                                      </span>
                                    );
                                  } else if (status === 'cancelled' || status === 'cancelled') {
                                    return (
                                      <span className="text-base text-gray-900">
                                        {translate('stats.status.cancelled')}
                                      </span>
                                    );
                                  } else if (status === 'pending') {
                                    return (
                                      <span className="text-base font-medium text-orange-600">
                                        {translate('stats.status.pending')}
                                      </span>
                                    );
                                  }
                                  return <span className="text-base text-gray-900">{status}</span>;
                                },
                              },
                            ];

                            return (
                              <DashboardTable
                                maskRows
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
                            <p className="text-gray-500">{translate('stats.noBookings')}</p>
                          </div>
                        )}
                      </div>

                      <div className="mt-4">
                        <button
                          onClick={() =>
                            router.push(
                              `/dashboard/organisator/boekingen/overzicht?tripId=${tripId}`,
                            )
                          }
                          className="text-lg font-medium text-yellow-400 hover:text-yellow-500"
                        >
                          {translate('stats.viewAllBookings')}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* Medische en bijzondere behoeften */}
              <div className="flex h-[450px] flex-col rounded-lg bg-white p-6 shadow">
                <SectionTitle title={translate('sections.medical')} className="mb-6" />

                <div className="flex flex-1 items-center justify-center">
                  {loadingMedicalNeeds && (
                    <div className="flex items-center justify-center">
                      <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-yellow-400"></div>
                      <span className="ms-2 text-gray-600">
                        {translateCommon('status.loading')}
                      </span>
                    </div>
                  )}
                  {!loadingMedicalNeeds && !medicalNeedsData && (
                    <div className="text-lg text-gray-400">{translate('medical.none')}</div>
                  )}
                  {!loadingMedicalNeeds && medicalNeedsData && (
                    <div className="grid w-full grid-cols-2 gap-8">
                      {/* Medische aandoeningen */}
                      <div className="flex flex-col items-center">
                        <div className="mb-2 text-2xl font-bold text-yellow-400">
                          {medicalNeedsData.medicalConditions.length}
                        </div>
                        <div className="mb-4 text-lg text-gray-600">
                          {translate('medical.conditions')}
                        </div>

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
                                  label: translate('medical.noConditions'),
                                  value:
                                    medicalNeedsData.totalPilgrims -
                                    medicalNeedsData.medicalConditions.reduce(
                                      (sum: number, condition: MedicalConditionDisplay) =>
                                        sum + condition.count,
                                      0,
                                    ),
                                  color: '#e5e7eb', // Gray-200 - grijs zoals "Geen wheelchair"
                                },
                              ]}
                              size={150}
                              showLegend={true}
                              hideFromLegend={[translate('medical.noConditions')]}
                            />
                          </div>
                        ) : (
                          <div className="text-lg text-gray-400">
                            {translate('medical.noConditions')}
                          </div>
                        )}
                      </div>

                      {/* Mobiliteitsbehoeften */}
                      <div className="flex flex-col items-center border-s border-gray-200 ps-8">
                        <div className="mb-2 text-2xl font-bold text-yellow-400">
                          {medicalNeedsData.mobilityNeeds.wheelchair}
                        </div>
                        <div className="mb-4 text-lg text-gray-600">
                          {translate('medical.wheelchairUsers')}
                        </div>

                        {medicalNeedsData.mobilityNeeds.wheelchair > 0 ? (
                          <div className="w-full">
                            <PieChart
                              data={[
                                {
                                  label: translate('medical.wheelchair'),
                                  value: medicalNeedsData.mobilityNeeds.wheelchair,
                                  color: '#f59e0b',
                                },
                                {
                                  label: translate('medical.noWheelchair'),
                                  value:
                                    medicalNeedsData.totalPilgrims -
                                    medicalNeedsData.mobilityNeeds.wheelchair,
                                  color: '#e5e7eb',
                                },
                              ]}
                              size={150}
                              showLegend={true}
                              hideFromLegend={[translate('medical.noWheelchair')]}
                            />
                          </div>
                        ) : (
                          <div className="text-lg text-gray-400">
                            {translate('medical.noWheelchairUsers')}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Right Column. `gap`, not `space-y`: the `contents` fieldset below has no box for a margin. */}
            <div className="flex flex-col gap-6">
              {/* Kamerbezetting */}
              <div className="flex h-[450px] flex-col rounded-lg bg-white p-6 shadow">
                <SectionTitle title={translate('sections.occupancy')} className="mb-6" />

                <div className="flex flex-1 flex-col px-8">
                  {/* Accommodation Selector */}
                  {roomOccupancyData && roomOccupancyData.accommodations.length > 1 && (
                    <div className="mb-4">
                      <div className="flex space-x-2 rtl:space-x-reverse">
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
                      <div className="text-gray-500">{translateCommon('status.loading')}</div>
                    </div>
                  )}
                  {!loadingRoomOccupancy && !(roomOccupancyData && selectedAccommodationId) && (
                    <div className="flex flex-1 items-center justify-center">
                      <div className="text-gray-500">{translate('occupancy.noRoomData')}</div>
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
                            <div className="text-gray-500">
                              {translate('occupancy.noAccommodation')}
                            </div>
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
                            <div className="text-lg text-gray-600">
                              {translate('occupancy.occupiedRooms')}
                            </div>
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
                                        <bdi>{roomType.room_type}</bdi>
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
                                              title={translate('occupancy.roomTitle', {
                                                roomNumber: room.room_number,
                                                occupied: room.current_occupancy,
                                                places: room.places,
                                              })}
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
                          <div className="mt-6 flex space-x-4 rtl:space-x-reverse">
                            <div className="flex items-center">
                              <div className="me-2 h-4 w-4 rounded bg-gray-300"></div>
                              <span className="text-xs text-gray-600">
                                {translate('occupancy.free')}
                              </span>
                            </div>
                            <div className="flex items-center">
                              <div className="me-2 h-4 w-4 rounded bg-yellow-400"></div>
                              <span className="text-xs text-gray-600">
                                {translate('occupancy.occupied')}
                              </span>
                            </div>
                          </div>
                        </>
                      );
                    })()}
                </div>
              </div>

              {/* Configuratie */}
              {/* Card #766: `disabled` locks every control of a read-only Hajj trip. */}
              <fieldset disabled={trip.hajj_read_only} className="contents">
                <div className="flex h-[450px] flex-col rounded-lg bg-white p-6 shadow">
                  <SectionTitle title={translate('sections.configuration')} className="mb-6" />

                  <div className="flex-1 overflow-y-auto">
                    <div className="space-y-4">
                      {/* Maximale groepsgrootte */}
                      <div
                        className="flex items-center justify-between pb-4"
                        style={{ borderBottom: '1px solid #c2c2c2' }}
                      >
                        <label className="text-lg font-medium text-gray-700">
                          {translateSettings('maxGroupSize')}
                        </label>
                        <div className="flex items-center space-x-3 rtl:space-x-reverse">
                          <button
                            onClick={() => handleTripSettingChange('max_group_size', -1)}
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
                            {trip.max_group_size || 15}
                          </span>
                          <button
                            onClick={() => handleTripSettingChange('max_group_size', 1)}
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

                      {/* App-toegang voor pelgrims (card #825) */}
                      <TripAppAccessRow
                        trip={trip}
                        onSaved={async () => {
                          requestPilgrimReconcile(trip.id);
                          await refreshTrip();
                        }}
                      />

                      {/* Stuur survey aantal dagen na reis */}
                      <div
                        className="flex items-center justify-between pb-4"
                        style={{ borderBottom: '1px solid #c2c2c2' }}
                      >
                        <label className="text-lg font-medium text-gray-700">
                          {translateSettings('surveyDays')}
                        </label>
                        <div className="flex items-center space-x-3 rtl:space-x-reverse">
                          <button
                            onClick={() =>
                              handleTripSettingChange('send_survey_days_after_trip', -1)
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
                            {trip.send_survey_days_after_trip || 1}
                          </span>
                          <button
                            onClick={() =>
                              handleTripSettingChange('send_survey_days_after_trip', 1)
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

                      {/* App-toegang stopt aantal dagen na reis (card #701) */}
                      <div
                        className="flex items-center justify-between gap-4 pb-4"
                        style={{ borderBottom: '1px solid #c2c2c2' }}
                      >
                        <div>
                          <label className="text-lg font-medium text-gray-700">
                            {translateSettings('appAccessLabel')}
                          </label>
                          <p className="mt-1 text-sm text-gray-500">
                            {translateSettings('appAccessHint')}
                          </p>
                        </div>
                        <div className="flex items-center space-x-3 rtl:space-x-reverse">
                          <button
                            onClick={() =>
                              handleTripSettingChange(
                                'auto_deactivate_pilgrims_days_after_trip',
                                -1,
                              )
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
                            {trip.auto_deactivate_pilgrims_days_after_trip ?? 14}
                          </span>
                          <button
                            onClick={() =>
                              handleTripSettingChange('auto_deactivate_pilgrims_days_after_trip', 1)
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

                      {/* Card #608: Betaalherinnering (dagen voor vertrek) */}
                      {!tripIsHajj && (
                        <PaymentReminderDaysRow
                          value={trip.payment_reminder_days_before_departure}
                          saving={saving}
                          onChange={(delta) =>
                            handleTripSettingChange(PAYMENT_REMINDER_DAYS_FIELD, delta)
                          }
                        />
                      )}
                    </div>
                  </div>
                </div>
              </fieldset>

              {/* Exports (cards #624, #626): organizer only */}
              {hasRole(user?.role, 'organizer') && (
                <ExportsCard
                  rows={buildExportRows({
                    tripId,
                    flights: trip?.flights ?? [],
                    pilgrimCount: trip?.pilgrims?.length ?? 0,
                    accommodations: (trip?.accommodations ?? []).map((accommodation) => ({
                      id: accommodation.id,
                      hotel_name: accommodation.hotel_name,
                      city: accommodation.city,
                      check_in_date: accommodation.check_in_date,
                      first_night_date: accommodation.first_night_date,
                      check_out_date: accommodation.check_out_date,
                      hasRoomAssignment:
                        (accommodationData[accommodation.id]?.roomAssignments.length ?? 0) > 0,
                    })),
                  })}
                />
              )}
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
                    <div className="flex items-center space-x-3 rtl:space-x-reverse">
                      <SectionTitle title={translate('bookingSettings.sections.bookable')} />
                      {editingBookingSection !== 'bookable' && !tripIsArchived && (
                        <EditButton
                          onClick={() => {
                            setEditingBookingSection('bookable');
                            setBookingEditData(
                              buildBookableEditSeed(bookingSettings?.trip_settings, trip),
                            );
                          }}
                        />
                      )}
                    </div>
                    {editingBookingSection === 'bookable' && (
                      <div className="flex space-x-2 rtl:space-x-reverse">
                        <button
                          onClick={() => {
                            setEditingBookingSection(null);
                            setBookingEditData({});
                          }}
                          className="rounded border border-yellow-400 bg-white px-4 py-2 text-sm text-yellow-400 transition-colors hover:bg-yellow-50"
                        >
                          {translate('cancelShort')}
                        </button>
                        <button
                          onClick={saveBookingSettings}
                          disabled={
                            bookingSettingsSaving ||
                            Boolean(extrasProblem(bookingEditData.extras_config_override))
                          }
                          title={extrasProblem(bookingEditData.extras_config_override)}
                          className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:opacity-50"
                        >
                          {bookingSettingsSaving
                            ? translateCommon('status.saving')
                            : translateCommon('actions.save')}
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="space-y-3">
                    <OnlineBookableToggle
                      checked={
                        editingBookingSection === 'bookable'
                          ? Boolean(bookingEditData.trip_is_bookable)
                          : Boolean(bookingSettings?.trip_settings?.trip_is_bookable)
                      }
                      editing={editingBookingSection === 'bookable'}
                      tripHasDeparted={tripHasDeparted}
                      onChange={(checked) =>
                        setBookingEditData({
                          ...bookingEditData,
                          trip_is_bookable: checked,
                          enable_booking_url: checked,
                        })
                      }
                    />

                    {/* Reis uitverkocht */}
                    <div className="flex items-center justify-between">
                      <p className="font-bold text-gray-800">
                        {translate('bookingSettings.soldOut')}
                      </p>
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
                          <div className="peer h-6 w-11 rounded-full bg-gray-200 peer-checked:bg-yellow-400 peer-focus:ring-4 peer-focus:ring-yellow-300 peer-focus:outline-none after:absolute after:top-[2px] after:left-[2px] after:h-5 after:w-5 after:rounded-full after:border after:border-gray-300 after:bg-white after:transition-all after:content-[''] peer-checked:after:translate-x-full peer-checked:after:border-white rtl:after:right-[2px] rtl:after:left-auto rtl:peer-checked:after:-translate-x-full"></div>
                        </label>
                      ) : (
                        <div className="flex items-center">
                          <div
                            className={`h-6 w-11 rounded-full ${bookingSettings?.trip_settings?.is_sold_out ? 'bg-yellow-400' : 'bg-gray-200'}`}
                          >
                            <div
                              className={`ms-0.5 mt-0.5 h-5 w-5 rounded-full bg-white transition-transform ${bookingSettings?.trip_settings?.is_sold_out ? 'translate-x-5 rtl:-translate-x-5' : ''}`}
                            ></div>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Boekings-URL */}
                    <BookingAddressRows
                      organizationSlug={organizationSlug}
                      tripSlug={trip?.slug}
                      isEditing={editingBookingSection === 'bookable'}
                      slugValue={(bookingEditData.slug as string) ?? ''}
                      onSlugChange={(value) =>
                        setBookingEditData({ ...bookingEditData, slug: value })
                      }
                      tripHasDeparted={tripHasDeparted}
                    />
                  </div>
                </div>

                {/* Reisinformatie-modal Section */}
                <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
                  <div className="mb-4 flex items-center justify-between">
                    <div className="flex items-center space-x-3 rtl:space-x-reverse">
                      <SectionTitle title={translate('bookingSettings.sections.modal')} />
                      {editingBookingSection !== 'modal' && !tripIsArchived && (
                        <EditButton
                          onClick={() => {
                            setEditingBookingSection('modal');
                            setBookingEditData({
                              modal_config_override: modalConfigForEditing(),
                            });
                          }}
                        />
                      )}
                    </div>
                    {editingBookingSection === 'modal' && (
                      <div className="flex space-x-2 rtl:space-x-reverse">
                        <button
                          onClick={() => {
                            setEditingBookingSection(null);
                            setBookingEditData({});
                          }}
                          className="rounded border border-yellow-400 bg-white px-4 py-2 text-sm text-yellow-400 transition-colors hover:bg-yellow-50"
                        >
                          {translate('cancelShort')}
                        </button>
                        <button
                          onClick={saveBookingSettings}
                          disabled={bookingSettingsSaving}
                          className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:opacity-50"
                        >
                          {bookingSettingsSaving
                            ? translateCommon('status.saving')
                            : translateCommon('actions.save')}
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="space-y-4">
                    <TripCoverPhotosField
                      owner={photoOwner}
                      isEditing={editingBookingSection === 'modal'}
                      savedConfig={getMergedSetting('modal_config_override', 'modal_config', {})}
                      editConfig={bookingEditData.modal_config_override}
                      fallbackUrl={
                        (getMergedSetting(
                          'branding_header_image_url',
                          'branding_header_image_url',
                        ) as string | null) || null
                      }
                      onConfigChange={updateEditedModalConfig}
                      onError={setBookingSettingsError}
                      onPhotoRemoved={rememberRemovedPhoto}
                    />
                    <div>
                      <p className="mb-1 font-bold text-gray-800">
                        {translate('bookingSettings.promotionLabel')}
                      </p>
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
                          placeholder={translate('bookingSettings.promotionPlaceholder')}
                        />
                      ) : (
                        <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">
                          {((
                            getMergedSetting('modal_config_override', 'modal_config', {}) as Record<
                              string,
                              unknown
                            >
                          )?.promotion_label as string) || '-'}
                        </p>
                      )}
                    </div>
                    <TripTextsField
                      isEditing={editingBookingSection === 'modal'}
                      editConfig={bookingEditData.modal_config_override}
                      savedConfig={bookingSettings?.trip_settings?.modal_config_override}
                      organizationConfig={organizationModalConfig}
                      onItemsChange={(items) =>
                        updateEditedModalConfig((config) => ({
                          ...(config as Record<string, unknown>),
                          text_items: items,
                        }))
                      }
                    />
                  </div>
                </div>

                {/* Personen Section */}
                <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
                  <div className="mb-4 flex items-center justify-between">
                    <div className="flex items-center space-x-3 rtl:space-x-reverse">
                      <SectionTitle title={translate('bookingSettings.sections.persons')} />
                      {editingBookingSection !== 'personen' && !tripIsArchived && (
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
                            setBookingEditData({
                              persons_config_override: normalizeTripPersonsConfig(personsConfig),
                            });
                          }}
                        />
                      )}
                    </div>
                    {editingBookingSection === 'personen' && (
                      <div className="flex space-x-2 rtl:space-x-reverse">
                        <button
                          onClick={() => {
                            setEditingBookingSection(null);
                            setBookingEditData({});
                          }}
                          className="rounded border border-yellow-400 bg-white px-4 py-2 text-sm text-yellow-400 transition-colors hover:bg-yellow-50"
                        >
                          {translate('cancelShort')}
                        </button>
                        <button
                          onClick={saveBookingSettings}
                          disabled={
                            bookingSettingsSaving ||
                            !tripPersonsAreValid(bookingEditData.persons_config_override || [])
                          }
                          title={
                            !tripPersonsAreValid(bookingEditData.persons_config_override || [])
                              ? translate('bookingSettings.errors.fixInvalidRows')
                              : undefined
                          }
                          className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:opacity-50"
                        >
                          {bookingSettingsSaving
                            ? translateCommon('status.saving')
                            : translateCommon('actions.save')}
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
                              <th className="px-4 py-2 text-start font-bold text-gray-800">
                                {translate('bookingSettings.headers.order')}
                              </th>
                              <th className="px-4 py-2 text-start font-bold text-gray-800">
                                {translate('bookingSettings.headers.name')}
                              </th>
                              <th className="px-4 py-2 text-start font-bold text-gray-800">
                                {translate('bookingSettings.headers.description')}
                              </th>
                              <th className="px-4 py-2 text-start font-bold text-gray-800">
                                {translate('bookingSettings.headers.category')}
                              </th>
                              <th className="px-4 py-2 text-start font-bold text-gray-800">
                                {translate('bookingSettings.headers.minAge')}
                              </th>
                              <th className="px-4 py-2 text-start font-bold text-gray-800">
                                {translate('bookingSettings.headers.maxAge')}
                              </th>
                              <th className="px-4 py-2 text-start font-bold text-gray-800">
                                {translate('bookingSettings.headers.priceRule')}
                              </th>
                              <th className="px-4 py-2 text-start font-bold text-gray-800">
                                {translate('bookingSettings.headers.amount')}
                              </th>
                              <th className="px-4 py-2 text-start font-bold text-gray-800">
                                {translate('bookingSettings.headers.roomOccupancy')}
                              </th>
                              <th className="px-4 py-2 text-start font-bold text-gray-800">
                                {translate('bookingSettings.headers.singular')}
                              </th>
                              <th className="px-4 py-2 text-start font-bold text-gray-800">
                                {translate('bookingSettings.headers.actions')}
                              </th>
                            </tr>
                          </thead>
                          <tbody data-ph-mask>
                            {bookingEditData.persons_config_override &&
                            bookingEditData.persons_config_override.length > 0 ? (
                              bookingEditData.persons_config_override.map((person, index) => (
                                <PersonTypeEditRow
                                  key={person.id || index}
                                  person={person}
                                  index={index}
                                  onChange={(patch) => {
                                    const updated = [
                                      ...(bookingEditData.persons_config_override || []),
                                    ];
                                    updated[index] = { ...updated[index], ...patch };
                                    setBookingEditData({
                                      ...bookingEditData,
                                      persons_config_override: updated,
                                    });
                                  }}
                                  onRemove={() => {
                                    const updated = [
                                      ...(bookingEditData.persons_config_override || []),
                                    ];
                                    updated.splice(index, 1);
                                    setBookingEditData({
                                      ...bookingEditData,
                                      persons_config_override: updated,
                                    });
                                  }}
                                />
                              ))
                            ) : (
                              <tr>
                                <td colSpan={11} className="px-4 py-4 text-center text-gray-500">
                                  {translate('bookingSettings.noPersons')}
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                      <button
                        onClick={() => {
                          const currentConfig = bookingEditData.persons_config_override || [];
                          const newPerson: PersonTypeConfigInput = {
                            id: `person_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
                            name: '',
                            description: '',
                            active: true,
                            sortOrder: currentConfig.length,
                            order: currentConfig.length, // Backward compatibility
                            price_rule: { kind: 'none' },
                            room_places: 1,
                            label_singular: '',
                          };
                          setBookingEditData({
                            ...bookingEditData,
                            persons_config_override: [...currentConfig, newPerson],
                          });
                        }}
                        className="mt-4 flex items-center space-x-2 rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 rtl:space-x-reverse"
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
                        <span>{translate('bookingSettings.addType')}</span>
                      </button>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="min-w-full">
                        <thead>
                          <tr className="border-b border-gray-200">
                            <th className="px-4 py-2 text-start font-bold text-gray-800">
                              {translate('bookingSettings.headers.order')}
                            </th>
                            <th className="px-4 py-2 text-start font-bold text-gray-800">
                              {translate('bookingSettings.headers.name')}
                            </th>
                            <th className="px-4 py-2 text-start font-bold text-gray-800">
                              {translate('bookingSettings.headers.description')}
                            </th>
                            <th className="px-4 py-2 text-start font-bold text-gray-800">
                              {translate('bookingSettings.headers.category')}
                            </th>
                            <th className="px-4 py-2 text-start font-bold text-gray-800">
                              {translate('bookingSettings.headers.age')}
                            </th>
                            <th className="px-4 py-2 text-start font-bold text-gray-800">
                              {translate('bookingSettings.headers.priceRule')}
                            </th>
                            <th className="px-4 py-2 text-start font-bold text-gray-800">
                              {translate('bookingSettings.headers.occupancy')}
                            </th>
                          </tr>
                        </thead>
                        <tbody data-ph-mask>
                          {(() => {
                            const personsConfig = getMergedSetting(
                              'persons_config_override',
                              'persons_config',
                              [],
                            );
                            return Array.isArray(personsConfig) && personsConfig.length > 0 ? (
                              (personsConfig as PersonTypeConfigInput[]).map((person, index) => (
                                <PersonTypeReadRow
                                  key={person.id || index}
                                  person={person}
                                  index={index}
                                />
                              ))
                            ) : (
                              <tr>
                                <td colSpan={7} className="px-4 py-4 text-center text-gray-500">
                                  {translate('bookingSettings.noPersons')}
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
                    <div className="flex items-center space-x-3 rtl:space-x-reverse">
                      <SectionTitle title={translate('bookingSettings.sections.roomTypes')} />
                      {editingBookingSection !== 'kamertypes' && !tripIsArchived && (
                        <EditButton onClick={handleKamertypesEditClick} />
                      )}
                    </div>
                    {editingBookingSection === 'kamertypes' && (
                      <div className="flex space-x-2 rtl:space-x-reverse">
                        <button
                          onClick={() => {
                            setEditingBookingSection(null);
                            setBookingEditData({});
                          }}
                          className="rounded border border-yellow-400 bg-white px-4 py-2 text-sm text-yellow-400 transition-colors hover:bg-yellow-50"
                        >
                          {translate('cancelShort')}
                        </button>
                        <button
                          onClick={saveBookingSettings}
                          disabled={bookingSettingsSaving}
                          className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:opacity-50"
                        >
                          {bookingSettingsSaving
                            ? translateCommon('status.saving')
                            : translateCommon('actions.save')}
                        </button>
                      </div>
                    )}
                  </div>

                  {editingBookingSection === 'kamertypes' ? (
                    <div className="overflow-x-auto">
                      <table className="min-w-full">
                        <thead>
                          <tr className="border-b border-gray-200">
                            <th className="px-4 py-2 text-start font-bold text-gray-800">
                              {translate('bookingSettings.headers.name')}
                            </th>
                            <th className="px-4 py-2 text-start font-bold text-gray-800">
                              {translate('bookingSettings.headers.photo')}
                            </th>
                            <th className="px-4 py-2 text-start font-bold text-gray-800">
                              {translate('bookingSettings.textField', { number: 1 })}
                            </th>
                            <th className="px-4 py-2 text-start font-bold text-gray-800">
                              {translate('bookingSettings.textField', { number: 2 })}
                            </th>
                            <th className="px-4 py-2 text-start font-bold text-gray-800">
                              {translate('bookingSettings.textField', { number: 3 })}
                            </th>
                            <th className="px-4 py-2 text-start font-bold text-gray-800">
                              {translate('bookingSettings.headers.pricePerPerson')}
                            </th>
                            <th className="px-4 py-2 text-start font-bold text-gray-800">
                              {translate('bookingSettings.headers.visible')}
                            </th>
                          </tr>
                        </thead>
                        <tbody data-ph-mask>
                          {bookingEditData.room_types && bookingEditData.room_types.length > 0 ? (
                            bookingEditData.room_types.map(
                              (roomType: RoomConfigTemplate, index: number) =>
                                renderRoomTypeEditRow(roomType, index),
                            )
                          ) : (
                            <tr>
                              <td colSpan={7} className="px-4 py-4 text-center text-gray-500">
                                {translate('bookingSettings.noRoomTypes')}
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
                            <th className="px-4 py-2 text-start font-bold text-gray-800">
                              {translate('bookingSettings.headers.name')}
                            </th>
                            <th className="px-4 py-2 text-start font-bold text-gray-800">
                              {translate('bookingSettings.headers.photo')}
                            </th>
                            <th className="px-4 py-2 text-start font-bold text-gray-800">
                              {translate('bookingSettings.textField', { number: 1 })}
                            </th>
                            <th className="px-4 py-2 text-start font-bold text-gray-800">
                              {translate('bookingSettings.textField', { number: 2 })}
                            </th>
                            <th className="px-4 py-2 text-start font-bold text-gray-800">
                              {translate('bookingSettings.textField', { number: 3 })}
                            </th>
                            <th className="px-4 py-2 text-start font-bold text-gray-800">
                              {translate('bookingSettings.headers.pricePerPerson')}
                            </th>
                            <th className="px-4 py-2 text-start font-bold text-gray-800">
                              {translate('bookingSettings.headers.visible')}
                            </th>
                          </tr>
                        </thead>
                        <tbody data-ph-mask>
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
                                    {translate('bookingSettings.noRoomTypesAddAccommodations')}
                                  </td>
                                </tr>
                              );
                            }
                            return roomTypes.map((rt: RoomTypeEntry, index: number) =>
                              renderRoomTypeViewRow(rt, index, roomtypesConfig),
                            );
                          })()}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Extra's Section */}
                <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
                  <div className="mb-4 flex items-center justify-between">
                    <div className="flex items-center space-x-3 rtl:space-x-reverse">
                      <SectionTitle title={translate('bookingSettings.sections.extras')} />
                      {editingBookingSection !== 'extras' && !tripIsArchived && (
                        <EditButton onClick={handleExtrasEditClick} />
                      )}
                    </div>
                    {editingBookingSection === 'extras' && (
                      <div className="flex space-x-2 rtl:space-x-reverse">
                        <button
                          onClick={() => {
                            setEditingBookingSection(null);
                            setBookingEditData({});
                          }}
                          className="rounded border border-yellow-400 bg-white px-4 py-2 text-sm text-yellow-400 transition-colors hover:bg-yellow-50"
                        >
                          {translate('cancelShort')}
                        </button>
                        <button
                          onClick={saveBookingSettings}
                          disabled={bookingSettingsSaving}
                          className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:opacity-50"
                        >
                          {bookingSettingsSaving
                            ? translateCommon('status.saving')
                            : translateCommon('actions.save')}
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
                              <th className="px-4 py-2 text-start font-bold text-gray-800">
                                {translate('bookingSettings.headers.order')}
                              </th>
                              <th className="px-4 py-2 text-start font-bold text-gray-800">
                                {translate('bookingSettings.headers.name')}
                              </th>
                              <th className="px-4 py-2 text-start font-bold text-gray-800">
                                {translate('bookingSettings.headers.category')}
                              </th>
                              {showsUpgradeColumn(bookingEditData.extras_config_override) && (
                                <th className="px-4 py-2 text-start font-bold text-gray-800">
                                  {translateUpgradeHotel('column')}
                                </th>
                              )}
                              <th className="px-4 py-2 text-start font-bold text-gray-800">
                                {translateCategories('ui.maxPerPerson')}
                              </th>
                              <th className="px-4 py-2 text-start font-bold text-gray-800">
                                {translate('bookingSettings.headers.photo')}
                              </th>
                              <th className="px-4 py-2 text-start font-bold text-gray-800">
                                {translate('bookingSettings.textField', { number: 1 })}
                              </th>
                              <th className="px-4 py-2 text-start font-bold text-gray-800">
                                {translate('bookingSettings.textField', { number: 2 })}
                              </th>
                              <th className="px-4 py-2 text-start font-bold text-gray-800">
                                {translate('bookingSettings.textField', { number: 3 })}
                              </th>
                              <th className="px-4 py-2 text-start font-bold text-gray-800">
                                {translate('bookingSettings.headers.pricePerPerson')}
                              </th>
                              <th className="px-4 py-2 text-start font-bold text-gray-800">
                                {translateGuideList('label')}
                              </th>
                              <th className="px-4 py-2 text-start font-bold text-gray-800">
                                {translate('bookingSettings.headers.actions')}
                              </th>
                            </tr>
                          </thead>
                          <tbody data-ph-mask>
                            {bookingEditData.extras_config_override &&
                            Array.isArray(bookingEditData.extras_config_override) &&
                            bookingEditData.extras_config_override.length > 0 ? (
                              bookingEditData.extras_config_override.map(
                                (extra: ExtraConfigItem, index: number) =>
                                  renderExtrasEditRow(extra, index),
                              )
                            ) : (
                              <tr>
                                <td colSpan={11} className="px-4 py-4 text-center text-gray-500">
                                  {translate('bookingSettings.noExtras')}
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                      <GuideListExplanation />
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
                            show_in_guide_pilgrim_list: false,
                          };
                          setBookingEditData({
                            ...bookingEditData,
                            extras_config_override: [...currentConfig, newExtra],
                          });
                        }}
                        className="mt-4 flex items-center space-x-2 rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 rtl:space-x-reverse"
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
                        <span>{translate('bookingSettings.addExtra')}</span>
                      </button>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="min-w-full">
                        <thead>
                          <tr className="border-b border-gray-200">
                            <th className="px-4 py-2 text-start font-bold text-gray-800">
                              {translate('bookingSettings.headers.order')}
                            </th>
                            <th className="px-4 py-2 text-start font-bold text-gray-800">
                              {translate('bookingSettings.headers.name')}
                            </th>
                            <th className="px-4 py-2 text-start font-bold text-gray-800">
                              {translate('bookingSettings.headers.category')}
                            </th>
                            {showsUpgradeColumn(
                              getMergedSetting('extras_config_override', 'extras_config', []),
                            ) && (
                              <th className="px-4 py-2 text-start font-bold text-gray-800">
                                {translateUpgradeHotel('column')}
                              </th>
                            )}
                            <th className="px-4 py-2 text-start font-bold text-gray-800">
                              {translateCategories('ui.maxPerPerson')}
                            </th>
                            <th className="px-4 py-2 text-start font-bold text-gray-800">
                              {translate('bookingSettings.headers.photo')}
                            </th>
                            <th className="px-4 py-2 text-start font-bold text-gray-800">
                              {translate('bookingSettings.textField', { number: 1 })}
                            </th>
                            <th className="px-4 py-2 text-start font-bold text-gray-800">
                              {translate('bookingSettings.textField', { number: 2 })}
                            </th>
                            <th className="px-4 py-2 text-start font-bold text-gray-800">
                              {translate('bookingSettings.textField', { number: 3 })}
                            </th>
                            <th className="px-4 py-2 text-start font-bold text-gray-800">
                              {translate('bookingSettings.headers.pricePerPerson')}
                            </th>
                            <th className="px-4 py-2 text-start font-bold text-gray-800">
                              {translateGuideList('label')}
                            </th>
                          </tr>
                        </thead>
                        <tbody data-ph-mask>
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
                                  <td className="px-4 py-2 text-gray-600">
                                    {extraCategoryLabel(extra.category, translateCategories)}
                                    <UpgradeWholeBookingHint extra={extra} />
                                  </td>
                                  {showsUpgradeColumn(extrasConfig) && (
                                    <td className="px-4 py-2">
                                      <UpgradeHotelField extra={extra} hotels={upgradeHotels} />
                                    </td>
                                  )}
                                  <td className="px-4 py-2 text-gray-600">
                                    <ExtraMaxPerPersonValue extra={extra} />
                                  </td>
                                  <td className="px-4 py-2">
                                    {extra.image_url ? (
                                      <Image
                                        src={extra.image_url}
                                        alt={translate('upload.photoFor', {
                                          name: extra.name || translate('upload.extraFallbackName'),
                                        })}
                                        width={100}
                                        height={100}
                                        className="max-h-[100px] max-w-[100px] rounded border border-gray-200 bg-white object-cover p-1"
                                      />
                                    ) : (
                                      <span className="text-sm text-gray-400">
                                        {translate('upload.noPhoto')}
                                      </span>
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
                                  <td className="px-4 py-2">
                                    <GuideListReadValue value={extra.show_in_guide_pilgrim_list} />
                                  </td>
                                </tr>
                              ))
                            ) : (
                              <tr>
                                <td colSpan={9} className="px-4 py-4 text-center text-gray-500">
                                  {translate('bookingSettings.noExtras')}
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
                    <div className="flex items-center space-x-3 rtl:space-x-reverse">
                      <SectionTitle title={translate('bookingSettings.sections.deposit')} />
                      {editingBookingSection !== 'aanbetaling' && (
                        <button
                          onClick={() => {
                            setEditingBookingSection('aanbetaling');
                            setBookingEditData({
                              deposit_enabled: getMergedSetting(
                                'deposit_enabled',
                                'deposit_enabled_default',
                                false,
                              ) as boolean,
                              deposit_percentage: getMergedSetting(
                                'deposit_percentage',
                                'deposit_percentage_default',
                                null,
                              ) as number | null,
                            });
                          }}
                          className="transition-opacity hover:opacity-80"
                        >
                          <Image
                            src="/icons/Edit_icon.png"
                            alt={translateCommon('actions.edit')}
                            width={25}
                            height={30}
                            className="h-[30px] w-[25px]"
                          />
                        </button>
                      )}
                    </div>
                    {editingBookingSection === 'aanbetaling' && (
                      <div className="flex space-x-2 rtl:space-x-reverse">
                        <button
                          onClick={() => {
                            setEditingBookingSection(null);
                            setBookingEditData({});
                          }}
                          className="rounded border border-yellow-400 bg-white px-4 py-2 text-sm text-yellow-400 transition-colors hover:bg-yellow-50"
                        >
                          {translate('cancelShort')}
                        </button>
                        <button
                          onClick={saveBookingSettings}
                          disabled={bookingSettingsSaving}
                          className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:opacity-50"
                        >
                          {bookingSettingsSaving
                            ? translateCommon('status.saving')
                            : translateCommon('actions.save')}
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="space-y-4">
                    <div className="flex items-center space-x-4 rtl:space-x-reverse">
                      <p className="font-bold text-gray-800">
                        {translate('bookingSettings.deposit.active')}
                      </p>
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
                          <div className="peer h-6 w-11 rounded-full bg-gray-200 peer-checked:bg-yellow-400 peer-focus:ring-4 peer-focus:ring-yellow-300 peer-focus:outline-none after:absolute after:top-[2px] after:left-[2px] after:h-5 after:w-5 after:rounded-full after:border after:border-gray-300 after:bg-white after:transition-all after:content-[''] peer-checked:after:translate-x-full peer-checked:after:border-white rtl:after:right-[2px] rtl:after:left-auto rtl:peer-checked:after:-translate-x-full"></div>
                        </label>
                      ) : (
                        <div className="flex items-center">
                          <div
                            className={`h-6 w-11 rounded-full ${getMergedSetting('deposit_enabled', 'deposit_enabled_default', false) ? 'bg-yellow-400' : 'bg-gray-200'}`}
                          >
                            <div
                              className={`ms-0.5 mt-0.5 h-5 w-5 rounded-full bg-white transition-transform ${getMergedSetting('deposit_enabled', 'deposit_enabled_default', false) ? 'translate-x-5 rtl:-translate-x-5' : ''}`}
                            ></div>
                          </div>
                        </div>
                      )}
                    </div>
                    <div>
                      <p className="mb-1 font-bold text-gray-800">
                        {translate('bookingSettings.deposit.percentage')}
                      </p>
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
                          {(getMergedSetting(
                            'deposit_percentage',
                            'deposit_percentage_default',
                            null,
                          ) as number | null) || '-'}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                <TripSpokenLanguagesSection
                  tripSettings={bookingSettings?.trip_settings}
                  orgSettings={bookingSettings?.org_settings}
                  editData={bookingEditData}
                  setEditData={setBookingEditData}
                  editingSection={editingBookingSection}
                  setEditingSection={setEditingBookingSection}
                  saving={bookingSettingsSaving}
                  archived={tripIsArchived}
                  onSave={saveBookingSettings}
                />

                {/* Betaalmethoden Section */}
                <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
                  <div className="mb-4 flex items-center justify-between">
                    <div className="flex items-center space-x-3 rtl:space-x-reverse">
                      <SectionTitle title={translate('bookingSettings.sections.paymentMethods')} />
                      {editingBookingSection !== 'betaalmethoden' && !tripIsArchived && (
                        <EditButton
                          onClick={() => {
                            setEditingBookingSection('betaalmethoden');
                            const paymentProviders = getMergedSetting(
                              'payment_providers',
                              'payment_providers_default',
                              {},
                            );
                            setBookingEditData({
                              payment_providers:
                                paymentProviders as BookingEditRecord['payment_providers'],
                            });
                          }}
                        />
                      )}
                    </div>
                    {editingBookingSection === 'betaalmethoden' && (
                      <div className="flex space-x-2 rtl:space-x-reverse">
                        <button
                          onClick={() => {
                            setEditingBookingSection(null);
                            setBookingEditData({});
                          }}
                          className="rounded border border-yellow-400 bg-white px-4 py-2 text-sm text-yellow-400 transition-colors hover:bg-yellow-50"
                        >
                          {translate('cancelShort')}
                        </button>
                        <button
                          onClick={saveBookingSettings}
                          disabled={bookingSettingsSaving}
                          className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:opacity-50"
                        >
                          {bookingSettingsSaving
                            ? translateCommon('status.saving')
                            : translateCommon('actions.save')}
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="space-y-3">
                    {Object.keys(PAYMENT_METHOD_LABEL_KEYS).map((method) => {
                      const methodKey = method.toLowerCase().replace(/[^a-z0-9]/g, '_');
                      return (
                        <div key={method} className="flex items-center justify-between">
                          <p className="font-bold text-gray-800">
                            {translate(
                              `bookingSettings.paymentMethods.${PAYMENT_METHOD_LABEL_KEYS[method]}`,
                            )}
                          </p>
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
                              <div className="peer h-6 w-11 rounded-full bg-gray-200 peer-checked:bg-yellow-400 peer-focus:ring-4 peer-focus:ring-yellow-300 peer-focus:outline-none after:absolute after:top-[2px] after:left-[2px] after:h-5 after:w-5 after:rounded-full after:border after:border-gray-300 after:bg-white after:transition-all after:content-[''] peer-checked:after:translate-x-full peer-checked:after:border-white rtl:after:right-[2px] rtl:after:left-auto rtl:peer-checked:after:-translate-x-full"></div>
                            </label>
                          ) : (
                            <div className="flex items-center">
                              <div
                                className={`h-6 w-11 rounded-full ${(getMergedSetting('payment_providers', 'payment_providers_default', {}) as Record<string, unknown>)?.[methodKey] ? 'bg-yellow-400' : 'bg-gray-200'}`}
                              >
                                <div
                                  className={`ms-0.5 mt-0.5 h-5 w-5 rounded-full bg-white transition-transform ${(getMergedSetting('payment_providers', 'payment_providers_default', {}) as Record<string, unknown>)?.[methodKey] ? 'translate-x-5 rtl:-translate-x-5' : ''}`}
                                ></div>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Reisinformatie Section */}
                <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
                  <div className="mb-4 flex items-center justify-between">
                    <div className="flex items-center space-x-3 rtl:space-x-reverse">
                      <SectionTitle title={translate('bookingSettings.sections.tripInfo')} />
                      {editingBookingSection !== 'reisinformatie' && !tripIsArchived && (
                        <EditButton onClick={initializeReisinformatieEditData} />
                      )}
                    </div>
                    {editingBookingSection === 'reisinformatie' && (
                      <div className="flex space-x-2 rtl:space-x-reverse">
                        <button
                          onClick={() => {
                            setEditingBookingSection(null);
                            setBookingEditData({});
                          }}
                          className="rounded border border-yellow-400 bg-white px-4 py-2 text-sm text-yellow-400 transition-colors hover:bg-yellow-50"
                        >
                          {translate('cancelShort')}
                        </button>
                        <button
                          onClick={saveBookingSettings}
                          disabled={bookingSettingsSaving}
                          className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:opacity-50"
                        >
                          {bookingSettingsSaving
                            ? translateCommon('status.saving')
                            : translateCommon('actions.save')}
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
                            {translate('bookingSettings.insertVariables')}
                          </label>
                          <button
                            type="button"
                            onClick={handleResetToTemplate}
                            className="flex items-center space-x-1 text-xs text-gray-600 transition-colors hover:text-gray-800 rtl:space-x-reverse"
                            title={translate('bookingSettings.resetToTemplate')}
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
                            <span>{translate('bookingSettings.resetToTemplate')}</span>
                          </button>
                        </div>
                        <TemplateVariableToolbar onInsert={handleInsertTemplateVariable} />
                        <p className="mt-2 text-xs text-gray-500">
                          {translate('bookingSettings.insertVariableHint')}
                        </p>
                      </div>
                    </RichTextEditor>
                  ) : (
                    <div
                      className="border-b border-dashed border-yellow-400 pb-1 text-gray-600"
                      dangerouslySetInnerHTML={{ __html: resolveDisplayLonginfo() }}
                    />
                  )}
                </div>

                {/* Veelgestelde vragen Section */}
                <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
                  <div className="mb-4 flex items-center justify-between">
                    <div className="flex items-center space-x-3 rtl:space-x-reverse">
                      <SectionTitle title={translate('bookingSettings.sections.faq')} />
                      {editingBookingSection !== 'faq' && !tripIsArchived && (
                        <EditButton
                          onClick={() => {
                            setEditingBookingSection('faq');
                            const normalizedFaq = toEditableFaqItems(
                              getMergedSetting('faq', 'faq_default', []),
                              newFaqRowId,
                            );
                            setBookingEditData({
                              faq: normalizedFaq,
                            });
                          }}
                        />
                      )}
                    </div>
                    {editingBookingSection === 'faq' && (
                      <div className="flex space-x-2 rtl:space-x-reverse">
                        <button
                          onClick={() => {
                            setEditingBookingSection(null);
                            setBookingEditData({});
                          }}
                          className="rounded border border-yellow-400 bg-white px-4 py-2 text-sm text-yellow-400 transition-colors hover:bg-yellow-50"
                        >
                          {translate('cancelShort')}
                        </button>
                        <button
                          onClick={saveBookingSettings}
                          disabled={bookingSettingsSaving}
                          className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:opacity-50"
                        >
                          {bookingSettingsSaving
                            ? translateCommon('status.saving')
                            : translateCommon('actions.save')}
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
                          className="flex items-center space-x-1 text-xs text-gray-600 transition-colors hover:text-gray-800 rtl:space-x-reverse"
                          title={translate('bookingSettings.resetToTemplate')}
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
                          <span>{translate('bookingSettings.resetToTemplate')}</span>
                        </button>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="min-w-full">
                          <thead>
                            <tr className="border-b border-gray-200">
                              <th className="px-4 py-2 text-start font-bold text-gray-800">
                                {translate('bookingSettings.headers.order')}
                              </th>
                              <th className="px-4 py-2 text-start font-bold text-gray-800">
                                {translate('bookingSettings.headers.question')}
                              </th>
                              <th className="px-4 py-2 text-start font-bold text-gray-800">
                                {translate('bookingSettings.headers.answer')}
                              </th>
                              <th className="px-4 py-2 text-start font-bold text-gray-800">
                                {translate('bookingSettings.headers.group')}
                              </th>
                              <th className="px-4 py-2 text-start font-bold text-gray-800">
                                {translate('bookingSettings.headers.actions')}
                              </th>
                            </tr>
                          </thead>
                          <tbody data-ph-mask>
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
                                    <FaqGroupInput
                                      value={faq.category || ''}
                                      onChange={(value) => {
                                        const updated = [...(bookingEditData.faq || [])];
                                        updated[index] = { ...updated[index], category: value };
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
                                      title={translateCommon('actions.delete')}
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
                                <td colSpan={5} className="px-4 py-4 text-center text-gray-500">
                                  {translate('bookingSettings.noFaq')}
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                        <FaqGroupOptions groups={faqGroupsIn(bookingEditData.faq || [])} />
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
                            category: '',
                          };
                          setBookingEditData({
                            ...bookingEditData,
                            faq: [...currentConfig, newFaq],
                          });
                        }}
                        className="mt-4 flex items-center space-x-2 rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 rtl:space-x-reverse"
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
                        <span>{translate('bookingSettings.addQuestion')}</span>
                      </button>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="min-w-full">
                        <thead>
                          <tr className="border-b border-gray-200">
                            <th className="px-4 py-2 text-start font-bold text-gray-800">
                              {translate('bookingSettings.headers.order')}
                            </th>
                            <th className="px-4 py-2 text-start font-bold text-gray-800">
                              {translate('bookingSettings.headers.question')}
                            </th>
                            <th className="px-4 py-2 text-start font-bold text-gray-800">
                              {translate('bookingSettings.headers.answer')}
                            </th>
                            <th className="px-4 py-2 text-start font-bold text-gray-800">
                              {translate('bookingSettings.headers.group')}
                            </th>
                          </tr>
                        </thead>
                        <tbody data-ph-mask>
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
                                  <td className="px-4 py-2 text-gray-600">
                                    {faqItem.category || '-'}
                                  </td>
                                </tr>
                              ))
                            ) : (
                              <tr>
                                <td colSpan={4} className="px-4 py-4 text-center text-gray-500">
                                  {translate('bookingSettings.noFaq')}
                                </td>
                              </tr>
                            );
                          })()}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Galerijfoto's Section */}
                <TripGalleryPhotosCard
                  owner={photoOwner}
                  isEditing={editingBookingSection === 'gallery'}
                  canEdit={!tripIsArchived}
                  isSaving={bookingSettingsSaving}
                  savedConfig={getMergedSetting('modal_config_override', 'modal_config', {})}
                  editConfig={bookingEditData.modal_config_override}
                  onStartEdit={() => {
                    setEditingBookingSection('gallery');
                    setBookingEditData({ modal_config_override: modalConfigForEditing() });
                  }}
                  onCancel={() => {
                    setEditingBookingSection(null);
                    setBookingEditData({});
                  }}
                  onSave={saveBookingSettings}
                  onConfigChange={updateEditedModalConfig}
                  onError={setBookingSettingsError}
                  onPhotoRemoved={rememberRemovedPhoto}
                />
              </>
            )}
          </div>
        )}
      </PageContainer>

      {/* Delete Confirmation Modal */}
      <ConfirmationModal
        isOpen={showDeleteModal}
        title={translate('modals.deleteTrip.title')}
        message={deleteTripMessage}
        confirmationText={translate('modals.deleteTrip.confirmWord')}
        requireTextInput={true}
        onConfirm={handleConfirmDelete}
        onCancel={handleCancelDelete}
        errorMessage={deleteTripError}
        confirmButtonText={translateCommon('actions.delete')}
        cancelButtonText={translateCommon('actions.cancel')}
      />

      {/* Schedule Overwrite Confirmation Modal */}
      <ConfirmationModal
        isOpen={showScheduleOverwriteModal}
        title={translate('modals.overwriteSchedule.title')}
        message={translate('modals.overwriteSchedule.message')}
        confirmationText=""
        onConfirm={handleOverwriteSchedule}
        onCancel={() => setShowScheduleOverwriteModal(false)}
        confirmButtonText={translate('modals.overwriteSchedule.confirm')}
        cancelButtonText={translateCommon('actions.cancel')}
        requireTextInput={false}
      />

      {/* Zero Price Confirmation Modal */}
      <ConfirmationModal
        isOpen={showZeroPriceModal}
        title={translate('modals.zeroPrice.title')}
        message={translate('modals.zeroPrice.message')}
        onConfirm={confirmZeroPriceUpdate}
        onCancel={cancelZeroPriceUpdate}
        confirmButtonText={translate('modals.zeroPrice.confirm')}
        cancelButtonText={translate('cancelShort')}
        isLoading={bookingSettingsSaving}
      />

      {/* Manual Add Pilgrim Modal */}
      <StandardModal
        isOpen={showManualAddModal}
        title={translate('modals.addPilgrim.title')}
        onClose={handleCloseManualAddModal}
        showCloseButton={false}
      >
        {noAccountPages && <NoAccountPagesNotice />}
        {addPilgrimRefusal && (
          <p role="alert" className="mb-4 rounded-md border border-red-200 bg-red-50 p-4">
            {addPilgrimRefusal}
          </p>
        )}
        {selectedPilgrimForAdd && (
          <div className="space-y-4">
            <div data-ph-mask>
              <p className="font-medium text-gray-800">
                {selectedPilgrimForAdd.first_name} {selectedPilgrimForAdd.last_name}
              </p>
              <p className="text-lg text-gray-500">{selectedPilgrimForAdd.email}</p>
            </div>
            <div>
              <label className="mb-1 block text-base font-medium text-gray-700">
                {translate('modals.addPilgrim.roomType')}
              </label>
              <SelectField
                value={roomTypeBookedForAdd}
                onChange={(value) => {
                  setRoomTypeBookedForAdd(value);
                  setAddPilgrimRoomTypeError(null);
                }}
                options={bookableRoomTypeOptions.map((roomType) => ({
                  value: roomType,
                  label: roomType,
                }))}
                placeholder={translate('modals.addPilgrim.selectRoomType')}
                className="w-full"
              />
              {addPilgrimRoomTypeError && (
                <p className="mt-1 text-lg text-red-600">{addPilgrimRoomTypeError}</p>
              )}
            </div>
            <div className="flex justify-center gap-4">
              <button
                type="button"
                onClick={handleBackToPilgrimList}
                className="min-w-[140px] rounded-lg border-2 border-yellow-500 bg-white px-8 py-3 font-medium text-yellow-500 transition-colors hover:bg-yellow-50"
              >
                {translate('modals.addPilgrim.back')}
              </button>
              <button
                type="button"
                onClick={handleAddPilgrimToTrip}
                disabled={addingPilgrim === selectedPilgrimForAdd.id}
                className="rounded-lg bg-yellow-500 px-4 py-2 text-white transition-colors hover:bg-yellow-600 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {addingPilgrim === selectedPilgrimForAdd.id
                  ? translate('modals.addPilgrim.adding')
                  : translateCommon('actions.add')}
              </button>
            </div>
          </div>
        )}
        {!selectedPilgrimForAdd && availablePilgrims.length === 0 && (
          <p className="text-center text-lg text-gray-800">
            {translate('modals.addPilgrim.allLinked')}
          </p>
        )}
        {!selectedPilgrimForAdd && availablePilgrims.length > 0 && (
          <>
            <div className="mb-4">
              <input
                type="text"
                placeholder={translate('modals.addPilgrim.searchByName')}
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
                    `${pilgrim.first_name} ${pilgrim.last_name}`
                      .toLowerCase()
                      .includes(searchQuery.toLowerCase()),
                )
                .sort((pilgrimA, pilgrimB) => {
                  // Sort by first_name (first name) A-Z
                  const nameA = (pilgrimA.first_name || '').toLowerCase();
                  const nameB = (pilgrimB.first_name || '').toLowerCase();
                  return nameA.localeCompare(nameB);
                })
                .map((pilgrim) => (
                  <div
                    key={pilgrim.id}
                    className="flex items-center justify-between rounded-lg border border-gray-200 p-4"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-yellow-400">
                        <span className="text-lg font-semibold text-gray-800" data-ph-mask>
                          {pilgrim.first_name.charAt(0).toUpperCase()}
                        </span>
                      </div>
                      <div data-ph-mask>
                        <p className="font-medium text-gray-800">
                          {pilgrim.first_name} {pilgrim.last_name}
                          {pilgrim.is_staff && (
                            <span className="ms-2 rounded-full bg-yellow-100 px-2 py-0.5 text-sm font-medium text-gray-800">
                              {translate('modals.addPilgrim.staff')}
                            </span>
                          )}
                        </p>
                        <p className="text-lg text-gray-500">{pilgrim.email}</p>
                      </div>
                    </div>
                    <button
                      onClick={() => handleSelectPilgrimForAdd(pilgrim)}
                      className="rounded-lg bg-yellow-500 px-4 py-2 text-white transition-colors hover:bg-yellow-600"
                    >
                      {translateCommon('actions.add')}
                    </button>
                  </div>
                ))}
            </div>
          </>
        )}
      </StandardModal>

      <CreateGroupModal
        isOpen={showCreateGroupModal}
        groupName={`Groep ${(trip?.groups ?? []).length + 1}`}
        guides={guidesQuery.data ?? []}
        creating={creatingGroup}
        onClose={() => setShowCreateGroupModal(false)}
        onCreate={handleCreateGroup}
      />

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
              {translate('groups.rearrange')}
            </h3>
            <p className="mb-12 text-center text-lg text-gray-800">
              {translate('modals.refreshGroups.message')}
            </p>
            <div className="flex justify-center space-x-4 rtl:space-x-reverse">
              <button
                onClick={handleCancelRefreshGroups}
                disabled={refreshingGroups}
                className="min-w-[140px] rounded-lg border-2 border-yellow-500 bg-white px-8 py-3 font-medium text-yellow-500 transition-colors hover:bg-yellow-50 disabled:opacity-50"
              >
                {translateCommon('actions.cancel')}
              </button>
              <button
                onClick={handleConfirmRefreshGroups}
                disabled={refreshingGroups}
                className="min-w-[140px] rounded-lg bg-yellow-500 px-8 py-3 font-medium text-white transition-colors hover:bg-yellow-600 disabled:opacity-50"
              >
                {refreshingGroups
                  ? translateCommon('status.busy')
                  : translate('modals.refreshGroups.confirm')}
              </button>
            </div>
          </div>
        </div>
      )}

      <HajjRemovePilgrimDialog
        tripId={trip.id}
        pilgrim={pilgrimToRemove}
        traveller={hajjTraveller}
        onClose={handleCancelRemovePilgrim}
        onRemoved={refreshTrip}
      />

      {/* Remove Pilgrim Confirmation Modal */}
      {pilgrimToRemove && hajjTraveller.kind === 'normal' && (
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
              {translate('modals.removePilgrim.title')}
            </h3>

            {/* Message */}
            <p className="mb-12 text-center text-lg text-gray-800">
              {translate('modals.removePilgrim.message')}
            </p>

            {/* Buttons */}
            <div className="flex justify-center space-x-4 rtl:space-x-reverse">
              <button
                onClick={handleCancelRemovePilgrim}
                disabled={removingPilgrim !== null}
                className="min-w-[140px] rounded-lg border-2 border-yellow-500 bg-white px-8 py-3 font-medium text-yellow-500 transition-colors hover:bg-yellow-50 disabled:opacity-50"
              >
                {translateCommon('actions.cancel')}
              </button>
              <button
                onClick={handleConfirmRemovePilgrim}
                disabled={removingPilgrim !== null}
                className="min-w-[140px] rounded-lg bg-yellow-500 px-8 py-3 font-medium text-white transition-colors hover:bg-yellow-600 disabled:opacity-50"
              >
                {removingPilgrim ? translate('pilgrims.removing') : translate('pilgrims.remove')}
              </button>
            </div>
          </div>
        </div>
      )}

      <HotelInUseDialog references={hotelInUse} onClose={() => setHotelInUse(null)} />

      {/* Delete Accommodation Modal */}
      <StandardModal
        isOpen={showDeleteAccommodationModal}
        title={translate('modals.deleteAccommodation.title')}
        onClose={() => {
          setShowDeleteAccommodationModal(false);
          setAccommodationsToDelete([]);
          // Revert city_count if user cancels
          if (editData._pendingAantalSteden) {
            setEditData({
              ...editData,
              city_count: trip?.city_count || 2,
              _pendingAantalSteden: undefined,
              _excessAccommodations: undefined,
            });
          }
        }}
      >
        <div className="space-y-4">
          <p className="mb-4 text-gray-700">
            {translate('modals.deleteAccommodation.instruction', {
              count: editData._excessAccommodations || 1,
            })}
          </p>
          <div className="max-h-[400px] space-y-3 overflow-y-auto">
            {(() => {
              const currentAccommodations = editData.accommodations || trip?.accommodations || [];
              return standardHotels<AccommodationDisplay>(currentAccommodations).map(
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
                          {translate('modals.deleteAccommodation.cityLine', {
                            number: index + 1,
                            city: isolate(
                              accommodation.city ||
                                translate('modals.deleteAccommodation.notFilled'),
                            ),
                          })}
                        </p>
                        <p className="text-sm text-gray-600">
                          {translate('modals.deleteAccommodation.hotelLine', {
                            hotel: isolate(
                              accommodation.hotel_name ||
                                translate('modals.deleteAccommodation.notFilled'),
                            ),
                          })}
                        </p>
                      </div>
                      <div className="ms-4 flex-shrink-0">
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
          <div className="mt-6 flex justify-end space-x-3 border-t border-gray-200 pt-4 rtl:space-x-reverse">
            <button
              onClick={() => {
                setShowDeleteAccommodationModal(false);
                setAccommodationsToDelete([]);
                // Revert city_count if user cancels
                if (editData._pendingAantalSteden) {
                  setEditData({
                    ...editData,
                    city_count: trip?.city_count || 2,
                    _pendingAantalSteden: undefined,
                    _excessAccommodations: undefined,
                  });
                }
              }}
              className="rounded-lg border border-gray-300 px-4 py-2 text-gray-700 transition-colors hover:bg-gray-50"
            >
              {translateCommon('actions.cancel')}
            </button>
            <button
              onClick={() => {
                const excessCount = editData._excessAccommodations || 1;
                if (accommodationsToDelete.length !== excessCount) {
                  setError(
                    translate('modals.deleteAccommodation.mustSelect', { count: excessCount }),
                  );
                  return;
                }

                // Remove selected accommodations from editData
                const remainingAccommodations = (
                  editData.accommodations ||
                  trip?.accommodations ||
                  []
                ).filter(
                  (acc: AccommodationDisplay) =>
                    !accommodationsToDelete.includes(acc.id) &&
                    // An unsaved upgrade hotel leaves with its city.
                    !(
                      acc.id.startsWith('new-') &&
                      accommodationsToDelete.includes(acc.upgrade_of_id ?? '')
                    ),
                );

                // Mark accommodations for deletion (only if they have real IDs, not temporary ones)
                const realIdsToDelete = accommodationsToDelete.filter(
                  (id) => !id.startsWith('new-'),
                );
                setDeletedAccommodationIds([...deletedAccommodationIds, ...realIdsToDelete]);

                // Update editData with remaining accommodations and final city_count
                setEditData({
                  ...editData,
                  accommodations: remainingAccommodations,
                  city_count: editData._pendingAantalSteden || editData.city_count,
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
              {translate('modals.deleteAccommodation.confirm', {
                selected: accommodationsToDelete.length,
                required: editData._excessAccommodations || 1,
              })}
            </button>
          </div>
        </div>
      </StandardModal>

      {/* --- EDIT FLIGHT MODAL --- */}
      {editingFlight && (
        <StandardModal
          title={translate('flight.edit')}
          isOpen={!!editingFlight}
          onClose={() => setEditingFlight(null)}
          maxWidth="2xl"
          showCloseX={false}
          showCloseButton={false}
        >
          <form onSubmit={handleSaveFlight} className="space-y-4">
            {flightConflictMessage && (
              <p
                role="alert"
                className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-red-700"
              >
                {flightConflictMessage}
              </p>
            )}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="mb-1 block text-base font-medium text-gray-700">
                  {translate('modals.editFlight.airline')}
                </label>
                <select
                  className="w-full rounded-lg border-2 border-yellow-500 px-3 py-2 focus:border-yellow-500 focus:ring-2 focus:ring-yellow-400"
                  value={editingFlight.airline_id ?? ''}
                  disabled={isLoadingAirlines}
                  onChange={(e) => selectFlightAirline(e.target.value)}
                >
                  {editingFlightAirlineChoices.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-base font-medium text-gray-700">
                  {translate('modals.editFlight.flightNumber')}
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

            <div className="grid grid-cols-3 gap-4">
              <div>
                <label className="mb-1 block text-base font-medium text-gray-700">
                  {translate('modals.editFlight.date')}
                </label>
                <input
                  type="date"
                  className="w-full rounded-lg border-2 border-yellow-500 px-3 py-2 focus:border-yellow-500 focus:ring-2 focus:ring-yellow-400"
                  value={editingFlight.departure_date ?? ''}
                  onChange={(e) =>
                    setEditingFlight({ ...editingFlight, departure_date: e.target.value })
                  }
                />
              </div>
              <div>
                <label className="mb-1 block text-base font-medium text-gray-700">
                  {translate('modals.editFlight.departureTime')}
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
                  {translate('modals.editFlight.arrivalTime')}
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
                {translate('modals.editFlight.departureAirport')}
              </label>
              <select
                className="w-full rounded-lg border-2 border-yellow-500 px-3 py-2 focus:border-yellow-500 focus:ring-2 focus:ring-yellow-400"
                value={editingFlight.departure_airport_id ?? ''}
                disabled={isLoadingAirports}
                onChange={(e) => selectFlightAirport('departure_airport', e.target.value)}
              >
                {editingFlightDepartureChoices.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-base font-medium text-gray-700">
                {translate('modals.editFlight.arrivalAirport')}
              </label>
              <select
                className="w-full rounded-lg border-2 border-yellow-500 px-3 py-2 focus:border-yellow-500 focus:ring-2 focus:ring-yellow-400"
                value={editingFlight.arrival_airport_id ?? ''}
                disabled={isLoadingAirports}
                onChange={(e) => selectFlightAirport('arrival_airport', e.target.value)}
              >
                {editingFlightArrivalChoices.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              {editingFlightZoneField('departure')}
              {editingFlightZoneField('arrival')}
            </div>

            <div className="mt-6 flex justify-end gap-3 pt-4">
              <button
                type="button"
                onClick={() => setEditingFlight(null)}
                className="rounded-lg border-2 border-yellow-500 bg-white px-4 py-2 font-medium text-yellow-500 transition-colors hover:bg-yellow-50"
              >
                {translateCommon('actions.cancel')}
              </button>
              <button
                type="submit"
                disabled={isSavingFlight}
                className="rounded-lg bg-yellow-400 px-4 py-2 font-medium text-gray-900 transition-colors hover:bg-yellow-500 disabled:opacity-50"
              >
                {isSavingFlight
                  ? translateCommon('status.saving')
                  : translateCommon('actions.save')}
              </button>
            </div>
          </form>
        </StandardModal>
      )}
    </div>
  );
}

function hasRoomWithoutPrice(roomTypes: RoomConfigTemplate[] | undefined): boolean {
  return (roomTypes ?? []).some(
    (room) => !room.price_per_person && room.price_per_person !== undefined,
  );
}

/** The "Upgradehotel" column is shown only when an extra books one (card #801). */
function showsUpgradeColumn(extras: unknown): boolean {
  return Array.isArray(extras) && (extras as ExtraConfigItem[]).some(isUpgradeExtra);
}

export default function TripDetailPage() {
  const params = useParams();
  const translate = useTranslations('trips.detail.notFound');
  if (!isUuid(params.id as string)) {
    return (
      <RecordNotFound
        currentPage="reizen"
        title={translate('title')}
        message={translate('message')}
        backLabel={translate('back')}
        backHref="/dashboard/organisator/reizen"
      />
    );
  }
  return <TripDetailContent />;
}
