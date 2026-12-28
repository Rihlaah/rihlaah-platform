'use client';

import { useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';

import { toast } from 'sonner';

import { rememberCheckoutPage } from '@/lib/analytics/checkout-page';
import {
  countExtraPersons,
  stepExtraSelection,
  syncExtraSelection,
} from '@/lib/booking-extras/extra-limits';
import { toEnabledLocale } from '@/lib/i18n/locale-registry';
import {
  calculateBookingPrice,
  countBookedPlaces,
  countRoomPersons,
} from '@/lib/services/booking/pricing';
import {
  activePersonTypes,
  DEFAULT_PERSON_TYPES,
  type PersonTypeConfig,
} from '@/lib/types/person-type';
import { bookingResultPathFor } from '@/lib/utils/booking-domain-utils';
import {
  expectedTotalCentsFor,
  type PriceConfirmation,
  priceConfirmationFor,
  readBookingCreateRefusal,
  toTotalCents,
} from '@/lib/utils/booking-price-confirmation';
import { createOrReuseBooking, type PendingBooking } from '@/lib/utils/pending-booking-reuse';
import { resolveCountryCode, toE164OrOriginal } from '@/lib/utils/phone';
import { readJsonBody, requireJsonBody } from '@/lib/utils/read-json-response';
import { ErrorToast } from '@/components/ui/ErrorToast';
import { type EventType } from '@/hooks/useBookingAnalytics';

import {
  buildExtraLines,
  buildRoomLines,
  type ExtraItem,
  extraLookup,
  findExtraByKey,
  type RoomTypeItem,
} from './bookingPriceUtils';
import { normalizePostalCode, validateBookingForm, validatePostalCode } from './bookingValidation';

import type { useRouter } from 'next/navigation';

export type Tab = 'booking' | 'info' | 'faq';

export function resolveGender(aanhef: string): string | null {
  if (aanhef === 'heer') {
    return 'male';
  }
  if (aanhef === 'mevrouw') {
    return 'female';
  }
  return null;
}

/** One zero counter per active person type, in configured order. */
export function buildTravelersState(personTypes: PersonTypeConfig[]): Record<string, number> {
  const initial: Record<string, number> = {};
  activePersonTypes(personTypes).forEach((personType) => {
    initial[personType.name] = 0;
  });
  return initial;
}

function useBookingSelectionState() {
  const [travelers, setTravelers] = useState<Record<string, number>>({});
  const [selectedRooms, setSelectedRooms] = useState<Record<string, number>>({});
  const [selectedExtras, setSelectedExtras] = useState<Record<string, number>>({});
  return {
    travelers,
    setTravelers,
    selectedRooms,
    setSelectedRooms,
    selectedExtras,
    setSelectedExtras,
  };
}

function useBookingPersonalInfoState() {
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
  };
}

function useBookingPaymentState() {
  const [paymentProvider, setPaymentProvider] = useState<string>('');
  const [paymentRegulation, setPaymentRegulation] = useState<'full' | 'deposit'>('full');
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [isBooking, setIsBooking] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [discountCodeId, setDiscountCodeId] = useState<string | null>(null);
  const [discountAmount, setDiscountAmount] = useState<number>(0);
  const [priceConfirmation, setPriceConfirmation] = useState<PriceConfirmation | null>(null);
  return {
    paymentProvider,
    setPaymentProvider,
    paymentRegulation,
    setPaymentRegulation,
    termsAccepted,
    setTermsAccepted,
    isBooking,
    setIsBooking,
    bookingError,
    setBookingError,
    discountCodeId,
    setDiscountCodeId,
    discountAmount,
    setDiscountAmount,
    priceConfirmation,
    setPriceConfirmation,
  };
}

function useTravelersInitEffect(
  personTypes: PersonTypeConfig[] | undefined,
  setTravelers: (value: Record<string, number>) => void,
) {
  useEffect(() => {
    setTravelers(buildTravelersState(personTypes?.length ? personTypes : DEFAULT_PERSON_TYPES));
  }, [personTypes, setTravelers]);
}

function usePostalCodeValidationEffect(
  postal_code: string,
  land: string,
  setValidationErrors: React.Dispatch<React.SetStateAction<Record<string, string>>>,
) {
  const translate = useTranslations('public.booking');
  useEffect(() => {
    if (!postal_code.trim() || !land.trim()) {
      return;
    }
    const postalCodeError = validatePostalCode(postal_code, land, translate);
    if (postalCodeError) {
      setValidationErrors((prev) => ({ ...prev, postal_code: postalCodeError }));
    } else {
      setValidationErrors((prev) => {
        const newErrors = { ...prev };
        delete newErrors.postal_code;
        return newErrors;
      });
    }
  }, [land, postal_code, setValidationErrors, translate]);
}

