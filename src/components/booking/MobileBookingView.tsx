'use client';

import { useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';

import DOMPurify from 'dompurify';
import { toast } from 'sonner';

import { bookingResultPathFor } from '@/lib/utils/booking-domain-utils';
import { getDaysArray } from '@/lib/utils/booking-transport-utils';
import MobileBookingHeader from '@/components/booking/MobileBookingHeader';
import MobileExtrasStep from '@/components/booking/MobileExtrasStep';
import MobilePersonsStep from '@/components/booking/MobilePersonsStep';
import MobileRoomsStep from '@/components/booking/MobileRoomsStep';
import MobileSummaryStep from '@/components/booking/MobileSummaryStep';
import { useBookingAnalytics } from '@/hooks/useBookingAnalytics';

import MobileTimeline from './MobileTimeline';

import type { DesktopBookingViewProps } from './DesktopBookingView';

import { calculateBookingPrices } from '@/app/(public)/book/[orgSlug]/[tripSlug]/bookingPriceUtils';
import BookingSummary from '@/app/(public)/book/[orgSlug]/[tripSlug]/BookingSummary';

type Tab = 'booking' | 'info' | 'faq';

// ---------------------------------------------------------------------------
// Persons config parsing
// ---------------------------------------------------------------------------

interface PersonConfig {
  name: string;
  description?: string;
  active?: boolean;
  sortOrder?: number;
  order?: number;
}

function parsePersonsConfig(personsConfig: unknown): PersonConfig[] {
  if (!personsConfig) {
    return [
      { name: 'Volwassenen', description: 'Vanaf 12 jaar', active: true, sortOrder: 1 },
      { name: 'Kinderen', description: '2 t/m 11 jaar', active: true, sortOrder: 2 },
      { name: "Baby's", description: '0 t/m 1 jaar', active: true, sortOrder: 3 },
    ];
  }

  let parsed = personsConfig;
  if (typeof personsConfig === 'string') {
    try {
      parsed = JSON.parse(personsConfig);
    } catch {
      return [];
    }
  }

  if (!Array.isArray(parsed)) {
    return [];
  }

  return (parsed as PersonConfig[])
    .filter((person) => person.active !== false)
    .sort(
      (personA, personB) =>
        (personA.sortOrder ?? personA.order ?? 999) - (personB.sortOrder ?? personB.order ?? 999),
    );
}

function initializeTravelers(personsConfig: unknown): Record<string, number> {
  const persons = parsePersonsConfig(personsConfig);
  const initial: Record<string, number> = {};
  persons.forEach((person) => {
    initial[person.name] = 0;
  });
  return initial;
}

// ---------------------------------------------------------------------------
// Traveler counting helpers
// ---------------------------------------------------------------------------

function countRelevantTravelers(travelers: Record<string, number>): number {
  return Object.entries(travelers).reduce((acc, [key, count]) => {
    return key.toLowerCase().includes('baby') ? acc : acc + count;
  }, 0);
}

// ---------------------------------------------------------------------------
// Date validation
// ---------------------------------------------------------------------------

function isValidDate(dateString: string): boolean {
  const regex = /^(\d{2})-(\d{2})-(\d{4})$/;
  if (!regex.test(dateString)) {
    return false;
  }

  const parts = dateString.split('-');
  const day = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10);
  const year = parseInt(parts[2], 10);

  if (year < 1900 || year > new Date().getFullYear()) {
    return false;
  }
  if (month === 0 || month > 12) {
    return false;
  }

  const monthLength = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (year % 400 === 0 || (year % 100 !== 0 && year % 4 === 0)) {
    monthLength[1] = 29;
  }

  return day > 0 && day <= monthLength[month - 1];
}

// ---------------------------------------------------------------------------
// Form validation
// ---------------------------------------------------------------------------

interface FormFields {
  first_name: string;
  last_name: string;
  emailadres: string;
  phone: string;
  address: string;
  postal_code: string;
  city: string;
  land: string;
  date_of_birth: string;
  termsAccepted: boolean;
  paymentProvider: string;
}

function validateRequiredFields(fields: FormFields): Record<string, string> {
  const errors: Record<string, string> = {};
  const requiredChecks: [string, string, string][] = [
    ['first_name', fields.first_name, 'Voornaam is verplicht'],
    ['last_name', fields.last_name, 'Achternaam is verplicht'],
    ['emailadres', fields.emailadres, 'E-mailadres is verplicht'],
    ['phone', fields.phone, 'Mobiel is verplicht'],
    ['address', fields.address, 'Adres is verplicht'],
    ['postal_code', fields.postal_code, 'Postcode is verplicht'],
    ['city', fields.city, 'Stad is verplicht'],
  ];
  for (const [field, value, message] of requiredChecks) {
    if (!value) {
      errors[field] = message;
    }
  }
  return errors;
}

