'use client';

import { useParams, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import DOMPurify from 'dompurify';

import { buildTripEventValues } from '@/lib/analytics/booking-event-values';
import { countExtraPersons } from '@/lib/booking-extras/extra-limits';
import { DEFAULT_PERSON_TYPES, type PersonTypeConfig } from '@/lib/types/person-type';
import { hotelNightStart } from '@/lib/utils/hotel-night';
import { type EventType, useBookingAnalytics } from '@/hooks/useBookingAnalytics';

import BookingFormSection from './BookingFormSection';
import { calculateBookingPrices, type ExtraItem, type RoomTypeItem } from './bookingPriceUtils';
import BookingSummary from './BookingSummary';
import ExtrasSection from './ExtrasSection';
import PaymentSection, { type PaymentProviders } from './PaymentSection';
import PersonsSection from './PersonsSection';
import RoomSelectionSection from './RoomSelectionSection';
import TimelineGrid from './TimelineGrid';
import { type Tab, useBookingFormState, useBookingHandlers } from './useBookingFlow';

import type { TripTextItem } from '@/lib/booking-settings/trip-text-items';

interface FaqItem {
  question?: string;
  answer?: string;
}

interface FlightItem {
  flight_type?: string;
  departure_date?: string | null;
  flight_date?: string;
}

interface AccommodationItem {
  check_in_date?: string;
  first_night_date?: string | null;
  check_out_date?: string;
  hotel_name?: string;
  city?: string;
}

interface TransportItem {
  transport_date?: string;
  transport_type?: string;
  route_name?: string;
}

interface ActivityItem {
  name?: string;
  date?: string;
}

interface TabNavigationProps {
  buttonColor?: string | null;
  longInfo?: string | null;
  faq?: FaqItem[];
  textColor?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  headerBackgroundColor?: string | null;
  backgroundColor?: string | null;
  flights?: FlightItem[];
  accommodations?: AccommodationItem[];
  transport?: TransportItem[];
  activities?: ActivityItem[];
  personTypes?: PersonTypeConfig[];
  secondaryColor?: string | null;
  tripName?: string;
  durationDays?: number;
  depositEnabled?: boolean;
  depositPercentage?: number | null;
  roomtypes?: RoomTypeItem[];
  extras?: ExtraItem[];
  paymentProviders?: PaymentProviders;
  tripId?: string;
  tripSlug?: string;
  texts?: TripTextItem[];
  organizationId?: string;
  isVolgeboekt?: boolean;
}

// Helper function to get array of days between start and end date
// Uses "Noon Strategy" to avoid timezone issues
function getDaysArray(startStr: string, endStr: string): Date[] {
  const arr: Date[] = [];
  const [sY, sM, sD] = startStr.split('-').map(Number);
  const [eY, eM, eD] = endStr.split('-').map(Number);

  const dt = new Date(sY, sM - 1, sD, 12, 0, 0);
  const endDt = new Date(eY, eM - 1, eD, 12, 0, 0);

  while (dt <= endDt) {
    arr.push(new Date(dt));
    dt.setDate(dt.getDate() + 1);
  }
  return arr;
}

// Helper function to calculate grid position for timeline items
// Uses "Noon Strategy" to avoid timezone issues
function getGridPosition(
  tripStartStr: string,
  itemDateStr: string,
  itemEndDateStr?: string | null,
) {
  if (!itemDateStr) {
    return { colStart: 1, colSpan: 1 };
  }

  const [tsY, tsM, tsD] = tripStartStr.split('-').map(Number);
  const startBase = new Date(tsY, tsM - 1, tsD, 12, 0, 0);

  const iStartStr = itemDateStr.split('T')[0];
  const [isY, isM, isD] = iStartStr.split('-').map(Number);
  const itemStart = new Date(isY, isM - 1, isD, 12, 0, 0);

  const diffTime = itemStart.getTime() - startBase.getTime();
  const startDay = Math.round(diffTime / (1000 * 60 * 60 * 24)) + 1;

  let span = 1;
  if (itemEndDateStr) {
    const iEndStr = itemEndDateStr.split('T')[0];
    const [ieY, ieM, ieD] = iEndStr.split('-').map(Number);
    const itemEnd = new Date(ieY, ieM - 1, ieD, 12, 0, 0);
    const diffDuration = itemEnd.getTime() - itemStart.getTime();
    span = Math.round(diffDuration / (1000 * 60 * 60 * 24));
    if (span < 1) {
      span = 1;
    }
  }

  return { colStart: Math.max(1, startDay), colSpan: span };
}

function resolveAccCity(
  acc: { city?: string; hotel_name?: string } | undefined,
  unknownCityLabel: string,
): string | null {
  if (acc?.city && acc.city.trim() !== '') {
    return acc.city;
  }
  if (acc?.hotel_name) {
    return unknownCityLabel;
  }
  return null;
}

function isIntercityTransport(transportItem: TransportItem): boolean {
  if (!transportItem.route_name) {
    return false;
  }
  const lowerName = transportItem.route_name.toLowerCase();
  const type = (transportItem.transport_type || '').toLowerCase();

  if (lowerName.includes('airport') || lowerName.includes('luchthaven')) {
    return false;
  }
  if (type === 'trein') {
    return true;
  }
  if (lowerName.includes('station')) {
    return false;
  }
  return true;
}

function toYMD(dateInput: string | Date): string {
  let date: Date;
  if (typeof dateInput === 'string') {
    const [parsedYear, parsedMonth, parsedDay] = dateInput.split('T')[0].split('-').map(Number);
    date = new Date(parsedYear, parsedMonth - 1, parsedDay, 12, 0, 0);
  } else {
    date = dateInput;
  }
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function buildImportantDates(params: {
  startDate: string | null | undefined;
  endDate: string | null | undefined;
  accommodations: AccommodationItem[];
  activities: ActivityItem[];
  transport: TransportItem[];
}): Set<string> {
  const { startDate, endDate, accommodations, activities, transport } = params;
  const importantDates = new Set<string>();

  if (startDate) {
    importantDates.add(toYMD(startDate));
  }
  if (endDate) {
    importantDates.add(toYMD(endDate));
  }

  accommodations.forEach((acc) => {
    // The block starts on the first hotel night; the guests arrive on the check-in date.
    [hotelNightStart(acc), acc.check_in_date].forEach((date) => {
      if (date) {
        importantDates.add(toYMD(date));
      }
    });
  });

  activities.forEach((act) => {
    if (act.date) {
      importantDates.add(toYMD(act.date));
    }
  });

  transport
    .filter((item) => isIntercityTransport(item))
    .forEach((item) => {
      if (item.transport_date) {
        importantDates.add(toYMD(item.transport_date));
      }
    });

  return importantDates;
}

interface TabButtonProps {
  label: string;
  tabKey: Tab;
  activeTab: Tab;
  onSelect: (tab: Tab) => void;
  buttonColor?: string | null;
}

function TabButton({ label, tabKey, activeTab, onSelect, buttonColor }: TabButtonProps) {
  const isActive = activeTab === tabKey;
  return (
    <button
      onClick={() => onSelect(tabKey)}
      className={`border-b-4 px-1 py-4 font-medium whitespace-nowrap transition-colors ${
        isActive
          ? 'font-bold text-gray-900'
          : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700'
      }`}
      style={{
        fontSize: '20px',
        ...(isActive ? { borderColor: buttonColor || '#000' } : { borderColor: 'transparent' }),
      }}
    >
      {label}
    </button>
  );
}

function BackToOverviewButton({ onBack }: { onBack: () => void }) {
  const translate = useTranslations('public.booking');
  return (
    <div className="mb-6">
      <button
        onClick={onBack}
        className="flex items-center gap-2 px-1 text-lg font-bold text-gray-500 transition-colors hover:text-gray-900"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="rtl:-scale-x-100"
        >
          <path d="m15 18-6-6 6-6" />
        </svg>
        {translate('backToOverview')}
      </button>
    </div>
  );
}

function FaqContent({ faq }: { faq?: FaqItem[] }) {
  const translate = useTranslations('public.booking.faq');
  return (
    <div>
      <h2 className="mb-4 text-2xl font-bold">{translate('title')}</h2>
      {faq && Array.isArray(faq) && faq.length > 0 ? (
        <div className="space-y-6" style={{ fontSize: '20px' }}>
          {faq.map((item, index) => (
            <div key={index} className="border-b border-gray-200 pb-4">
              <h3 className="mb-2 font-semibold" dir="auto" style={{ fontSize: '20px' }}>
                {item.question || translate('questionFallback', { number: index + 1 })}
              </h3>
              <p className="text-gray-600" dir="auto">
                {item.answer || translate('noAnswer')}
              </p>
            </div>
          ))}
        </div>
      ) : (
        <p style={{ fontSize: '20px' }}>{translate('empty')}</p>
      )}
    </div>
  );
}

function InfoContent({ longInfo }: { longInfo?: string | null }) {
  const translate = useTranslations('public.booking.info');
  return (
    <div>
      <h2 className="mb-4 text-2xl font-bold">{translate('title')}</h2>
      <div className="prose max-w-none text-gray-600" style={{ fontSize: '20px' }}>
        {longInfo ? (
          <div
            dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(longInfo) }}
            dir="auto"
            style={{ fontSize: '20px' }}
            className="[&_*]:text-[20px]"
          />
        ) : (
          <p>{translate('empty')}</p>
        )}
      </div>
    </div>
  );
}