export function useBookingFormState({ personTypes }: { personTypes?: PersonTypeConfig[] }) {
  const selection = useBookingSelectionState();
  const personalInfo = useBookingPersonalInfoState();
  const payment = useBookingPaymentState();
  const [bookingStep, setBookingStep] = useState<1 | 2>(1);
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});
  const [activeTab, setActiveTab] = useState<Tab>('booking');
  const hasTrackedFormInteraction = useRef(false);

  useEffect(() => {
    if (bookingStep === 2) {
      hasTrackedFormInteraction.current = false;
    }
  }, [bookingStep]);

  useTravelersInitEffect(personTypes, selection.setTravelers);
  usePostalCodeValidationEffect(personalInfo.postal_code, personalInfo.land, setValidationErrors);

  return {
    ...selection,
    ...personalInfo,
    ...payment,
    bookingStep,
    setBookingStep,
    validationErrors,
    setValidationErrors,
    activeTab,
    setActiveTab,
    hasTrackedFormInteraction,
  };
}

export function getTotalSelectedSpots(selectedRooms: Record<string, number>) {
  return Object.values(selectedRooms).reduce((sum, count) => sum + count, 0);
}

function updateStateMap(
  setter: React.Dispatch<React.SetStateAction<Record<string, number>>>,
  key: string,
  delta: number,
) {
  setter((prev) => {
    const current = prev[key] || 0;
    return { ...prev, [key]: Math.max(0, current + delta) };
  });
}

function prepareRoomSelection(selectedRooms: Record<string, number>, roomtypes: RoomTypeItem[]) {
  return Object.entries(selectedRooms)
    .filter(([_, count]) => count > 0)
    .map(([id, count]) => {
      const room = roomtypes.find((rt) => rt.id === id);
      return {
        room_type_count_id: id,
        room_type: room?.room_type || '',
        room_type_label: room?.room_type || '',
        quantity: count,
      };
    });
}

