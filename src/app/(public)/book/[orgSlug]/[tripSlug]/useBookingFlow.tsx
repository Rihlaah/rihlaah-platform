'use client';

import { useEffect, useRef, useState } from 'react';

import { toast } from 'sonner';

import { bookingResultPathFor } from '@/lib/utils/booking-domain-utils';
import { ErrorToast } from '@/components/ui/ErrorToast';
import { type EventType } from '@/hooks/useBookingAnalytics';

import {
  calculateBookingPrices,
  calculateExtrasTotal,
  calculateRoomsTotal,
  type ExtraItem,
  findExtraByKey,
  type RoomTypeItem,
} from './bookingPriceUtils';
import { normalizePostalCode, validateBookingForm, validatePostalCode } from './bookingValidation';

import type { useRouter } from 'next/navigation';

export type Tab = 'booking' | 'info' | 'faq';

export interface PersonConfig {
  name: string;
  active?: boolean;
  sortOrder?: number;
  order?: number;
}

export function resolveGender(aanhef: string): string | null {
  if (aanhef === 'heer') {
    return 'male';
  }
  if (aanhef === 'mevrouw') {
    return 'female';
  }
  return null;
}

export function parseTravelersFromConfig(
  personsConfig: PersonConfig[] | string | null | undefined,
): Record<string, number> | null {
  if (!personsConfig) {
    return null;
  }

  let parsed: unknown = personsConfig;
  if (typeof personsConfig === 'string') {
    try {
      parsed = JSON.parse(personsConfig);
    } catch {
      return null;
    }
  }

  if (!Array.isArray(parsed)) {
    return null;
  }

  const filtered = (parsed as PersonConfig[])
    .filter((person) => person.active !== false)
    .sort((personA, personB) => {
      const orderA = personA.sortOrder ?? personA.order ?? 999;
      const orderB = personB.sortOrder ?? personB.order ?? 999;
      return orderA - orderB;
    });

  const initial: Record<string, number> = {};
  filtered.forEach((person) => {
    initial[person.name] = 0;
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
  const [discountCodeId, setDiscountCodeId] = useState<string | null>(null);
  const [discountAmount, setDiscountAmount] = useState<number>(0);
  return {
    paymentProvider,
    setPaymentProvider,
    paymentRegulation,
    setPaymentRegulation,
    termsAccepted,
    setTermsAccepted,
    isBooking,
    setIsBooking,
    discountCodeId,
    setDiscountCodeId,
    discountAmount,
    setDiscountAmount,
  };
}

function useTravelersInitEffect(
  personsConfig: PersonConfig[] | string | null | undefined,
  setTravelers: (value: Record<string, number>) => void,
) {
  useEffect(() => {
    const parsed = parseTravelersFromConfig(personsConfig);
    if (parsed) {
      setTravelers(parsed);
      return;
    }
    if (!personsConfig) {
      setTravelers({ Volwassenen: 0, Kinderen: 0, "Baby's": 0 });
    }
  }, [personsConfig, setTravelers]);
}

function usePostalCodeValidationEffect(
  postal_code: string,
  land: string,
  setValidationErrors: React.Dispatch<React.SetStateAction<Record<string, string>>>,
) {
  useEffect(() => {
    if (!postal_code.trim() || !land.trim()) {
      return;
    }
    const postalCodeError = validatePostalCode(postal_code, land);
    if (postalCodeError) {
      setValidationErrors((prev) => ({ ...prev, postal_code: postalCodeError }));
    } else {
      setValidationErrors((prev) => {
        const newErrors = { ...prev };
        delete newErrors.postal_code;
        return newErrors;
      });
    }
  }, [land, postal_code, setValidationErrors]);
}

export function useBookingFormState({
  personsConfig,
}: {
  personsConfig?: PersonConfig[] | string | null;
}) {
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

  useTravelersInitEffect(personsConfig, selection.setTravelers);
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

export function getTotalTravelers(travelers: Record<string, number>) {
  return Object.entries(travelers).reduce((acc, [key, count]) => {
    return key.toLowerCase().includes('baby') ? acc : acc + count;
  }, 0);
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

function prepareMainBooker(info: {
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
  return { ...info, gender: resolveGender(info.aanhef) };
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
  roomtypes: RoomTypeItem[];
  extras: ExtraItem[];
  trackEvent: (event: EventType, data?: Record<string, unknown>) => Promise<void>;
  router: ReturnType<typeof useRouter>;
  // The [orgSlug] route param; scopes the cash result page on the shared
  // booking hosts (see bookingResultPathFor).
  orgSlug?: string;
}) {
  function updateTraveler(name: string, delta: number) {
    const current = deps.travelers[name] || 0;
    const newValue = Math.max(0, current + delta);
    if (deps.tripId && newValue > 0 && current === 0) {
      deps.trackEvent('interaction_start', { source: 'persons', personType: name }).catch(() => {});
    }
    updateStateMap(deps.setTravelers, name, delta);
  }

  function updateRoom(roomId: string, delta: number) {
    updateStateMap(deps.setSelectedRooms, roomId, delta);
  }

  function updateExtra(code: string, delta: number) {
    updateStateMap(deps.setSelectedExtras, code, delta);
  }

  function handleRoomChange(roomId: string, delta: number) {
    if (delta < 0) {
      updateRoom(roomId, delta);
      return;
    }
    const totalTravelers = getTotalTravelers(deps.travelers);
    const assignedSpots = getTotalSelectedSpots(deps.selectedRooms);

    if (totalTravelers === 0) {
      toast.custom(
        () => <ErrorToast message="Selecteer eerst het aantal personen waarvoor u wilt boeken." />,
        { duration: 4000 },
      );
      return;
    }
    if (assignedSpots + 1 > totalTravelers) {
      toast.custom(
        () => (
          <ErrorToast message="Aantal personen komt niet overeen met uw keuze. Pas eerst het aantal personen aan." />
        ),
        { duration: 4000 },
      );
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
    const errors = validateBookingForm({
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
    });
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
      toast.custom(() => <ErrorToast message="Selecteer een betaalwijze" />, { duration: 4000 });
      return false;
    }
    if (!deps.tripId || !deps.organizationId) {
      toast.custom(() => <ErrorToast message="Boeking mislukt: Data ontbreekt" />, {
        duration: 4000,
      });
      return false;
    }
    return true;
  }

  function buildBookingPayload(total: number) {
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
      calculated_amounts: {
        total_amount: total,
        rooms_amount: calculateRoomsTotal(deps.selectedRooms, deps.roomtypes),
        extras_amount: calculateExtrasTotal(deps.selectedExtras, deps.extras),
        deposit_amount:
          deps.depositEnabled && deps.depositPercentage
            ? total * (deps.depositPercentage / 100)
            : null,
      },
      payment_method: deps.paymentRegulation,
      payment_provider: deps.paymentProvider,
      pilgrims_count: getTotalTravelers(deps.travelers),
      discount_code_id: deps.discountCodeId,
      discount_amount: deps.discountAmount || 0,
    };
  }

  async function createBooking() {
    const { total } = calculateBookingPrices({
      selectedRooms: deps.selectedRooms,
      selectedExtras: deps.selectedExtras,
      roomtypes: deps.roomtypes,
      extras: deps.extras,
    });
    const bookingData = buildBookingPayload(total);
    const resp = await fetch('/api/booking/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(bookingData),
    });
    if (!resp.ok) {
      const err = await resp.json().catch(() => ({ error: 'Unknown error' }));
      throw new Error(err.error || 'Fout bij aanmaken van boeking');
    }
    const { booking } = await resp.json();
    return booking.id as string;
  }

  async function redirectToCheckout(bookingId: string) {
    const resp = await fetch(`/api/booking/${bookingId}/checkout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ payment_method: deps.paymentRegulation }),
    });
    if (!resp.ok) {
      const err = await resp.json().catch(() => ({ error: 'Unknown error' }));
      throw new Error(err.error || 'Fout bij initiëren van checkout');
    }
    const { url } = await resp.json();
    if (!url) {
      throw new Error('Geen checkout URL ontvangen');
    }
    window.location.href = url;
  }

  async function submitBooking() {
    if (!validateBeforeSubmit()) {
      return;
    }
    deps.setIsBooking(true);
    deps.trackEvent('purchase_attempt').catch(() => {});
    try {
      const bookingId = await createBooking();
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
      const message =
        error instanceof Error ? error.message : 'Er is een fout opgetreden bij het boeken';
      toast.custom(() => <ErrorToast message={message} />, { duration: 4000 });
      deps.setIsBooking(false);
    }
  }

  return {
    updateTraveler,
    updateExtra,
    handleRoomChange,
    submitBooking,
    getTotalTravelers: () => getTotalTravelers(deps.travelers),
    getTotalSelectedSpots: () => getTotalSelectedSpots(deps.selectedRooms),
  };
}