function TabNavigationHeader({
  activeTab,
  setActiveTab,
  buttonColor,
}: {
  activeTab: Tab;
  setActiveTab: (tab: Tab) => void;
  buttonColor?: string | null;
}) {
  const translate = useTranslations('public.booking.tabs');
  return (
    <div className="mx-auto mt-16 mb-8 max-w-7xl px-4 sm:px-6 lg:px-8">
      <nav className="-mb-px flex gap-32 border-b border-gray-200" aria-label={translate('label')}>
        <TabButton
          label={translate('booking')}
          tabKey="booking"
          activeTab={activeTab}
          onSelect={setActiveTab}
          buttonColor={buttonColor}
        />
        <TabButton
          label={translate('info')}
          tabKey="info"
          activeTab={activeTab}
          onSelect={setActiveTab}
          buttonColor={buttonColor}
        />
        <TabButton
          label={translate('faq')}
          tabKey="faq"
          activeTab={activeTab}
          onSelect={setActiveTab}
          buttonColor={buttonColor}
        />
      </nav>
    </div>
  );
}

// eslint-disable-next-line max-lines-per-function -- prop assembly function
function buildBookingTabContentProps(params: {
  bookingState: ReturnType<typeof useBookingFormState>;
  handlers: ReturnType<typeof useBookingHandlers>;
  days: Date[];
  importantDates: Set<string>;
  gridTemplateCols: string;
  startDate?: string | null;
  endDate?: string | null;
  flights: FlightItem[];
  accommodations: AccommodationItem[];
  transport: TransportItem[];
  activities: ActivityItem[];
  headerBackgroundColor?: string | null;
  backgroundColor?: string | null;
  buttonColor?: string | null;
  textColor?: string | null;
  personTypes: PersonTypeConfig[];
  secondaryColor?: string | null;
  tripName: string;
  durationDays: number;
  depositEnabled: boolean;
  depositPercentage: number | null;
  roomtypes: RoomTypeItem[];
  extras: ExtraItem[];
  paymentProviders: PaymentProviders;
  isVolgeboekt: boolean;
  tripId?: string;
  organizationId?: string;
  trackEvent: (event: EventType, data?: Record<string, unknown>) => Promise<void>;
}): BookingTabContentProps {
  const { bookingState: state, handlers } = params;
  return {
    bookingStep: state.bookingStep,
    setBookingStep: state.setBookingStep,
    days: params.days,
    startDate: params.startDate,
    endDate: params.endDate,
    importantDates: params.importantDates,
    gridTemplateCols: params.gridTemplateCols,
    flights: params.flights,
    accommodations: params.accommodations,
    transport: params.transport,
    activities: params.activities,
    headerBackgroundColor: params.headerBackgroundColor,
    backgroundColor: params.backgroundColor,
    buttonColor: params.buttonColor,
    textColor: params.textColor,
    personTypes: params.personTypes,
    secondaryColor: params.secondaryColor,
    travelers: state.travelers,
    updateTraveler: handlers.updateTraveler,
    isVolgeboekt: params.isVolgeboekt,
    trackEvent: params.trackEvent,
    roomtypes: params.roomtypes,
    selectedRooms: state.selectedRooms,
    handleRoomChange: handlers.handleRoomChange,
    extras: params.extras,
    selectedExtras: state.selectedExtras,
    updateExtra: handlers.updateExtra,
    aanhef: state.aanhef,
    setAanhef: state.setAanhef,
    first_name: state.first_name,
    setFirstName: state.setFirstName,
    last_name: state.last_name,
    setLastName: state.setLastName,
    address: state.address,
    setAddress: state.setAddress,
    postal_code: state.postal_code,
    setPostalCode: state.setPostalCode,
    city: state.city,
    setCity: state.setCity,
    land: state.land,
    setLand: state.setLand,
    date_of_birth: state.date_of_birth,
    setDateOfBirth: state.setDateOfBirth,
    phone: state.phone,
    setPhone: state.setPhone,
    emailadres: state.emailadres,
    setEmailadres: state.setEmailadres,
    validationErrors: state.validationErrors,
    setValidationErrors: state.setValidationErrors,
    tripName: params.tripName,
    durationDays: params.durationDays,
    depositEnabled: params.depositEnabled,
    depositPercentage: params.depositPercentage,
    getRoomPersonCount: handlers.getRoomPersonCount,
    getBookedPlaceCount: handlers.getBookedPlaceCount,
    getTotalSelectedSpots: handlers.getTotalSelectedSpots,
    paymentRegulation: state.paymentRegulation,
    setPaymentRegulation: state.setPaymentRegulation,
    tripId: params.tripId,
    organizationId: params.organizationId,
    discountCodeId: state.discountCodeId,
    discountAmount: state.discountAmount,
    setDiscountCodeId: state.setDiscountCodeId,
    setDiscountAmount: state.setDiscountAmount,
    paymentProviders: params.paymentProviders,
    paymentProvider: state.paymentProvider,
    setPaymentProvider: state.setPaymentProvider,
    termsAccepted: state.termsAccepted,
    setTermsAccepted: state.setTermsAccepted,
    isBooking: state.isBooking,
    onBook: handlers.submitBooking,
    bookingError: state.bookingError,
    onDismissBookingError: () => state.setBookingError(null),
    confirmationRequired: state.priceConfirmation !== null,
    hasTrackedFormInteraction: state.hasTrackedFormInteraction,
  };
}