function validateBirthdate(date_of_birth: string): string | null {
  if (!date_of_birth) {
    return 'Geboortedatum is verplicht';
  }
  if (!isValidDate(date_of_birth)) {
    return 'Voer een geldige geboortedatum in (dd-mm-jjjj)';
  }
  return null;
}

function validateDutchPostalCode(postal_code: string, land: string): string | null {
  if (!postal_code || (land !== 'NL' && land !== 'Nederland')) {
    return null;
  }
  const cleanPostalCode = postal_code.replace(/\s/g, '');
  if (!/^[0-9]{4}[A-Z]{2}$/.test(cleanPostalCode)) {
    return 'Voer een geldige Nederlandse postcode in (1234AB)';
  }
  return null;
}

function validateBookingForm(fields: FormFields): Record<string, string> {
  const errors = validateRequiredFields(fields);

  const birthdateError = validateBirthdate(fields.date_of_birth);
  if (birthdateError) {
    errors.date_of_birth = birthdateError;
  }

  const postalCodeError = validateDutchPostalCode(fields.postal_code, fields.land);
  if (postalCodeError) {
    errors.postal_code = postalCodeError;
  }

  if (!fields.termsAccepted) {
    errors.termsAccepted = 'Je moet akkoord gaan met de voorwaarden';
  }
  if (!fields.paymentProvider) {
    errors.paymentProvider = 'Kies een betaalmethode';
  }

  return errors;
}

// ---------------------------------------------------------------------------
// Booking data builder
// ---------------------------------------------------------------------------

function formatBirthDate(date_of_birth: string): string {
  if (!date_of_birth || !date_of_birth.includes('-')) {
    return date_of_birth;
  }
  const parts = date_of_birth.split('-');
  if (parts.length === 3) {
    return `${parts[2]}-${parts[1]}-${parts[0]}`;
  }
  return date_of_birth;
}

// ---------------------------------------------------------------------------
// Extras amount calculation (shared between submit and pricing)
// ---------------------------------------------------------------------------

function findExtraByKey(
  key: string,
  extras: DesktopBookingViewProps['extras'],
): { price: number; priceType: string } | null {
  const match = key.match(/^extra-(\d+)-/);
  if (!match) {
    return null;
  }

  const index = parseInt(match[1]);
  const activeExtras = extras.filter((e) => (e as Record<string, unknown>).is_active !== false);
  const seen = new Map<string, { extra: (typeof extras)[0]; originalIndex: number }>();

  activeExtras.forEach((extra, idx) => {
    const id = ((extra as Record<string, unknown>).code ||
      (extra as Record<string, unknown>).id ||
      (extra as Record<string, unknown>).name ||
      `unnamed-${idx}`) as string;
    if (!seen.has(id)) {
      seen.set(id, { extra, originalIndex: idx });
    }
  });

  const found = Array.from(seen.values()).find(({ originalIndex }) => originalIndex === index);
  if (!found) {
    return null;
  }

  const extra = found.extra as Record<string, unknown>;
  return {
    price: (extra.price_per_person as number) || (extra.unit_price as number) || 0,
    priceType: (extra.price_type as string) || 'per_person',
  };
}

function calculateExtrasTotal(
  selectedExtras: Record<string, number>,
  extras: DesktopBookingViewProps['extras'],
): number {
  return Object.entries(selectedExtras).reduce((acc, [key, count]) => {
    const extraInfo = findExtraByKey(key, extras);
    if (!extraInfo) {
      return acc;
    }
    if (extraInfo.priceType === 'per_booking') {
      return count > 0 ? acc + extraInfo.price : acc;
    }
    return acc + count * extraInfo.price;
  }, 0);
}

// ---------------------------------------------------------------------------
// Room selection builder
// ---------------------------------------------------------------------------

function buildRoomSelection(
  selectedRooms: Record<string, number>,
  roomtypes: DesktopBookingViewProps['roomtypes'],
) {
  return Object.entries(selectedRooms)
    .filter(([, count]) => count > 0)
    .map(([id, count]) => {
      const room = roomtypes.find((rt) => rt.id === id || rt.room_type === id);
      return {
        room_type_count_id: id,
        room_type: room?.room_type || '',
        room_type_label: room?.room_type || '',
        quantity: count,
      };
    });
}

// ---------------------------------------------------------------------------
// Extras selection builder
// ---------------------------------------------------------------------------