function prepareExtrasSelection(selectedExtras: Record<string, number>, extras: ExtraItem[]) {
  return Object.entries(selectedExtras)
    .filter(([_, count]) => count > 0)
    .map(([key, count]) => {
      const extra = findExtraByKey(key, extras);
      if (!extra) {
        return null;
      }
      return {
        extra_code: extra.code || extra.id || extra.name,
        extra_name: extra.name || '',
        quantity: count,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);
}

export function prepareMainBooker(info: {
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
}) {
  return {
    ...info,
    postal_code: normalizePostalCode(info.postal_code),
    phone: toE164OrOriginal(info.phone, resolveCountryCode(info.land)),
    gender: resolveGender(info.aanhef),
  };
}

const HTTP_SERVER_ERROR = 500;

// A fetch that never reached the server throws a TypeError with an English
// browser message; show the page's own copy for that instead.
function describeSubmitError(error: unknown, bookingFailedMessage: string): string {
  if (error instanceof Error && !(error instanceof TypeError)) {
    return error.message;
  }
  return bookingFailedMessage;
}

// eslint-disable-next-line max-lines-per-function -- orchestration hook with many dependencies
export function useBookingHandlers(deps: {
  travelers: Record<string, number>;
  setTravelers: React.Dispatch<React.SetStateAction<Record<string, number>>>;
  selectedRooms: Record<string, number>;
  setSelectedRooms: React.Dispatch<React.SetStateAction<Record<string, number>>>;
  selectedExtras: Record<string, number>;
  setSelectedExtras: React.Dispatch<React.SetStateAction<Record<string, number>>>;
  setIsBooking: (value: boolean) => void;
  setBookingError: (value: string | null) => void;
  setPostalCode: (value: string) => void;
  setValidationErrors: React.Dispatch<React.SetStateAction<Record<string, string>>>;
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
  termsAccepted: boolean;
  paymentProvider: string;
  paymentRegulation: 'full' | 'deposit';
  tripId?: string;
  organizationId?: string;
  depositEnabled: boolean;
  depositPercentage: number | null;
  discountCodeId: string | null;
  discountAmount: number;
  setDiscountCodeId: (id: string | null) => void;
  setDiscountAmount: (amount: number) => void;
  priceConfirmation: PriceConfirmation | null;
  setPriceConfirmation: (value: PriceConfirmation | null) => void;
  roomtypes: RoomTypeItem[];
  extras: ExtraItem[];
  personTypes: PersonTypeConfig[];
  trackEvent: (event: EventType, data?: Record<string, unknown>) => Promise<void>;
  router: ReturnType<typeof useRouter>;
  // The [orgSlug] route param; scopes the cash result page on the shared
  // booking hosts (see bookingResultPathFor).
  orgSlug?: string;
}) {
  // The booking a failed checkout left behind (G28 F-12): a retry with the
  // same form values pays for it instead of creating another one.
  const pendingBookingRef = useRef<PendingBooking | null>(null);
  const translate = useTranslations('public.booking');
  const locale = toEnabledLocale(useLocale());

  function updateTraveler(name: string, delta: number) {
    const current = deps.travelers[name] || 0;
    const newValue = Math.max(0, current + delta);
    if (deps.tripId && newValue > 0 && current === 0) {
      deps.trackEvent('interaction_start', { source: 'persons', personType: name }).catch(() => {});
    }
    updateStateMap(deps.setTravelers, name, delta);
    syncExtrasToPersons({ ...deps.travelers, [name]: newValue });
  }

  // Card #795: removing a person also removes the extras that person could not have.
  // Card #811: a selected hotel upgrade follows the persons with a bed, up and down.
  function syncExtrasToPersons(travelers: Record<string, number>) {
    deps.setSelectedExtras((selected) =>
      syncExtraSelection(
        selected,
        extraLookup(deps.extras),
        countExtraPersons(travelers, deps.personTypes),
      ),
    );
  }

  function updateRoom(roomId: string, delta: number) {
    updateStateMap(deps.setSelectedRooms, roomId, delta);
  }

  function updateExtra(code: string, delta: number) {
    deps.setSelectedExtras((selected) =>
      stepExtraSelection(selected, {
        key: code,
        delta,
        findExtra: extraLookup(deps.extras),
        persons: countExtraPersons(deps.travelers, deps.personTypes),
      }),
    );
  }

  function handleRoomChange(roomId: string, delta: number) {
    if (delta < 0) {
      updateRoom(roomId, delta);
      return;
    }
    const roomPersons = countRoomPersons(deps.travelers, deps.personTypes);
    const bookedPlaces = countBookedPlaces(deps.travelers, deps.personTypes);
    const assignedSpots = getTotalSelectedSpots(deps.selectedRooms);

    if (roomPersons === 0) {
      toast.custom(() => <ErrorToast message={translate('flow.selectPersonsFirst')} />, {
        duration: 4000,
      });
      return;
    }
    if (assignedSpots + 1 > bookedPlaces) {
      toast.custom(() => <ErrorToast message={translate('flow.personsMismatch')} />, {
        duration: 4000,
      });
      return;
    }
    updateRoom(roomId, delta);
    if (delta > 0 && deps.tripId && (deps.selectedRooms[roomId] || 0) === 0) {
      deps.trackEvent('interaction_start', { source: 'rooms', roomId }).catch(() => {});
    }
  }

  function validateForm(): boolean {
    const normalizedPostalCode = normalizePostalCode(deps.postal_code);
    if (normalizedPostalCode !== deps.postal_code) {
      deps.setPostalCode(normalizedPostalCode);
    }
    const errors = validateBookingForm(
      {
        aanhef: deps.aanhef,
        first_name: deps.first_name,
        last_name: deps.last_name,
        address: deps.address,
        postal_code: normalizedPostalCode,
        city: deps.city,
        land: deps.land,
        date_of_birth: deps.date_of_birth,
        phone: deps.phone,
        emailadres: deps.emailadres,
        termsAccepted: deps.termsAccepted,
      },
      translate,
    );
    deps.setValidationErrors(errors);
    if (Object.keys(errors).length > 0) {
      toast.custom(() => <ErrorToast message={Object.values(errors)[0]} />, { duration: 4000 });
      return false;
    }
    return true;
  }

  function validateBeforeSubmit(): boolean {
    if (!validateForm() || !deps.termsAccepted) {
      return false;
    }
    if (!deps.paymentProvider) {
      toast.custom(() => <ErrorToast message={translate('flow.selectPaymentMethod')} />, {
        duration: 4000,
      });
      return false;
    }
    if (!deps.tripId || !deps.organizationId) {
      toast.custom(() => <ErrorToast message={translate('flow.dataMissing')} />, {
        duration: 4000,
      });
      return false;
    }
    return true;
  }

  function buildCalculatedAmounts() {
    const priced = calculateBookingPrice({
      roomLines: buildRoomLines(deps.selectedRooms, deps.roomtypes),
      extraLines: buildExtraLines(deps.selectedExtras, deps.extras),
      travelers: deps.travelers,
      personTypes: deps.personTypes,
      depositEnabled: deps.depositEnabled,
      depositPercentage: deps.depositPercentage ?? 0,
    });
    return {
      total_amount: priced.totalAmount,
      rooms_amount: priced.roomsAmount,
      extras_amount: priced.extrasAmount,
      persons_amount: priced.personsAmount,
      persons_discount_amount: priced.personsDiscountAmount,
      deposit_amount: deps.depositEnabled && deps.depositPercentage ? priced.depositAmount : null,
    };
  }

  function pageTotalsInCents() {
    const totalAmount = buildCalculatedAmounts().total_amount;
    return {
      withDiscountCents: toTotalCents(totalAmount, deps.discountAmount),
      withoutDiscountCents: toTotalCents(totalAmount, 0),
    };
  }

  function buildBookingPayload() {
    const mainBooker = prepareMainBooker({
      aanhef: deps.aanhef,
      first_name: deps.first_name,
      last_name: deps.last_name,
      address: deps.address,
      postal_code: deps.postal_code,
      city: deps.city,
      land: deps.land,
      date_of_birth: deps.date_of_birth,
      phone: deps.phone,
      emailadres: deps.emailadres,
    });
    return {
      trip_id: deps.tripId,
      organization_id: deps.organizationId,
      main_booker: mainBooker,
      travelers: deps.travelers,
      room_selection: prepareRoomSelection(deps.selectedRooms, deps.roomtypes),
      extras_selection: prepareExtrasSelection(deps.selectedExtras, deps.extras),
      calculated_amounts: buildCalculatedAmounts(),
      payment_method: deps.paymentRegulation,
      payment_provider: deps.paymentProvider,
      pilgrims_count: countRoomPersons(deps.travelers, deps.personTypes),
      discount_code_id: deps.discountCodeId,
      expected_total_cents: expectedTotalCentsFor(
        deps.priceConfirmation,
        pageTotalsInCents().withDiscountCents,
      ),
    };
  }

  async function createBooking(
    bookingData: ReturnType<typeof buildBookingPayload>,
    idempotencyKey: string,
  ) {
    const resp = await fetch('/api/booking/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify(bookingData),
    });
    if (!resp.ok) {
      throw await readBookingCreateRefusal(resp, translate('priceConfirmation.createFailed'));
    }
    const { booking } = await requireJsonBody<{ booking: { id: string } }>(
      resp,
      translate('flow.bookingFailed'),
    );
    return booking.id;
  }

  async function createOrRetryPendingBooking(): Promise<string> {
    return createOrReuseBooking({
      pendingRef: pendingBookingRef,
      payload: buildBookingPayload(),
      createBooking,
    });
  }

  async function redirectToCheckout(bookingId: string) {
    const resp = await fetch(`/api/booking/${bookingId}/checkout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ payment_method: deps.paymentRegulation }),
    });
    if (resp.status >= HTTP_SERVER_ERROR) {
      throw new Error(translate('flow.checkoutFailed'));
    }
    if (!resp.ok) {
      const err = (await readJsonBody(resp)) as { error?: string } | null;
      throw new Error(err?.error || translate('flow.checkoutInitFailed'));
    }
    const { url } = await requireJsonBody<{ url?: string }>(resp, translate('flow.checkoutFailed'));
    if (!url) {
      throw new Error(translate('flow.noCheckoutUrl'));
    }
    window.location.href = url;
  }

  async function submitBooking() {
    if (!validateBeforeSubmit()) {
      return;
    }
    deps.setBookingError(null);
    deps.setIsBooking(true);
    deps.trackEvent('purchase_attempt', { method: deps.paymentProvider }).catch(() => {});
    try {
      const bookingId = await createOrRetryPendingBooking();
      if (deps.tripId) {
        rememberCheckoutPage(bookingId, deps.tripId, {
          href: window.location.href,
          title: document.title,
        });
      }
      const isCash =
        deps.paymentProvider === 'cash' || deps.paymentProvider === 'Contant betalen op kantoor';
      if (isCash) {
        const successPath = bookingResultPathFor({
          host: window.location.hostname,
          orgSlug: deps.orgSlug,
          page: 'success',
        });
        deps.router.push(`${successPath}?booking_id=${bookingId}&method=cash`);
        return;
      }
      await redirectToCheckout(bookingId);
    } catch (error: unknown) {
      showSubmitFailure(error);
      deps.setIsBooking(false);
    }
  }

  // DISCOUNT_* / PRICE_CHANGED (card #297): drop the refused code, show the
  // new total and wait for the explicit "Bevestigen en betalen" click.
  function showSubmitFailure(error: unknown) {
    const confirmation = priceConfirmationFor(error, pageTotalsInCents(), {
      locale,
      translate,
    });
    deps.setPriceConfirmation(confirmation);
    if (confirmation?.removesDiscount) {
      deps.setDiscountCodeId(null);
      deps.setDiscountAmount(0);
    }
    deps.setBookingError(
      confirmation?.message ?? describeSubmitError(error, translate('flow.bookingFailed')),
    );
  }

  return {
    updateTraveler,
    updateExtra,
    handleRoomChange,
    submitBooking,
    getRoomPersonCount: () => countRoomPersons(deps.travelers, deps.personTypes),
    getBookedPlaceCount: () => countBookedPlaces(deps.travelers, deps.personTypes),
    getTotalSelectedSpots: () => getTotalSelectedSpots(deps.selectedRooms),
  };
}