function applyIterableDefaults(props: TabNavigationProps) {
  return {
    flights: props.flights ?? [],
    accommodations: props.accommodations ?? [],
    transport: props.transport ?? [],
    activities: props.activities ?? [],
    roomtypes: props.roomtypes ?? [],
    extras: props.extras ?? [],
  };
}

function applyTabNavigationDefaults(props: TabNavigationProps) {
  return {
    ...props,
    ...applyIterableDefaults(props),
    personTypes: props.personTypes ?? DEFAULT_PERSON_TYPES,
    tripName: props.tripName ?? '',
    durationDays: props.durationDays ?? 0,
    depositEnabled: props.depositEnabled ?? false,
    depositPercentage: props.depositPercentage ?? null,
    paymentProviders: props.paymentProviders ?? ({} as PaymentProviders),
    isVolgeboekt: props.isVolgeboekt ?? false,
  };
}

function buildHandlerDeps(params: {
  bookingState: ReturnType<typeof useBookingFormState>;
  props: ReturnType<typeof applyTabNavigationDefaults>;
  trackEvent: (event: EventType, data?: Record<string, unknown>) => Promise<void>;
  router: ReturnType<typeof useRouter>;
  orgSlug?: string;
}) {
  const { bookingState, props } = params;
  return {
    travelers: bookingState.travelers,
    setTravelers: bookingState.setTravelers,
    selectedRooms: bookingState.selectedRooms,
    setSelectedRooms: bookingState.setSelectedRooms,
    selectedExtras: bookingState.selectedExtras,
    setSelectedExtras: bookingState.setSelectedExtras,
    setIsBooking: bookingState.setIsBooking,
    setBookingError: bookingState.setBookingError,
    setPostalCode: bookingState.setPostalCode,
    setValidationErrors: bookingState.setValidationErrors,
    aanhef: bookingState.aanhef,
    first_name: bookingState.first_name,
    last_name: bookingState.last_name,
    address: bookingState.address,
    postal_code: bookingState.postal_code,
    city: bookingState.city,
    land: bookingState.land,
    date_of_birth: bookingState.date_of_birth,
    phone: bookingState.phone,
    emailadres: bookingState.emailadres,
    termsAccepted: bookingState.termsAccepted,
    paymentProvider: bookingState.paymentProvider,
    paymentRegulation: bookingState.paymentRegulation,
    tripId: props.tripId,
    organizationId: props.organizationId,
    depositEnabled: props.depositEnabled,
    depositPercentage: props.depositPercentage,
    discountCodeId: bookingState.discountCodeId,
    discountAmount: bookingState.discountAmount,
    setDiscountCodeId: bookingState.setDiscountCodeId,
    setDiscountAmount: bookingState.setDiscountAmount,
    priceConfirmation: bookingState.priceConfirmation,
    setPriceConfirmation: bookingState.setPriceConfirmation,
    roomtypes: props.roomtypes,
    extras: props.extras,
    personTypes: props.personTypes,
    trackEvent: params.trackEvent,
    router: params.router,
    orgSlug: params.orgSlug,
  };
}

