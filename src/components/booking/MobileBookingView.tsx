'use client';

import { useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';

import DOMPurify from 'dompurify';
import { toast } from 'sonner';

import { buildTripEventValues } from '@/lib/analytics/booking-event-values';
import { rememberCheckoutPage } from '@/lib/analytics/checkout-page';
import {
  countExtraPersons,
  stepExtraSelection,
  syncExtraSelection,
} from '@/lib/booking-extras/extra-limits';
import { type EnabledLocale, toEnabledLocale } from '@/lib/i18n/locale-registry';
import { countBookedPlaces, countRoomPersons } from '@/lib/services/booking/pricing';
import { activePersonTypes } from '@/lib/types/person-type';
import { bookingResultPathFor } from '@/lib/utils/booking-domain-utils';
import {
  expectedTotalCentsFor,
  type PriceConfirmation,
  priceConfirmationFor,
  readBookingCreateRefusal,
  toTotalCents,
} from '@/lib/utils/booking-price-confirmation';
import { getDaysArray } from '@/lib/utils/booking-transport-utils';
import { createOrReuseBooking, type PendingBooking } from '@/lib/utils/pending-booking-reuse';
import { readJsonBody, requireJsonBody } from '@/lib/utils/read-json-response';
import MobileBookingHeader from '@/components/booking/MobileBookingHeader';
import MobileExtrasStep from '@/components/booking/MobileExtrasStep';
import MobilePersonsStep from '@/components/booking/MobilePersonsStep';
import MobileRoomsStep from '@/components/booking/MobileRoomsStep';
import MobileSummaryStep from '@/components/booking/MobileSummaryStep';
import { useBookingAnalytics } from '@/hooks/useBookingAnalytics';

import MobileTimeline from './MobileTimeline';

import type { DesktopBookingViewProps } from './DesktopBookingView';
import type { Translate } from '@/lib/i18n/translate';
import type { PersonTypeConfig } from '@/lib/types/person-type';

import {
  calculateBookingPrices,
  extraLookup,
} from '@/app/(public)/book/[orgSlug]/[tripSlug]/bookingPriceUtils';
import BookingSummary from '@/app/(public)/book/[orgSlug]/[tripSlug]/BookingSummary';
import { buildTravelersState } from '@/app/(public)/book/[orgSlug]/[tripSlug]/useBookingFlow';

type Tab = 'booking' | 'info' | 'faq';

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

// Card #703: every message comes from `public.booking`; `translate` is that
// namespace's translator.
function requiredMessage(translate: Translate, labelKey: string): string {
  return translate('validation.required', { field: translate(labelKey) });
}

function validateRequiredFields(fields: FormFields, translate: Translate): Record<string, string> {
  const errors: Record<string, string> = {};
  const requiredChecks: [string, string, string][] = [
    ['first_name', fields.first_name, 'form.fields.firstName'],
    ['last_name', fields.last_name, 'form.fields.lastName'],
    ['emailadres', fields.emailadres, 'form.fields.email'],
    ['phone', fields.phone, 'mobile.mobileField'],
    ['address', fields.address, 'form.fields.address'],
    ['postal_code', fields.postal_code, 'form.fields.postalCode'],
    ['city', fields.city, 'form.fields.city'],
  ];
  for (const [field, value, labelKey] of requiredChecks) {
    if (!value) {
      errors[field] = requiredMessage(translate, labelKey);
    }
  }
  return errors;
}

function validateBirthdate(date_of_birth: string, translate: Translate): string | null {
  if (!date_of_birth) {
    return requiredMessage(translate, 'form.fields.dateOfBirth');
  }
  if (!isValidDate(date_of_birth)) {
    return translate('mobile.invalidBirthdate');
  }
  return null;
}

function validateDutchPostalCode(
  postal_code: string,
  land: string,
  translate: Translate,
): string | null {
  if (!postal_code || (land !== 'NL' && land !== 'Nederland')) {
    return null;
  }
  const cleanPostalCode = postal_code.replace(/\s/g, '');
  if (!/^[0-9]{4}[A-Z]{2}$/.test(cleanPostalCode)) {
    return translate('mobile.invalidPostalCode');
  }
  return null;
}

function validateBookingForm(fields: FormFields, translate: Translate): Record<string, string> {
  const errors = validateRequiredFields(fields, translate);

  const birthdateError = validateBirthdate(fields.date_of_birth, translate);
  if (birthdateError) {
    errors.date_of_birth = birthdateError;
  }

  const postalCodeError = validateDutchPostalCode(fields.postal_code, fields.land, translate);
  if (postalCodeError) {
    errors.postal_code = postalCodeError;
  }

  if (!fields.termsAccepted) {
    errors.termsAccepted = translate('mobile.termsRequired');
  }
  if (!fields.paymentProvider) {
    errors.paymentProvider = translate('mobile.choosePayment');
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
  const translate = useTranslations('public.booking.tabs');
  const tabs: { key: Tab; label: string }[] = [
    { key: 'booking', label: translate('booking') },
    { key: 'info', label: translate('info') },
    { key: 'faq', label: translate('faq') },
  ];

  return (
    <div className="border-b border-gray-200 px-4">
      <nav className="flex gap-6" aria-label={translate('label')}>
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
  const translate = useTranslations('public.booking.mobile');
  return (
    <div className="px-4 py-6">
      {longInfo ? (
        <div
          className="prose prose-sm max-w-none"
          dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(longInfo) }}
        />
      ) : (
        <p className="text-gray-500">{translate('noTripInfo')}</p>
      )}
    </div>
  );
}

function FaqTab({ faq }: { faq: unknown }) {
  const translate = useTranslations('public.booking.faq');
  const items = Array.isArray(faq) ? (faq as FaqItemData[]) : [];

  if (items.length === 0) {
    return (
      <div className="px-4 py-6">
        <p className="text-gray-500">{translate('empty')}</p>
      </div>
    );
  }

  return (
    <div className="px-4 py-6">
      <div className="space-y-4">
        {items.map((item, index) => (
          <div key={index} className="border-b border-gray-200 pb-4">
            <h3 className="mb-2 font-bold text-gray-900">
              {item.question || item.vraag || translate('questionFallback', { number: index + 1 })}
            </h3>
            <div
              className="prose prose-sm max-w-none text-sm text-gray-600"
              dangerouslySetInnerHTML={{
                __html: DOMPurify.sanitize(item.answer || item.antwoord || translate('noAnswer')),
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
  personTypes: PersonTypeConfig[];
  depositEnabled: boolean;
  depositPercentage: number;
  paymentRegulation: string;
  paymentProvider: string;
  totalTravelers: number;
  discountCodeId: string | null;
  discountAmount: number;
  priceConfirmation: PriceConfirmation | null;
}

// The amounts the server recomputes and compares against (see
// booking-create-service): gross of any discount code, which the RPC
// subtracts itself.
function buildCalculatedAmounts(params: BuildBookingDataParams) {
  const priced = calculateBookingPrices({
    selectedRooms: params.selectedRooms,
    selectedExtras: params.selectedExtras,
    roomtypes: params.roomtypes,
    extras: params.extras,
    travelers: params.travelers,
    personTypes: params.personTypes,
  });
  return {
    total_amount: priced.total,
    rooms_amount: priced.roomsAmount,
    extras_amount: priced.extrasAmount,
    persons_amount: priced.personsAmount,
    persons_discount_amount: priced.personsDiscountAmount,
    deposit_amount:
      params.depositEnabled && params.depositPercentage
        ? priced.total * (params.depositPercentage / 100)
        : null,
  };
}

function pageTotalsInCents(params: BuildBookingDataParams) {
  const totalAmount = buildCalculatedAmounts(params).total_amount;
  return {
    withDiscountCents: toTotalCents(totalAmount, params.discountAmount),
    withoutDiscountCents: toTotalCents(totalAmount, 0),
  };
}

function buildBookingData(params: BuildBookingDataParams) {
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
    calculated_amounts: buildCalculatedAmounts(params),
    payment_method: params.paymentRegulation,
    payment_provider: params.paymentProvider,
    pilgrims_count: params.totalTravelers,
    discount_code_id: params.discountCodeId || null,
    expected_total_cents: expectedTotalCentsFor(
      params.priceConfirmation,
      pageTotalsInCents(params).withDiscountCents,
    ),
  };
}

// The texts the submit flow shows itself (not the ones the server answers).
function flowMessagesOf(translate: Translate) {
  return {
    bookingFailed: translate('flow.bookingFailed'),
    checkoutFailed: translate('flow.checkoutFailed'),
    createFailed: translate('priceConfirmation.createFailed'),
    unexpected: translate('mobile.unexpectedError'),
    checkoutInitFailed: translate('mobile.checkoutInitFailed'),
    noPaymentUrl: translate('mobile.noPaymentUrl'),
  };
}

type FlowMessages = ReturnType<typeof flowMessagesOf>;

async function createBooking(
  bookingData: ReturnType<typeof buildBookingData>,
  idempotencyKey: string,
  messages: FlowMessages,
) {
  const response = await fetch('/api/booking/create', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
    body: JSON.stringify(bookingData),
  });

  if (!response.ok) {
    throw await readBookingCreateRefusal(response, messages.createFailed);
  }

  const { booking } = await requireJsonBody<{ booking: { id: string } }>(
    response,
    messages.bookingFailed,
  );
  return booking.id;
}

// A retry after a failed checkout pays for the booking it left behind as
// long as the form values are unchanged (G28 F-12).
async function createOrRetryPendingBooking(
  pendingBooking: React.MutableRefObject<PendingBooking | null>,
  bookingData: ReturnType<typeof buildBookingData>,
  messages: FlowMessages,
): Promise<string> {
  const bookingId = await createOrReuseBooking({
    pendingRef: pendingBooking,
    payload: bookingData,
    createBooking: (data, idempotencyKey) => createBooking(data, idempotencyKey, messages),
  });
  if (bookingData.trip_id) {
    rememberCheckoutPage(bookingId, bookingData.trip_id, {
      href: window.location.href,
      title: document.title,
    });
  }
  return bookingId;
}

const HTTP_SERVER_ERROR = 500;

// A fetch that never reached the server throws a TypeError with an English
// browser message; show the page's own copy for that instead.
function describeSubmitError(error: unknown, unexpectedMessage: string): string {
  if (error instanceof Error && !(error instanceof TypeError)) {
    return error.message;
  }
  return unexpectedMessage;
}

async function submitBookingAndRedirect(config: {
  bookingData: ReturnType<typeof buildBookingData>;
  pendingBooking: React.MutableRefObject<PendingBooking | null>;
  paymentProvider: string;
  paymentRegulation: string;
  router: ReturnType<typeof useRouter>;
  orgSlug?: string;
  messages: FlowMessages;
}) {
  const { messages } = config;
  const bookingId = await createOrRetryPendingBooking(
    config.pendingBooking,
    config.bookingData,
    messages,
  );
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

  if (checkoutResponse.status >= HTTP_SERVER_ERROR) {
    throw new Error(messages.checkoutFailed);
  }
  if (!checkoutResponse.ok) {
    const errorData = (await readJsonBody(checkoutResponse)) as { error?: string } | null;
    throw new Error(errorData?.error || messages.checkoutInitFailed);
  }

  const { url } = await requireJsonBody<{ url?: string }>(
    checkoutResponse,
    messages.checkoutFailed,
  );
  if (url) {
    window.location.href = url;
  } else {
    throw new Error(messages.noPaymentUrl);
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
  const [submitError, setSubmitError] = useState<string | null>(null);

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
    submitError,
    setSubmitError,
  };
}

function useSelectionState() {
  const [travelers, setTravelers] = useState<Record<string, number>>({});
  const [selectedRooms, setSelectedRooms] = useState<Record<string, number>>({});
  const [selectedExtras, setSelectedExtras] = useState<Record<string, number>>({});
  const [paymentRegulation, setPaymentRegulation] = useState<'full' | 'deposit'>('full');
  const [discountCodeId, setDiscountCodeId] = useState<string | null>(null);
  const [discountAmount, setDiscountAmount] = useState<number>(0);
  const [priceConfirmation, setPriceConfirmation] = useState<PriceConfirmation | null>(null);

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
    priceConfirmation,
    setPriceConfirmation,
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
        persons={countExtraPersons(props.travelers, props.personTypes)}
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

function useBookingInitialization(personTypes: PersonTypeConfig[], bookingStep: 1 | 2) {
  const form = useFormFields();
  const selection = useSelectionState();
  const hasTrackedFormInteractionRef = useRef(false);

  const { setTravelers } = selection;
  useEffect(() => {
    setTravelers(buildTravelersState(personTypes));
  }, [personTypes, setTravelers]);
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
    ...buildTripEventValues({
      startDate: props.trip.start_date,
      roomtypes: props.roomtypes,
      texts: props.texts,
    }),
    // DesktopBookingView's TabNavigation tree is always mounted alongside
    // this one (CSS-only hidden/block split) and already mirrors view_page —
    // firing it here too would double-count view_item per page load.
    mirrorPageView: false,
  };
}

function useMobileSubmitHandler(input: {
  props: DesktopBookingViewProps;
  form: ReturnType<typeof useFormFields>;
  selection: ReturnType<typeof useSelectionState>;
  computed: ReturnType<typeof useMobileBookingComputed>;
  trackEvent: ReturnType<typeof useBookingAnalytics>['trackEvent'];
  router: ReturnType<typeof useRouter>;
}) {
  const { props } = input;
  return useBookingSubmitHandler({
    form: input.form,
    selection: input.selection,
    computed: input.computed,
    handlers: { trackEvent: input.trackEvent, router: input.router },
    tripId: props.tripId,
    organizationId: props.organizationId,
    roomtypes: props.roomtypes,
    extras: props.extras,
    personTypes: props.personTypes,
    depositEnabled: props.depositEnabled,
    depositPercentage: props.depositPercentage ?? 0,
  });
}

function useTabAndStep() {
  const [activeTab, setActiveTab] = useState<Tab>('booking');
  const [bookingStep, setBookingStep] = useState<1 | 2>(1);
  return { activeTab, setActiveTab, bookingStep, setBookingStep };
}

function useMobileBookingState(props: DesktopBookingViewProps) {
  const { trip, personTypes, roomtypes, tripId } = props;
  const router = useRouter();
  const tabState = useTabAndStep();
  const { bookingStep, setBookingStep } = tabState;
  const { form, selection, hasTrackedFormInteractionRef } = useBookingInitialization(
    personTypes,
    bookingStep,
  );
  const { trackEvent } = useBookingAnalytics(
    tripId || '',
    buildMobileGaConfig({ selection, props }),
  );

  const { extras } = props;
  const handlerInput = { form, selection, roomtypes, personTypes, extras, trackEvent, tripId };
  const handlers = useMobileBookingHandlers(handlerInput);
  const computed = useMobileBookingComputed({ form, selection, trip, personTypes });
  const handleSubmit = useMobileSubmitHandler({
    props,
    form,
    selection,
    computed,
    trackEvent,
    router,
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
    ...tabState,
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

// A booking needs at least one traveler that occupies a room place; the
// others (a baby, a child without a bed) travel on someone else's place.
function leavesNoRoomPerson(params: {
  travelers: Record<string, number>;
  personTypes: PersonTypeConfig[];
  name: string;
  newValue: number;
}): boolean {
  const { travelers, personTypes, name, newValue } = params;
  if (countRoomPersons(travelers, personTypes) === 0) {
    return false;
  }
  return countRoomPersons({ ...travelers, [name]: newValue }, personTypes) === 0;
}

function handleTravelerUpdate(params: {
  translate: Translate;
  selection: ReturnType<typeof useSelectionState>;
  personTypes: PersonTypeConfig[];
  extras: DesktopBookingViewProps['extras'];
  trackEvent: ReturnType<typeof useBookingAnalytics>['trackEvent'];
  tripId: string | undefined;
  name: string;
  delta: number;
}) {
  const { translate, selection, personTypes, trackEvent, tripId, name, delta } = params;
  const current = selection.travelers[name] || 0;
  const newValue = current + delta;
  if (newValue < 0) {
    return;
  }
  if (leavesNoRoomPerson({ travelers: selection.travelers, personTypes, name, newValue })) {
    toast.error(translate('mobile.minOneRoomPerson'));
    return;
  }
  if (tripId && trackEvent) {
    if (newValue > 0 && current === 0) {
      void trackEvent('interaction_start', { source: 'persons', personType: name });
    }
    void trackEvent('interaction_persons', { delta, personType: name });
  }
  selection.setTravelers((prev) => ({ ...prev, [name]: newValue }));
  // Card #811: a selected hotel upgrade follows the persons with a bed, up and down.
  const persons = countExtraPersons({ ...selection.travelers, [name]: newValue }, personTypes);
  selection.setSelectedExtras((prev) =>
    syncExtraSelection(prev, extraLookup(params.extras), persons),
  );
}

function handleRoomUpdate(params: {
  translate: Translate;
  selection: ReturnType<typeof useSelectionState>;
  roomtypes: DesktopBookingViewProps['roomtypes'];
  personTypes: PersonTypeConfig[];
  roomTypeId: string;
  delta: number;
}) {
  const { translate, selection, roomtypes, personTypes, roomTypeId, delta } = params;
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
      const bookedPlaces = countBookedPlaces(selection.travelers, personTypes);
      const roomPersons = countRoomPersons(selection.travelers, personTypes);
      const currentTotal = Object.values(prev).reduce((sum, count) => sum + count, 0);
      if (currentTotal + delta > bookedPlaces) {
        toast.error(translate('mobile.maxPlaces', { places: bookedPlaces, persons: roomPersons }));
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
  personTypes: PersonTypeConfig[];
  extras: DesktopBookingViewProps['extras'];
  trackEvent: ReturnType<typeof useBookingAnalytics>['trackEvent'];
  tripId: string | undefined;
}) {
  const { form, selection, roomtypes, personTypes, extras, trackEvent, tripId } = config;
  const translate = useTranslations('public.booking');

  return {
    updateTraveler: (name: string, delta: number) =>
      handleTravelerUpdate({
        translate,
        selection,
        personTypes,
        extras,
        trackEvent,
        tripId,
        name,
        delta,
      }),
    updateRoom: (roomTypeId: string, delta: number) =>
      handleRoomUpdate({ translate, selection, roomtypes, personTypes, roomTypeId, delta }),
    updateExtra: (code: string, delta: number) => {
      selection.setSelectedExtras((prev) =>
        stepExtraSelection(prev, {
          key: code,
          delta,
          findExtra: extraLookup(extras),
          persons: countExtraPersons(selection.travelers, personTypes),
        }),
      );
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
  personTypes: PersonTypeConfig[];
}) {
  const { form, selection, trip, personTypes } = config;
  const personsList = activePersonTypes(personTypes);
  const totalTravelers = countRoomPersons(selection.travelers, personTypes);
  const totalBookedPlaces = countBookedPlaces(selection.travelers, personTypes);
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

  return { personsList, totalTravelers, totalBookedPlaces, totalSelectedSpots, days, isFormValid };
}

function validateFormFields(form: ReturnType<typeof useFormFields>, translate: Translate) {
  return validateBookingForm(
    {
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
    },
    translate,
  );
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
  personTypes: PersonTypeConfig[];
  depositEnabled: boolean;
  depositPercentage: number;
}) {
  const { form, selection, computed, handlers: handlersConfig } = config;
  // The [orgSlug] route param scopes the cash result page on the shared
  // booking hosts (see bookingResultPathFor).
  const { orgSlug } = useParams<{ orgSlug?: string }>();
  const pendingBooking = useRef<PendingBooking | null>(null);
  const translate = useTranslations('public.booking');
  const locale = toEnabledLocale(useLocale());

  return async (e: React.FormEvent) => {
    e.preventDefault();
    form.setSubmitError(null);
    form.setIsSubmitting(true);
    form.setValidationErrors({});

    const newErrors = validateFormFields(form, translate);

    if (Object.keys(newErrors).length > 0) {
      form.setValidationErrors(newErrors);
      form.setIsSubmitting(false);
      toast.error(translate('mobile.checkFields'));
      return;
    }

    void handlersConfig.trackEvent('purchase_attempt', { method: form.paymentProvider });
    const submission = {
      config,
      form,
      selection,
      computed,
      handlersConfig,
      orgSlug,
      texts: { translate, locale },
    };
    await processBookingSubmission({ ...submission, pendingBooking });
  };
}

function bookingParamsFromSubmission({
  config,
  form,
  selection,
  computed,
}: Parameters<typeof processBookingSubmission>[0]): BuildBookingDataParams {
  return {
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
    personTypes: config.personTypes,
    depositEnabled: config.depositEnabled,
    depositPercentage: config.depositPercentage,
    paymentRegulation: selection.paymentRegulation,
    paymentProvider: form.paymentProvider,
    totalTravelers: computed.totalTravelers,
    discountCodeId: selection.discountCodeId,
    discountAmount: selection.discountAmount,
    priceConfirmation: selection.priceConfirmation,
  };
}

// DISCOUNT_* / PRICE_CHANGED (card #297): drop the refused code, show the
// new total and wait for the explicit "Bevestigen en betalen" click.
function showSubmitFailure(params: Parameters<typeof processBookingSubmission>[0], error: unknown) {
  const { form, selection, texts } = params;
  const confirmation = priceConfirmationFor(
    error,
    pageTotalsInCents(bookingParamsFromSubmission(params)),
    texts,
  );
  selection.setPriceConfirmation(confirmation);
  if (confirmation?.removesDiscount) {
    selection.setDiscountCodeId(null);
    selection.setDiscountAmount(0);
  }
  form.setSubmitError(
    confirmation?.message ?? describeSubmitError(error, texts.translate('mobile.unexpectedError')),
  );
}

async function processBookingSubmission(params: {
  config: Parameters<typeof useBookingSubmitHandler>[0];
  form: ReturnType<typeof useFormFields>;
  selection: ReturnType<typeof useSelectionState>;
  computed: ReturnType<typeof useMobileBookingComputed>;
  handlersConfig: { router: ReturnType<typeof useRouter> };
  orgSlug?: string;
  pendingBooking: React.MutableRefObject<PendingBooking | null>;
  texts: { translate: Translate; locale: EnabledLocale };
}) {
  const { form, selection, handlersConfig, texts } = params;
  try {
    const bookingData = buildBookingData(bookingParamsFromSubmission(params));
    await submitBookingAndRedirect({
      bookingData,
      pendingBooking: params.pendingBooking,
      paymentProvider: form.paymentProvider,
      paymentRegulation: selection.paymentRegulation,
      router: handlersConfig.router,
      orgSlug: params.orgSlug,
      messages: flowMessagesOf(texts.translate),
    });
  } catch (error) {
    showSubmitFailure(params, error);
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
    personTypes: props.personTypes,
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
    totalBookedPlaces: computed.totalBookedPlaces,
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
        personTypes={props.personTypes}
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
        priceConfirmation: selection.priceConfirmation,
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