function buildExtrasSelection(
  selectedExtras: Record<string, number>,
  extras: DesktopBookingViewProps['extras'],
) {
  return Object.entries(selectedExtras)
    .filter(([, count]) => count > 0)
    .map(([key, count]) => {
      const match = key.match(/^extra-(\d+)-/);
      if (!match) {
        return null;
      }
      const index = parseInt(match[1]);
      const activeExtras = extras.filter((e) => (e as Record<string, unknown>).is_active !== false);
      const seen = new Map<string, { extra: (typeof extras)[0]; originalIndex: number }>();
      activeExtras.forEach((extra, idx) => {
        const id = ((extra as Record<string, unknown>).code ||
          (extra as Record<string, unknown>).id ||
          (extra as Record<string, unknown>).name ||
          `unnamed-${idx}`) as string;
        if (!seen.has(id)) {
          seen.set(id, { extra, originalIndex: idx });
        }
      });
      const found = Array.from(seen.values()).find(({ originalIndex }) => originalIndex === index);
      if (!found) {
        return null;
      }
      const extra = found.extra as Record<string, unknown>;
      return {
        extra_code: (extra.code || extra.id || extra.name) as string,
        extra_name: (extra.name as string) || '',
        quantity: count,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);
}

// ---------------------------------------------------------------------------
// Tab components
// ---------------------------------------------------------------------------

function TabNavigation({
  activeTab,
  setActiveTab,
  buttonColor,
}: {
  activeTab: Tab;
  setActiveTab: (tab: Tab) => void;
  buttonColor: string | null;
}) {
  const tabs: { key: Tab; label: string }[] = [
    { key: 'booking', label: 'Prijzen en boeken' },
    { key: 'info', label: 'Reisinformatie' },
    { key: 'faq', label: 'Veelgestelde vragen' },
  ];

  return (
    <div className="border-b border-gray-200 px-4">
      <nav className="flex gap-6" aria-label="Tabs">
        {tabs.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            onClick={() => setActiveTab(key)}
            className={`py-3 text-sm font-medium transition-colors ${
              activeTab === key ? 'border-b-2 text-gray-900' : 'text-gray-500'
            }`}
            style={activeTab === key ? { borderColor: buttonColor || '#000' } : {}}
          >
            {label}
          </button>
        ))}
      </nav>
    </div>
  );
}

interface FaqItemData {
  question?: string;
  vraag?: string;
  answer?: string;
  antwoord?: string;
}

function InfoTab({ longInfo }: { longInfo: string | null }) {
  return (
    <div className="px-4 py-6">
      {longInfo ? (
        <div
          className="prose prose-sm max-w-none"
          dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(longInfo) }}
        />
      ) : (
        <p className="text-gray-500">Geen reisinformatie beschikbaar.</p>
      )}
    </div>
  );
}