function computeTimelineData(props: ReturnType<typeof applyTabNavigationDefaults>) {
  const days = props.startDate && props.endDate ? getDaysArray(props.startDate, props.endDate) : [];
  const importantDates = buildImportantDates({
    startDate: props.startDate,
    endDate: props.endDate,
    accommodations: props.accommodations,
    activities: props.activities,
    transport: props.transport,
  });
  const gridTemplateCols = days
    .map((day) => (importantDates.has(toYMD(day)) ? 'minmax(80px, 1fr)' : '30px'))
    .join(' ');
  return { days, importantDates, gridTemplateCols };
}

function collectBookingTabInput(
  props: ReturnType<typeof applyTabNavigationDefaults>,
  timeline: ReturnType<typeof computeTimelineData>,
  trackEvent: ReturnType<typeof useBookingAnalytics>['trackEvent'],
) {
  return {
    ...timeline,
    startDate: props.startDate,
    endDate: props.endDate,
    flights: props.flights,
    accommodations: props.accommodations,
    transport: props.transport,
    activities: props.activities,
    headerBackgroundColor: props.headerBackgroundColor,
    backgroundColor: props.backgroundColor,
    buttonColor: props.buttonColor,
    textColor: props.textColor,
    personTypes: props.personTypes,
    secondaryColor: props.secondaryColor,
    tripName: props.tripName,
    durationDays: props.durationDays,
    depositEnabled: props.depositEnabled,
    depositPercentage: props.depositPercentage,
    roomtypes: props.roomtypes,
    extras: props.extras,
    paymentProviders: props.paymentProviders,
    isVolgeboekt: props.isVolgeboekt,
    tripId: props.tripId,
    organizationId: props.organizationId,
    trackEvent,
  };
}

export default function TabNavigation(rawProps: TabNavigationProps) {
  const props = applyTabNavigationDefaults(rawProps);
  const bookingState = useBookingFormState({ personTypes: props.personTypes });
  const router = useRouter();
  const { orgSlug } = useParams<{ orgSlug?: string }>();
  // Same pricing formula used at actual booking submission time (see
  // useBookingFlow.tsx's createBooking) — reused here purely to give the GA
  // funnel mirror a "value" for begin_checkout/add_payment_info/purchase_attempt.
  const { total: bookingTotal } = calculateBookingPrices({
    selectedRooms: bookingState.selectedRooms,
    selectedExtras: bookingState.selectedExtras,
    roomtypes: props.roomtypes,
    extras: props.extras,
    travelers: bookingState.travelers,
    personTypes: props.personTypes,
  });
  const { trackEvent } = useBookingAnalytics(props.tripId || '', {
    tripSlug: props.tripSlug,
    tripName: props.tripName,
    bookingTotal,
    ...buildTripEventValues({
      startDate: props.startDate,
      roomtypes: props.roomtypes,
      texts: props.texts,
    }),
  });

  const handlers = useBookingHandlers(
    buildHandlerDeps({ bookingState, props, trackEvent, router, orgSlug }),
  );
  const timeline = computeTimelineData(props);
  const tabInput = collectBookingTabInput(props, timeline, trackEvent);
  const bookingTabContentProps = buildBookingTabContentProps({
    bookingState,
    handlers,
    ...tabInput,
  });

  return (
    <>
      <TabNavigationHeader
        activeTab={bookingState.activeTab}
        setActiveTab={bookingState.setActiveTab}
        buttonColor={props.buttonColor}
      />
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {bookingState.activeTab === 'booking' && <BookingTabContent {...bookingTabContentProps} />}
        {bookingState.activeTab === 'info' && <InfoContent longInfo={props.longInfo} />}
        {bookingState.activeTab === 'faq' && <FaqContent faq={props.faq} />}
      </div>
    </>
  );
}

interface BookingTabContentProps {
  bookingStep: 1 | 2;
  setBookingStep: React.Dispatch<React.SetStateAction<1 | 2>>;
  days: Date[];
  startDate?: string | null;
  endDate?: string | null;
  importantDates: Set<string>;
  gridTemplateCols: string;
  flights: FlightItem[];
  accommodations: AccommodationItem[];
  transport: TransportItem[];
  activities: ActivityItem[];
  headerBackgroundColor?: string | null;
  backgroundColor?: string | null;
  buttonColor?: string | null;
  textColor?: string | null;
  personTypes: PersonTypeConfig[];
  secondaryColor?: string | null;
  travelers: Record<string, number>;
  updateTraveler: (name: string, delta: number) => void;
  isVolgeboekt: boolean;
  trackEvent: (event: EventType, data?: Record<string, unknown>) => Promise<void>;
  roomtypes: RoomTypeItem[];
  selectedRooms: Record<string, number>;
  handleRoomChange: (roomId: string, delta: number) => void;
  extras: ExtraItem[];
  selectedExtras: Record<string, number>;
  updateExtra: (code: string, delta: number) => void;
  aanhef: 'heer' | 'mevrouw' | '';
  setAanhef: (value: 'heer' | 'mevrouw' | '') => void;
  first_name: string;
  setFirstName: (value: string) => void;
  last_name: string;
  setLastName: (value: string) => void;
  address: string;
  setAddress: (value: string) => void;
  postal_code: string;
  setPostalCode: (value: string) => void;
  city: string;
  setCity: (value: string) => void;
  land: string;
  setLand: (value: string) => void;
  date_of_birth: string;
  setDateOfBirth: (value: string) => void;
  phone: string;
  setPhone: (value: string) => void;
  emailadres: string;
  setEmailadres: (value: string) => void;
  validationErrors: Record<string, string>;
  setValidationErrors: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  tripName: string;
  durationDays: number;
  depositEnabled: boolean;
  depositPercentage?: number | null;
  getRoomPersonCount: () => number;
  getBookedPlaceCount: () => number;
  getTotalSelectedSpots: () => number;
  paymentRegulation: 'full' | 'deposit';
  setPaymentRegulation: React.Dispatch<React.SetStateAction<'full' | 'deposit'>>;
  tripId?: string;
  organizationId?: string;
  discountCodeId: string | null;
  discountAmount: number;
  setDiscountCodeId: React.Dispatch<React.SetStateAction<string | null>>;
  setDiscountAmount: React.Dispatch<React.SetStateAction<number>>;
  paymentProviders: PaymentProviders;
  paymentProvider: string;
  setPaymentProvider: (value: string) => void;
  termsAccepted: boolean;
  setTermsAccepted: (value: boolean) => void;
  isBooking: boolean;
  onBook: () => void;
  bookingError: string | null;
  onDismissBookingError: () => void;
  confirmationRequired: boolean;
  hasTrackedFormInteraction: React.MutableRefObject<boolean>;
}