function FaqTab({ faq }: { faq: unknown }) {
  const items = Array.isArray(faq) ? (faq as FaqItemData[]) : [];

  if (items.length === 0) {
    return (
      <div className="px-4 py-6">
        <p className="text-gray-500">Geen veelgestelde vragen beschikbaar.</p>
      </div>
    );
  }

  return (
    <div className="px-4 py-6">
      <div className="space-y-4">
        {items.map((item, index) => (
          <div key={index} className="border-b border-gray-200 pb-4">
            <h3 className="mb-2 font-bold text-gray-900">
              {item.question || item.vraag || `Vraag ${index + 1}`}
            </h3>
            <div
              className="prose prose-sm max-w-none text-sm text-gray-600"
              dangerouslySetInnerHTML={{
                __html: DOMPurify.sanitize(
                  item.answer || item.antwoord || 'Geen antwoord beschikbaar.',
                ),
              }}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Form validity check
// ---------------------------------------------------------------------------

function areAllFieldsFilled(fields: {
  aanhef: string;
  first_name: string;
  last_name: string;
  address: string;
  postal_code: string;
  city: string;
  land: string;
  date_of_birth: string;
  phone: string;
  emailadres: string;
  paymentProvider: string;
}): boolean {
  const textFields = [
    fields.first_name,
    fields.last_name,
    fields.address,
    fields.postal_code,
    fields.city,
    fields.land,
    fields.phone,
    fields.emailadres,
  ];
  const nonTrimFields = [fields.aanhef, fields.date_of_birth, fields.paymentProvider];
  return textFields.every((val) => val.trim() !== '') && nonTrimFields.every((val) => val !== '');
}

function checkFormValidity(fields: {
  aanhef: string;
  first_name: string;
  last_name: string;
  address: string;
  postal_code: string;
  city: string;
  land: string;
  date_of_birth: string;
  phone: string;
  emailadres: string;
  paymentProvider: string;
  termsAccepted: boolean;
}): boolean {
  return (
    areAllFieldsFilled(fields) &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.emailadres) &&
    fields.termsAccepted
  );
}

// ---------------------------------------------------------------------------
// Booking data builder
// ---------------------------------------------------------------------------

interface BuildBookingDataParams {
  tripId: string | undefined;
  organizationId: string | undefined;
  aanhef: string;
  first_name: string;
  last_name: string;
  address: string;
  postal_code: string;
  city: string;
  land: string;
  date_of_birth: string;
  phone: string;
  emailadres: string;
  travelers: Record<string, number>;
  selectedRooms: Record<string, number>;
  roomtypes: DesktopBookingViewProps['roomtypes'];
  selectedExtras: Record<string, number>;
  extras: DesktopBookingViewProps['extras'];
  depositEnabled: boolean;
  depositPercentage: number;
  paymentRegulation: string;
  paymentProvider: string;
  totalTravelers: number;
  discountCodeId: string | null;
  discountAmount: number;
}

function calculateRoomsAmount(
  selectedRooms: Record<string, number>,
  roomtypes: DesktopBookingViewProps['roomtypes'],
): number {
  return Object.entries(selectedRooms).reduce((acc, [id, count]) => {
    const room = roomtypes.find((rt) => rt.id === id || rt.room_type === id);
    return acc + count * (room?.price_per_person || 0);
  }, 0);
}

function buildBookingData(params: BuildBookingDataParams) {
  const roomsAmount = calculateRoomsAmount(params.selectedRooms, params.roomtypes);
  const extrasAmount = calculateExtrasTotal(params.selectedExtras, params.extras);

  let totalAmount = roomsAmount + extrasAmount;
  if (params.discountCodeId && params.discountAmount > 0) {
    totalAmount = Math.max(0, totalAmount - params.discountAmount);
  }

  const depositAmount =
    params.depositEnabled && params.depositPercentage
      ? totalAmount * (params.depositPercentage / 100)
      : null;

  return {
    trip_id: params.tripId,
    organization_id: params.organizationId,
    main_booker: {
      aanhef: params.aanhef === 'heer' ? 'heer' : 'mevrouw',
      first_name: params.first_name,
      last_name: params.last_name,
      address: params.address,
      postal_code: params.postal_code,
      city: params.city,
      land: params.land || 'NL',
      date_of_birth: formatBirthDate(params.date_of_birth),
      phone: params.phone,
      emailadres: params.emailadres,
      gender: params.aanhef === 'heer' ? 'male' : 'female',
    },
    travelers: params.travelers,
    room_selection: buildRoomSelection(params.selectedRooms, params.roomtypes),
    extras_selection: buildExtrasSelection(params.selectedExtras, params.extras),
    calculated_amounts: {
      total_amount: totalAmount,
      rooms_amount: roomsAmount,
      extras_amount: extrasAmount,
      deposit_amount: depositAmount,
    },
    payment_method: params.paymentRegulation,
    payment_provider: params.paymentProvider,
    pilgrims_count: params.totalTravelers,
    discount_code_id: params.discountCodeId || null,
    discount_amount: params.discountAmount || 0,
  };
}

async function createBooking(bookingData: ReturnType<typeof buildBookingData>) {
  const response = await fetch('/api/booking/create', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(bookingData),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
    throw new Error(errorData.error || 'Fout bij aanmaken van boeking');
  }

  const { booking } = await response.json();
  return booking.id as string;
}

async function submitBookingAndRedirect(config: {
  bookingData: ReturnType<typeof buildBookingData>;
  paymentProvider: string;
  paymentRegulation: string;
  router: ReturnType<typeof useRouter>;
  orgSlug?: string;
}) {
  const bookingId = await createBooking(config.bookingData);

  if (
    config.paymentProvider === 'cash' ||
    config.paymentProvider === 'Contant betalen op kantoor'
  ) {
    const successPath = bookingResultPathFor({
      host: window.location.hostname,
      orgSlug: config.orgSlug,
      page: 'success',
    });
    config.router.push(`${successPath}?booking_id=${bookingId}&method=cash`);
    return;
  }

  const checkoutResponse = await fetch(`/api/booking/${bookingId}/checkout`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ payment_method: config.paymentRegulation }),
  });

  if (!checkoutResponse.ok) {
    throw new Error('Fout bij initiëren van betaling');
  }

  const { url } = await checkoutResponse.json();
  if (url) {
    window.location.href = url;
  } else {
    throw new Error('Geen betaal-URL ontvangen');
  }
}

// ---------------------------------------------------------------------------
// Form state hook
// ---------------------------------------------------------------------------

function useFormFields() {
  const [aanhef, setAanhef] = useState<'heer' | 'mevrouw' | ''>('');
  const [first_name, setFirstName] = useState('');
  const [last_name, setLastName] = useState('');
  const [address, setAddress] = useState('');
  const [postal_code, setPostalCode] = useState('');
  const [city, setCity] = useState('');
  const [land, setLand] = useState('');
  const [date_of_birth, setDateOfBirth] = useState('');
  const [phone, setPhone] = useState('');
  const [emailadres, setEmailadres] = useState('');
  const [paymentProvider, setPaymentProvider] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  return {
    aanhef,
    setAanhef,
    first_name,
    setFirstName,
    last_name,
    setLastName,
    address,
    setAddress,
    postal_code,
    setPostalCode,
    city,
    setCity,
    land,
    setLand,
    date_of_birth,
    setDateOfBirth,
    phone,
    setPhone,
    emailadres,
    setEmailadres,
    paymentProvider,
    setPaymentProvider,
    termsAccepted,
    setTermsAccepted,
    validationErrors,
    setValidationErrors,
    isSubmitting,
    setIsSubmitting,
  };
}

function useSelectionState() {
  const [travelers, setTravelers] = useState<Record<string, number>>({});
  const [selectedRooms, setSelectedRooms] = useState<Record<string, number>>({});
  const [selectedExtras, setSelectedExtras] = useState<Record<string, number>>({});
  const [paymentRegulation, setPaymentRegulation] = useState<'full' | 'deposit'>('full');
  const [discountCodeId, setDiscountCodeId] = useState<string | null>(null);
  const [discountAmount, setDiscountAmount] = useState<number>(0);

  return {
    travelers,
    setTravelers,
    selectedRooms,
    setSelectedRooms,
    selectedExtras,
    setSelectedExtras,
    paymentRegulation,
    setPaymentRegulation,
    discountCodeId,
    setDiscountCodeId,
    discountAmount,
    setDiscountAmount,
  };
}

function formatBirthdateInput(rawValue: string): string {
  let val = rawValue.replace(/\D/g, '');
  if (val.length > 8) {
    val = val.slice(0, 8);
  }
  if (val.length > 4) {
    return `${val.slice(0, 2)}-${val.slice(2, 4)}-${val.slice(4)}`;
  }
  if (val.length > 2) {
    return `${val.slice(0, 2)}-${val.slice(2)}`;
  }
  return val;
}

// ---------------------------------------------------------------------------
// Step sub-components
// ---------------------------------------------------------------------------

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function BookingStepOne(props: any) {
  return (
    <div className="mt-4">
      <MobileTimeline
        trip={props.trip}
        days={props.days}
        flights={props.flights}
        accommodations={props.accommodations}
        transport={props.transport}
        activities={props.activities}
        buttonColor={props.buttonColor}
      />
      <MobilePersonsStep
        personsList={props.personsList}
        travelers={props.travelers}
        updateTraveler={props.updateTraveler}
        isSoldOut={props.isSoldOut}
        backgroundColor={props.backgroundColor}
      />
      <MobileRoomsStep
        roomtypes={props.roomtypes}
        selectedRooms={props.selectedRooms}
        updateRoom={props.updateRoom}
        trackEvent={props.trackEvent}
        isSoldOut={props.isSoldOut}
        backgroundColor={props.backgroundColor}
        buttonColor={props.buttonColor}
      />
      <MobileExtrasStep
        extras={props.extras}
        selectedExtras={props.selectedExtras}
        updateExtra={props.updateExtra}
        isSoldOut={props.isSoldOut}
        backgroundColor={props.backgroundColor}
        buttonColor={props.buttonColor}
      />
      <div className="mt-8 mb-8 px-4">
        <BookingSummary {...props.bookingSummaryProps} />
      </div>
    </div>
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function BookingStepTwo(props: any) {
  return (
    <div className="min-h-screen bg-[#fcfcfc] pt-4 pb-24">
      <MobileSummaryStep
        {...props.formState}
        setBookingStep={props.setBookingStep}
        paymentProviders={props.paymentProviders}
        buttonColor={props.buttonColor}
        headerBackgroundColor={props.headerBackgroundColor}
        trackEvent={props.trackEvent}
        hasTrackedFormInteraction={props.hasTrackedFormInteraction}
      />
      <div className="mx-4 mt-8">
        <BookingSummary {...props.bookingSummaryProps} />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

function useBookingInitialization(personsConfig: unknown, bookingStep: 1 | 2) {
  const form = useFormFields();
  const selection = useSelectionState();
  const hasTrackedFormInteractionRef = useRef(false);

  const { setTravelers } = selection;
  useEffect(() => {
    setTravelers(initializeTravelers(personsConfig));
  }, [personsConfig, setTravelers]);
  useEffect(() => {
    if (bookingStep === 2) {
      hasTrackedFormInteractionRef.current = false;
    }
  }, [bookingStep]);

  return { form, selection, hasTrackedFormInteractionRef };
}

// Same pricing formula as TabNavigation.tsx's desktop tree — just gives the
// GA funnel mirror a "value" for begin_checkout/add_payment_info/purchase_attempt.
function buildMobileGaConfig(params: {
  selection: ReturnType<typeof useSelectionState>;
  props: DesktopBookingViewProps;
}) {
  const { selection, props } = params;
  const { total: bookingTotal } = calculateBookingPrices({
    selectedRooms: selection.selectedRooms,
    selectedExtras: selection.selectedExtras,
    roomtypes: props.roomtypes,
    extras: props.extras,
  });
  return {
    tripSlug: props.tripSlug,
    tripName: props.trip.trip_name,
    bookingTotal,
    // DesktopBookingView's TabNavigation tree is always mounted alongside
    // this one (CSS-only hidden/block split) and already mirrors view_page —
    // firing it here too would double-count view_item per page load.
    mirrorPageView: false,
  };
}

function useMobileBookingState(props: DesktopBookingViewProps) {
  const { trip, personsConfig, roomtypes, extras, tripId, organizationId } = props;
  const { depositEnabled, depositPercentage } = props;
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<Tab>('booking');
  const [bookingStep, setBookingStep] = useState<1 | 2>(1);
  const { form, selection, hasTrackedFormInteractionRef } = useBookingInitialization(
    personsConfig,
    bookingStep,
  );
  const { trackEvent } = useBookingAnalytics(
    tripId || '',
    buildMobileGaConfig({ selection, props }),
  );

  const handlers = useMobileBookingHandlers({ form, selection, roomtypes, trackEvent, tripId });
  const computed = useMobileBookingComputed({ form, selection, trip, personsConfig });
  const handleSubmit = useBookingSubmitHandler({
    form,
    selection,
    computed,
    handlers: { trackEvent, router },
    tripId,
    organizationId,
    roomtypes,
    extras,
    depositEnabled,
    depositPercentage: depositPercentage ?? 0,
  });
  const bookingSummaryProps = buildSummaryProps({
    props,
    selection,
    computed,
    bookingStep,
    setBookingStep,
    trackEvent,
  });

  return {
    activeTab,
    setActiveTab,
    bookingStep,
    form,
    handlers,
    computed,
    selection,
    handleSubmit,
    bookingSummaryProps,
    trackEvent,
    hasTrackedFormInteractionRef,
  };
}

export default function MobileBookingView(props: DesktopBookingViewProps) {
  const state = useMobileBookingState(props);
  return (
    <MobileBookingLayout
      props={props}
      activeTab={state.activeTab}
      setActiveTab={state.setActiveTab}
      bookingStep={state.bookingStep}
      form={state.form}
      handlers={state.handlers}
      computed={state.computed}
      selection={state.selection}
      handleSubmit={state.handleSubmit}
      bookingSummaryProps={state.bookingSummaryProps}
      trackEvent={state.trackEvent}
      hasTrackedFormInteraction={state.hasTrackedFormInteractionRef}
    />
  );
}

function handleTravelerUpdate(params: {
  selection: ReturnType<typeof useSelectionState>;
  trackEvent: ReturnType<typeof useBookingAnalytics>['trackEvent'];
  tripId: string | undefined;
  name: string;
  delta: number;
}) {
  const { selection, trackEvent, tripId, name, delta } = params;
  const current = selection.travelers[name] || 0;
  const newValue = current + delta;
  if (newValue < 0) {
    return;
  }
  if (name.toLowerCase().includes('volwassen') && newValue < 1) {
    toast.error('Er moet minimaal 1 volwassene zijn.');
    return;
  }
  if (tripId && trackEvent) {
    if (newValue > 0 && current === 0) {
      void trackEvent('interaction_start', { source: 'persons', personType: name });
    }
    void trackEvent('interaction_persons', { delta, personType: name });
  }
  selection.setTravelers((prev) => ({ ...prev, [name]: newValue }));
}

function handleRoomUpdate(params: {
  selection: ReturnType<typeof useSelectionState>;
  roomtypes: DesktopBookingViewProps['roomtypes'];
  roomTypeId: string;
  delta: number;
}) {
  const { selection, roomtypes, roomTypeId, delta } = params;
  const room = roomtypes.find((rt) => rt.id === roomTypeId || rt.room_type === roomTypeId);
  if (!room) {
    return;
  }
  selection.setSelectedRooms((prev) => {
    const newCount = (prev[roomTypeId] || 0) + delta;
    if (newCount < 0) {
      return prev;
    }
    if (delta > 0) {
      const totalPax = countRelevantTravelers(selection.travelers);
      const currentTotal = Object.values(prev).reduce((sum, count) => sum + count, 0);
      if (currentTotal + delta > totalPax) {
        toast.error(`Je kunt maximaal ${totalPax} plekken selecteren voor ${totalPax} personen.`);
        return prev;
      }
    }
    return { ...prev, [roomTypeId]: newCount };
  });
}

function useMobileBookingHandlers(config: {
  form: ReturnType<typeof useFormFields>;
  selection: ReturnType<typeof useSelectionState>;
  roomtypes: DesktopBookingViewProps['roomtypes'];
  trackEvent: ReturnType<typeof useBookingAnalytics>['trackEvent'];
  tripId: string | undefined;
}) {
  const { form, selection, roomtypes, trackEvent, tripId } = config;

  return {
    updateTraveler: (name: string, delta: number) =>
      handleTravelerUpdate({ selection, trackEvent, tripId, name, delta }),
    updateRoom: (roomTypeId: string, delta: number) =>
      handleRoomUpdate({ selection, roomtypes, roomTypeId, delta }),
    updateExtra: (code: string, delta: number) => {
      selection.setSelectedExtras((prev) => ({
        ...prev,
        [code]: Math.max(0, (prev[code] || 0) + delta),
      }));
    },
    handleBirthdateChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      form.setDateOfBirth(formatBirthdateInput(e.target.value));
      if (form.validationErrors.date_of_birth) {
        form.setValidationErrors((prev) => ({ ...prev, date_of_birth: '' }));
      }
    },
    handlePostalCodeChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      form.setPostalCode(e.target.value.toUpperCase());
      if (form.validationErrors.postal_code) {
        form.setValidationErrors((prev) => ({ ...prev, postal_code: '' }));
      }
    },
  };
}

function useMobileBookingComputed(config: {
  form: ReturnType<typeof useFormFields>;
  selection: ReturnType<typeof useSelectionState>;
  trip: DesktopBookingViewProps['trip'];
  personsConfig: unknown;
}) {
  const { form, selection, trip, personsConfig } = config;
  const personsList = parsePersonsConfig(personsConfig);
  const totalTravelers = countRelevantTravelers(selection.travelers);
  const totalSelectedSpots = Object.values(selection.selectedRooms).reduce(
    (sum, count) => sum + count,
    0,
  );
  const days = trip.start_date && trip.end_date ? getDaysArray(trip.start_date, trip.end_date) : [];

  const isFormValid = checkFormValidity({
    aanhef: form.aanhef,
    first_name: form.first_name,
    last_name: form.last_name,
    address: form.address,
    postal_code: form.postal_code,
    city: form.city,
    land: form.land,
    date_of_birth: form.date_of_birth,
    phone: form.phone,
    emailadres: form.emailadres,
    paymentProvider: form.paymentProvider,
    termsAccepted: form.termsAccepted,
  });

  return { personsList, totalTravelers, totalSelectedSpots, days, isFormValid };
}

function useBookingSubmitHandler(config: {
  form: ReturnType<typeof useFormFields>;
  selection: ReturnType<typeof useSelectionState>;
  computed: ReturnType<typeof useMobileBookingComputed>;
  handlers: {
    trackEvent: ReturnType<typeof useBookingAnalytics>['trackEvent'];
    router: ReturnType<typeof useRouter>;
  };
  tripId: string | undefined;
  organizationId: string | undefined;
  roomtypes: DesktopBookingViewProps['roomtypes'];
  extras: DesktopBookingViewProps['extras'];
  depositEnabled: boolean;
  depositPercentage: number;
}) {
  const { form, selection, computed, handlers: handlersConfig } = config;
  // The [orgSlug] route param scopes the cash result page on the shared
  // booking hosts (see bookingResultPathFor).
  const { orgSlug } = useParams<{ orgSlug?: string }>();

  return async (e: React.FormEvent) => {
    e.preventDefault();
    form.setIsSubmitting(true);
    form.setValidationErrors({});

    const newErrors = validateBookingForm({
      first_name: form.first_name,
      last_name: form.last_name,
      emailadres: form.emailadres,
      phone: form.phone,
      address: form.address,
      postal_code: form.postal_code,
      city: form.city,
      land: form.land,
      date_of_birth: form.date_of_birth,
      termsAccepted: form.termsAccepted,
      paymentProvider: form.paymentProvider,
    });

    if (Object.keys(newErrors).length > 0) {
      form.setValidationErrors(newErrors);
      form.setIsSubmitting(false);
      toast.error('Controleer de gemarkeerde velden');
      return;
    }

    void handlersConfig.trackEvent('purchase_attempt');
    await processBookingSubmission({ config, form, selection, computed, handlersConfig, orgSlug });
  };
}

async function processBookingSubmission(params: {
  config: Parameters<typeof useBookingSubmitHandler>[0];
  form: ReturnType<typeof useFormFields>;
  selection: ReturnType<typeof useSelectionState>;
  computed: ReturnType<typeof useMobileBookingComputed>;
  handlersConfig: { router: ReturnType<typeof useRouter> };
  orgSlug?: string;
}) {
  const { config, form, selection, computed, handlersConfig } = params;
  try {
    const bookingData = buildBookingData({
      tripId: config.tripId,
      organizationId: config.organizationId,
      aanhef: form.aanhef,
      first_name: form.first_name,
      last_name: form.last_name,
      address: form.address,
      postal_code: form.postal_code,
      city: form.city,
      land: form.land,
      date_of_birth: form.date_of_birth,
      phone: form.phone,
      emailadres: form.emailadres,
      travelers: selection.travelers,
      selectedRooms: selection.selectedRooms,
      roomtypes: config.roomtypes,
      selectedExtras: selection.selectedExtras,
      extras: config.extras,
      depositEnabled: config.depositEnabled,
      depositPercentage: config.depositPercentage,
      paymentRegulation: selection.paymentRegulation,
      paymentProvider: form.paymentProvider,
      totalTravelers: computed.totalTravelers,
      discountCodeId: selection.discountCodeId,
      discountAmount: selection.discountAmount,
    });
    await submitBookingAndRedirect({
      bookingData,
      paymentProvider: form.paymentProvider,
      paymentRegulation: selection.paymentRegulation,
      router: handlersConfig.router,
      orgSlug: params.orgSlug,
    });
  } catch (error) {
    toast.error(error instanceof Error ? error.message : 'Er is een onverwachte fout opgetreden');
    form.setIsSubmitting(false);
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function buildSummaryProps(config: any) {
  const { props, selection, computed, bookingStep, setBookingStep, trackEvent } = config;
  return {
    tripName: props.trip.trip_name,
    startDate: props.trip.start_date,
    endDate: props.trip.end_date,
    durationDays: props.durationDays,
    personsConfig: props.personsConfig,
    travelers: selection.travelers,
    roomtypes: props.roomtypes,
    selectedRooms: selection.selectedRooms,
    extras: props.extras,
    selectedExtras: selection.selectedExtras,
    backgroundColor: props.backgroundColor,
    buttonColor: props.buttonColor,
    textColor: props.textColor,
    headerBackgroundColor: props.headerBackgroundColor,
    depositEnabled: props.depositEnabled,
    depositPercentage: props.depositPercentage,
    totalTravelers: computed.totalTravelers,
    totalSelectedSpots: computed.totalSelectedSpots,
    bookingStep,
    setBookingStep,
    paymentRegulation: selection.paymentRegulation,
    setPaymentRegulation: selection.setPaymentRegulation,
    tripId: props.tripId,
    organizationId: props.organizationId,
    discountCodeId: selection.discountCodeId,
    discountAmount: selection.discountAmount,
    setDiscountCodeId: selection.setDiscountCodeId,
    setDiscountAmount: selection.setDiscountAmount,
    isSoldOut: props.isSoldOut,
    trackEvent,
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function BookingTabContent(layoutProps: any) {
  const { props, bookingStep, form, handlers, computed, selection } = layoutProps;
  const { handleSubmit, bookingSummaryProps, trackEvent, hasTrackedFormInteraction } = layoutProps;

  if (bookingStep === 1) {
    return (
      <BookingStepOne
        trip={props.trip}
        days={computed.days}
        flights={props.flights}
        accommodations={props.accommodations}
        transport={props.transport}
        activities={props.activities}
        buttonColor={props.buttonColor}
        personsList={computed.personsList}
        travelers={selection.travelers}
        updateTraveler={handlers.updateTraveler}
        isSoldOut={props.isSoldOut}
        backgroundColor={props.backgroundColor}
        roomtypes={props.roomtypes}
        selectedRooms={selection.selectedRooms}
        updateRoom={handlers.updateRoom}
        trackEvent={trackEvent}
        extras={props.extras}
        selectedExtras={selection.selectedExtras}
        updateExtra={handlers.updateExtra}
        bookingSummaryProps={bookingSummaryProps}
      />
    );
  }

  return (
    <BookingStepTwo
      formState={{
        ...form,
        handlePostalCodeChange: handlers.handlePostalCodeChange,
        handleBirthdateChange: handlers.handleBirthdateChange,
        isFormValid: computed.isFormValid,
        handleSubmit,
      }}
      setBookingStep={bookingSummaryProps.setBookingStep}
      paymentProviders={props.paymentProviders}
      buttonColor={props.buttonColor}
      headerBackgroundColor={props.headerBackgroundColor}
      trackEvent={trackEvent}
      hasTrackedFormInteraction={hasTrackedFormInteraction}
      bookingSummaryProps={bookingSummaryProps}
    />
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function MobileBookingLayout(layoutProps: any) {
  const { props, activeTab, setActiveTab } = layoutProps;

  return (
    <div>
      <MobileBookingHeader
        trip={props.trip}
        formattedStartDate={props.formattedStartDate}
        formattedEndDate={props.formattedEndDate}
        headerImageUrl={props.headerImageUrl}
        buttonColor={props.buttonColor}
        backgroundColor={props.backgroundColor}
        modalConfig={props.modalConfig}
        isSoldOut={props.isSoldOut}
        minPrice={props.minPrice}
        formattedPrice={props.formattedPrice}
      />
      <TabNavigation
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        buttonColor={props.buttonColor}
      />
      {activeTab === 'booking' && <BookingTabContent {...layoutProps} />}
      {activeTab === 'info' && <InfoTab longInfo={props.longInfo} />}
      {activeTab === 'faq' && <FaqTab faq={props.faq} />}
    </div>
  );
}