interface BookingTimelineSectionProps {
  bookingStep: 1 | 2;
  days: Date[];
  startDate?: string | null;
  endDate?: string | null;
  importantDates: Set<string>;
  gridTemplateCols: string;
  flights: FlightItem[];
  accommodations: AccommodationItem[];
  transport: TransportItem[];
  activities: ActivityItem[];
  headerBackgroundColor?: string | null;
  backgroundColor?: string | null;
  buttonColor?: string | null;
  textColor?: string | null;
}

function BookingTimelineSection(props: BookingTimelineSectionProps) {
  const translate = useTranslations('public.booking.timeline');
  if (props.bookingStep !== 1 || !props.startDate || !props.endDate) {
    return null;
  }

  return (
    <TimelineGrid
      days={props.days}
      startDate={props.startDate}
      endDate={props.endDate}
      flights={props.flights}
      accommodations={props.accommodations}
      transport={props.transport}
      activities={props.activities}
      importantDates={props.importantDates}
      gridTemplateCols={props.gridTemplateCols}
      headerBackgroundColor={props.headerBackgroundColor}
      backgroundColor={props.backgroundColor}
      buttonColor={props.buttonColor}
      textColor={props.textColor}
      toYMD={toYMD}
      getGridPosition={getGridPosition}
      isIntercityTransport={isIntercityTransport}
      resolveAccCity={(acc) => resolveAccCity(acc, translate('unknownCity'))}
    />
  );
}

function BookingMainColumn({
  bookingStep,
  selectionProps,
  formProps,
}: {
  bookingStep: 1 | 2;
  selectionProps: Step1SelectionContentProps;
  formProps: BookingTabContentProps;
}) {
  if (bookingStep === 1) {
    return <Step1SelectionContent {...selectionProps} />;
  }

  return (
    <BookingFormSection
      aanhef={formProps.aanhef}
      setAanhef={formProps.setAanhef}
      first_name={formProps.first_name}
      setFirstName={formProps.setFirstName}
      last_name={formProps.last_name}
      setLastName={formProps.setLastName}
      address={formProps.address}
      setAddress={formProps.setAddress}
      postal_code={formProps.postal_code}
      setPostalCode={formProps.setPostalCode}
      city={formProps.city}
      setCity={formProps.setCity}
      land={formProps.land}
      setLand={formProps.setLand}
      date_of_birth={formProps.date_of_birth}
      setDateOfBirth={formProps.setDateOfBirth}
      phone={formProps.phone}
      setPhone={formProps.setPhone}
      emailadres={formProps.emailadres}
      setEmailadres={formProps.setEmailadres}
      validationErrors={formProps.validationErrors}
      setValidationErrors={formProps.setValidationErrors}
      headerBackgroundColor={formProps.headerBackgroundColor}
      trackEvent={formProps.trackEvent}
      hasTrackedFormInteraction={formProps.hasTrackedFormInteraction}
    />
  );
}

interface BookingSideColumnProps {
  tripName: string;
  startDate?: string | null;
  endDate?: string | null;
  durationDays: number;
  personTypes: PersonTypeConfig[];
  travelers: Record<string, number>;
  roomtypes: RoomTypeItem[];
  selectedRooms: Record<string, number>;
  extras: ExtraItem[];
  selectedExtras: Record<string, number>;
  backgroundColor?: string | null;
  buttonColor?: string | null;
  textColor?: string | null;
  headerBackgroundColor?: string | null;
  depositEnabled: boolean;
  depositPercentage: number | null;
  getRoomPersonCount: () => number;
  getBookedPlaceCount: () => number;
  getTotalSelectedSpots: () => number;
  bookingStep: 1 | 2;
  setBookingStep: (step: 1 | 2) => void;
  paymentRegulation: 'full' | 'deposit';
  setPaymentRegulation: (value: 'full' | 'deposit') => void;
  tripId?: string;
  organizationId?: string;
  discountCodeId: string | null;
  discountAmount: number;
  setDiscountCodeId: (id: string | null) => void;
  setDiscountAmount: (amount: number) => void;
  isVolgeboekt: boolean;
  trackEvent: (event: EventType, data?: Record<string, unknown>) => Promise<void>;
}

function buildSummaryProps(props: BookingSideColumnProps) {
  return {
    tripName: props.tripName,
    startDate: props.startDate ?? null,
    endDate: props.endDate ?? null,
    durationDays: props.durationDays,
    personTypes: props.personTypes,
    travelers: props.travelers,
    roomtypes: props.roomtypes ?? [],
    selectedRooms: props.selectedRooms,
    extras: props.extras ?? [],
    selectedExtras: props.selectedExtras,
    backgroundColor: props.backgroundColor,
    buttonColor: props.buttonColor,
    textColor: props.textColor,
    headerBackgroundColor: props.headerBackgroundColor,
    depositEnabled: props.depositEnabled,
    depositPercentage: props.depositPercentage,
    totalTravelers: props.getRoomPersonCount(),
    totalBookedPlaces: props.getBookedPlaceCount(),
    totalSelectedSpots: props.getTotalSelectedSpots(),
    bookingStep: props.bookingStep,
    setBookingStep: props.setBookingStep,
    paymentRegulation: props.paymentRegulation,
    setPaymentRegulation: props.setPaymentRegulation,
    tripId: props.tripId || '',
    organizationId: props.organizationId || '',
    discountCodeId: props.discountCodeId,
    discountAmount: props.discountAmount,
    setDiscountCodeId: props.setDiscountCodeId,
    setDiscountAmount: props.setDiscountAmount,
    isSoldOut: props.isVolgeboekt,
    trackEvent: props.trackEvent,
  };
}

function BookingSideColumn(props: BookingSideColumnProps) {
  return <BookingSummary {...buildSummaryProps(props)} />;
}

function extractSideColumnProps(formProps: BookingTabContentProps): BookingSideColumnProps {
  return {
    tripName: formProps.tripName,
    startDate: formProps.startDate,
    endDate: formProps.endDate,
    durationDays: formProps.durationDays,
    personTypes: formProps.personTypes,
    travelers: formProps.travelers,
    roomtypes: formProps.roomtypes,
    selectedRooms: formProps.selectedRooms,
    extras: formProps.extras,
    selectedExtras: formProps.selectedExtras,
    backgroundColor: formProps.backgroundColor,
    buttonColor: formProps.buttonColor,
    textColor: formProps.textColor,
    headerBackgroundColor: formProps.headerBackgroundColor,
    depositEnabled: formProps.depositEnabled,
    depositPercentage: formProps.depositPercentage ?? null,
    getRoomPersonCount: formProps.getRoomPersonCount,
    getBookedPlaceCount: formProps.getBookedPlaceCount,
    getTotalSelectedSpots: formProps.getTotalSelectedSpots,
    bookingStep: formProps.bookingStep,
    setBookingStep: formProps.setBookingStep,
    paymentRegulation: formProps.paymentRegulation,
    setPaymentRegulation: formProps.setPaymentRegulation,
    tripId: formProps.tripId,
    organizationId: formProps.organizationId,
    discountCodeId: formProps.discountCodeId,
    discountAmount: formProps.discountAmount,
    setDiscountCodeId: formProps.setDiscountCodeId,
    setDiscountAmount: formProps.setDiscountAmount,
    isVolgeboekt: formProps.isVolgeboekt,
    trackEvent: formProps.trackEvent,
  };
}

function BookingGridLayout({
  bookingStep,
  selectionProps,
  formProps,
}: {
  bookingStep: 1 | 2;
  selectionProps: Step1SelectionContentProps;
  formProps: BookingTabContentProps;
}) {
  const heightClass = bookingStep === 1 ? '' : 'h-full';

  return (
    <div className="mb-24 grid w-full grid-cols-1 items-start gap-8 lg:grid-cols-5">
      <div className={`flex flex-col lg:col-span-3 ${heightClass}`}>
        <BookingMainColumn
          bookingStep={bookingStep}
          selectionProps={selectionProps}
          formProps={formProps}
        />
      </div>
      <div className={`flex flex-col lg:col-span-2 ${heightClass}`}>
        <BookingSideColumn {...extractSideColumnProps(formProps)} />
      </div>
    </div>
  );
}

function extractSelectionProps(props: BookingTabContentProps): Step1SelectionContentProps {
  return {
    personTypes: props.personTypes,
    textColor: props.textColor,
    secondaryColor: props.secondaryColor,
    backgroundColor: props.backgroundColor,
    travelers: props.travelers,
    updateTraveler: props.updateTraveler,
    isVolgeboekt: props.isVolgeboekt,
    trackEvent: props.trackEvent,
    roomtypes: props.roomtypes,
    selectedRooms: props.selectedRooms,
    handleRoomChange: props.handleRoomChange,
    extras: props.extras,
    selectedExtras: props.selectedExtras,
    updateExtra: props.updateExtra,
    buttonColor: props.buttonColor,
  };
}

function extractTimelineProps(props: BookingTabContentProps): BookingTimelineSectionProps {
  return {
    bookingStep: props.bookingStep,
    days: props.days,
    startDate: props.startDate,
    endDate: props.endDate,
    importantDates: props.importantDates,
    gridTemplateCols: props.gridTemplateCols,
    flights: props.flights,
    accommodations: props.accommodations,
    transport: props.transport,
    activities: props.activities,
    headerBackgroundColor: props.headerBackgroundColor,
    backgroundColor: props.backgroundColor,
    buttonColor: props.buttonColor,
    textColor: props.textColor,
  };
}

function BookingTabContent(props: BookingTabContentProps) {
  function handleBackToOverview() {
    props.setBookingStep(1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  return (
    <>
      <BookingTimelineSection {...extractTimelineProps(props)} />
      {props.bookingStep === 2 && <BackToOverviewButton onBack={handleBackToOverview} />}
      <BookingGridLayout
        bookingStep={props.bookingStep}
        selectionProps={extractSelectionProps(props)}
        formProps={props}
      />
      {props.bookingStep === 2 && (
        <PaymentSection
          paymentProviders={props.paymentProviders}
          paymentProvider={props.paymentProvider}
          setPaymentProvider={props.setPaymentProvider}
          termsAccepted={props.termsAccepted}
          setTermsAccepted={props.setTermsAccepted}
          isBooking={props.isBooking}
          onBook={props.onBook}
          bookingError={props.bookingError}
          onDismissBookingError={props.onDismissBookingError}
          confirmationRequired={props.confirmationRequired}
          validationErrorTerms={props.validationErrors.terms}
          buttonColor={props.buttonColor}
          trackEvent={props.trackEvent}
        />
      )}
    </>
  );
}

interface Step1SelectionContentProps {
  personTypes: PersonTypeConfig[];
  textColor?: string | null;
  secondaryColor?: string | null;
  backgroundColor?: string | null;
  travelers: Record<string, number>;
  updateTraveler: (name: string, delta: number) => void;
  isVolgeboekt: boolean;
  trackEvent: (event: EventType, data?: Record<string, unknown>) => Promise<void>;
  roomtypes: RoomTypeItem[];
  selectedRooms: Record<string, number>;
  handleRoomChange: (roomId: string, delta: number) => void;
  extras: ExtraItem[];
  selectedExtras: Record<string, number>;
  updateExtra: (code: string, delta: number) => void;
  buttonColor?: string | null;
}

function Step1SelectionContent(props: Step1SelectionContentProps) {
  const colors = {
    textColor: props.textColor,
    secondaryColor: props.secondaryColor,
    backgroundColor: props.backgroundColor,
    buttonColor: props.buttonColor,
  };

  return (
    <div className="space-y-12">
      <div className="mb-12">
        <PersonsSection
          personTypes={props.personTypes}
          {...colors}
          travelers={props.travelers}
          updateTraveler={props.updateTraveler}
          isVolgeboekt={props.isVolgeboekt}
          trackEvent={props.trackEvent}
        />
      </div>
      <RoomSelectionSection
        roomtypes={props.roomtypes}
        {...colors}
        selectedRooms={props.selectedRooms}
        updateRoom={props.handleRoomChange}
        isVolgeboekt={props.isVolgeboekt}
        trackEvent={props.trackEvent}
      />
      <ExtrasSection
        extras={props.extras}
        {...colors}
        selectedExtras={props.selectedExtras}
        updateExtra={props.updateExtra}
        persons={countExtraPersons(props.travelers, props.personTypes)}
        isVolgeboekt={props.isVolgeboekt}
        trackEvent={props.trackEvent}
      />
    </div>
  );
}
