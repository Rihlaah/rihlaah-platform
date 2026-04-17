'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

import DOMPurify from 'dompurify';
import { toast } from 'sonner';

import { getDaysArray, isIntercityTransport, toYMD } from '@/lib/utils/booking-transport-utils';
import MobileBookingHeader from '@/components/booking/mobile/MobileBookingHeader';
import MobileExtrasStep from '@/components/booking/mobile/MobileExtrasStep';
import MobilePersonsStep from '@/components/booking/mobile/MobilePersonsStep';
import MobilePricingBar from '@/components/booking/mobile/MobilePricingBar';
import MobileRoomsStep from '@/components/booking/mobile/MobileRoomsStep';
import MobileSummaryStep from '@/components/booking/mobile/MobileSummaryStep';
import { useBookingAnalytics } from '@/hooks/useBookingAnalytics';

import MobileTimeline from './mobile/MobileTimeline';

import type { DesktopBookingViewProps } from './DesktopBookingView';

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
    .filter((p) => p.active !== false)
    .sort((a, b) => (a.sortOrder ?? a.order ?? 999) - (b.sortOrder ?? b.order ?? 999));
}

function initializeTravelers(personsConfig: unknown): Record<string, number> {
  const persons = parsePersonsConfig(personsConfig);
  const initial: Record<string, number> = {};
  persons.forEach((p) => {
    initial[p.name] = 0;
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
  voornaam: string;
  achternaam: string;
  emailadres: string;
  telefoon: string;
  adres: string;
  postcode: string;
  plaats: string;
  land: string;
  geboortedatum: string;
  termsAccepted: boolean;
  paymentProvider: string;
}

function validateBookingForm(fields: FormFields): Record<string, string> {
  const errors: Record<string, string> = {};

  if (!fields.voornaam) {
    errors.voornaam = 'Voornaam is verplicht';
  }
  if (!fields.achternaam) {
    errors.achternaam = 'Achternaam is verplicht';
  }
  if (!fields.emailadres) {
    errors.emailadres = 'E-mailadres is verplicht';
  }
  if (!fields.telefoon) {
    errors.telefoon = 'Telefoonnummer is verplicht';
  }
  if (!fields.adres) {
    errors.adres = 'Adres is verplicht';
  }
  if (!fields.postcode) {
    errors.postcode = 'Postcode is verplicht';
  }
  if (!fields.plaats) {
    errors.plaats = 'Woonplaats is verplicht';
  }

  if (!fields.geboortedatum) {
    errors.geboortedatum = 'Geboortedatum is verplicht';
  } else if (!isValidDate(fields.geboortedatum)) {
    errors.geboortedatum = 'Voer een geldige geboortedatum in (dd-mm-jjjj)';
  }

  if (fields.postcode && (fields.land === 'NL' || fields.land === 'Nederland')) {
    const cleanPostcode = fields.postcode.replace(/\s/g, '');
    if (!/^[0-9]{4}[A-Z]{2}$/.test(cleanPostcode)) {
      errors.postcode = 'Voer een geldige Nederlandse postcode in (1234AB)';
    }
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

function formatBirthDate(geboortedatum: string): string {
  if (!geboortedatum || !geboortedatum.includes('-')) {
    return geboortedatum;
  }
  const parts = geboortedatum.split('-');
  if (parts.length === 3) {
    return `${parts[2]}-${parts[1]}-${parts[0]}`;
  }
  return geboortedatum;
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
      const room = roomtypes.find((r) => r.id === id || r.room_type === id);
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

function checkFormValidity(fields: {
  aanhef: string;
  voornaam: string;
  achternaam: string;
  adres: string;
  postcode: string;
  plaats: string;
  land: string;
  geboortedatum: string;
  telefoon: string;
  emailadres: string;
  paymentProvider: string;
  termsAccepted: boolean;
}): boolean {
  return (
    fields.aanhef !== '' &&
    fields.voornaam.trim() !== '' &&
    fields.achternaam.trim() !== '' &&
    fields.adres.trim() !== '' &&
    fields.postcode.trim() !== '' &&
    fields.plaats.trim() !== '' &&
    fields.land.trim() !== '' &&
    fields.geboortedatum !== '' &&
    fields.telefoon.trim() !== '' &&
    fields.emailadres.trim() !== '' &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.emailadres) &&
    fields.paymentProvider !== '' &&
    fields.termsAccepted
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export default function MobileBookingView({
  trip,
  formattedStartDate,
  formattedEndDate,
  durationDays,
  headerImageUrl,
  textColor,
  backgroundColor,
  buttonColor,
  headerBackgroundColor,
  minPrice,
  formattedPrice,
  modalConfig,
  longInfo,
  faq,
  flights,
  accommodations,
  transport,
  activities,
  personsConfig,
  depositEnabled,
  depositPercentage,
  paymentProviders,
  roomtypes,
  extras,
  tripId,
  organisationId,
  isSoldOut = false,
}: DesktopBookingViewProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<Tab>('booking');
  const [bookingStep, setBookingStep] = useState<1 | 2>(1);

  // Selection state
  const [travelers, setTravelers] = useState<Record<string, number>>({});
  const [selectedRooms, setSelectedRooms] = useState<Record<string, number>>({});
  const [selectedExtras, setSelectedExtras] = useState<Record<string, number>>({});

  // Payment state
  const [paymentRegulation, setPaymentRegulation] = useState<'full' | 'deposit'>('full');
  const [discountCodeId, setDiscountCodeId] = useState<string | null>(null);
  const [discountAmount, setDiscountAmount] = useState<number>(0);

  // Form state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});
  const [aanhef, setAanhef] = useState<'heer' | 'mevrouw' | ''>('');
  const [voornaam, setVoornaam] = useState('');
  const [achternaam, setAchternaam] = useState('');
  const [adres, setAdres] = useState('');
  const [postcode, setPostcode] = useState('');
  const [plaats, setPlaats] = useState('');
  const [land, setLand] = useState('');
  const [geboortedatum, setGeboortedatum] = useState('');
  const [telefoon, setTelefoon] = useState('');
  const [emailadres, setEmailadres] = useState('');
  const [paymentProvider, setPaymentProvider] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(false);

  // Analytics
  const { trackEvent } = useBookingAnalytics(tripId || '');
  const hasTrackedFormInteraction = useRef(false);

  // Initialize travelers
  useEffect(() => {
    setTravelers(initializeTravelers(personsConfig));
  }, [personsConfig]);

  // Reset form tracking on step 2
  useEffect(() => {
    if (bookingStep === 2) {
      hasTrackedFormInteraction.current = false;
    }
  }, [bookingStep]);

  // --- Handlers ---

  const updateTraveler = (name: string, delta: number) => {
    const current = travelers[name] || 0;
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

    setTravelers((prev) => ({ ...prev, [name]: newValue }));
  };

  const updateRoom = (roomTypeId: string, delta: number) => {
    const room = roomtypes.find((r) => r.id === roomTypeId || r.room_type === roomTypeId);
    if (!room) {
      return;
    }

    setSelectedRooms((prev) => {
      const currentCount = prev[roomTypeId] || 0;
      const newCount = currentCount + delta;
      if (newCount < 0) {
        return prev;
      }

      if (delta > 0) {
        const totalPax = countRelevantTravelers(travelers);
        const currentTotal = Object.values(prev).reduce((sum, c) => sum + c, 0);
        if (currentTotal + delta > totalPax) {
          toast.error(`Je kunt maximaal ${totalPax} plekken selecteren voor ${totalPax} personen.`);
          return prev;
        }
      }

      return { ...prev, [roomTypeId]: newCount };
    });
  };

  const updateExtra = (code: string, delta: number) => {
    setSelectedExtras((prev) => {
      const current = prev[code] || 0;
      return { ...prev, [code]: Math.max(0, current + delta) };
    });
  };

  const handleBirthdateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let val = e.target.value.replace(/\D/g, '');
    if (val.length > 8) {
      val = val.slice(0, 8);
    }

    if (val.length > 4) {
      val = `${val.slice(0, 2)}-${val.slice(2, 4)}-${val.slice(4)}`;
    } else if (val.length > 2) {
      val = `${val.slice(0, 2)}-${val.slice(2)}`;
    }

    setGeboortedatum(val);
    if (validationErrors.geboortedatum) {
      setValidationErrors((prev) => ({ ...prev, geboortedatum: '' }));
    }
  };

  const handlePostcodeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setPostcode(e.target.value.toUpperCase());
    if (validationErrors.postcode) {
      setValidationErrors((prev) => ({ ...prev, postcode: '' }));
    }
  };

  // --- Computed values ---

  const personsList = parsePersonsConfig(personsConfig);
  const totalTravelers = countRelevantTravelers(travelers);
  const totalSelectedSpots = Object.values(selectedRooms).reduce((a, b) => a + b, 0);
  const days =
    trip.startdatum && trip.einddatum ? getDaysArray(trip.startdatum, trip.einddatum) : [];

  const importantDates = new Set<string>();
  if (trip.startdatum) {
    importantDates.add(toYMD(trip.startdatum));
  }
  if (trip.einddatum) {
    importantDates.add(toYMD(trip.einddatum));
  }
  accommodations?.forEach((acc) => {
    if (acc.check_in_date) {
      importantDates.add(toYMD(acc.check_in_date));
    }
  });
  activities?.forEach((act) => {
    if ((act as Record<string, unknown>).datum) {
      importantDates.add(toYMD((act as Record<string, unknown>).datum as string));
    }
  });
  transport
    ?.filter((t) => isIntercityTransport(t as { route_name?: string; transport_type?: string }))
    .forEach((t) => {
      if ((t as Record<string, unknown>).transport_date) {
        importantDates.add(toYMD((t as Record<string, unknown>).transport_date as string));
      }
    });

  const isFormValid = checkFormValidity({
    aanhef,
    voornaam,
    achternaam,
    adres,
    postcode,
    plaats,
    land,
    geboortedatum,
    telefoon,
    emailadres,
    paymentProvider,
    termsAccepted,
  });

  // --- Submit handler ---

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setValidationErrors({});

    const newErrors = validateBookingForm({
      voornaam,
      achternaam,
      emailadres,
      telefoon,
      adres,
      postcode,
      plaats,
      land,
      geboortedatum,
      termsAccepted,
      paymentProvider,
    });

    if (Object.keys(newErrors).length > 0) {
      setValidationErrors(newErrors);
      setIsSubmitting(false);
      toast.error('Controleer de gemarkeerde velden');
      return;
    }

    void trackEvent('purchase_attempt');

    try {
      const roomsAmount = Object.entries(selectedRooms).reduce((acc, [id, count]) => {
        const room = roomtypes.find((r) => r.id === id || r.room_type === id);
        return acc + count * (room?.price_per_person || 0);
      }, 0);

      const extrasAmount = calculateExtrasTotal(selectedExtras, extras);

      let totalAmount = roomsAmount + extrasAmount;
      if (discountCodeId && discountAmount > 0) {
        totalAmount = Math.max(0, totalAmount - discountAmount);
      }

      const depositAmount =
        depositEnabled && depositPercentage ? totalAmount * (depositPercentage / 100) : null;

      const bookingData = {
        trip_id: tripId,
        organisation_id: organisationId,
        main_booker: {
          aanhef: aanhef === 'heer' ? 'heer' : 'mevrouw',
          voornaam,
          achternaam,
          adres,
          postcode,
          plaats,
          land: land || 'NL',
          geboortedatum: formatBirthDate(geboortedatum),
          telefoon,
          emailadres,
          gender: aanhef === 'heer' ? 'man' : 'vrouw',
        },
        travelers,
        room_selection: buildRoomSelection(selectedRooms, roomtypes),
        extras_selection: buildExtrasSelection(selectedExtras, extras),
        calculated_amounts: {
          total_amount: totalAmount,
          rooms_amount: roomsAmount,
          extras_amount: extrasAmount,
          deposit_amount: depositAmount,
        },
        payment_method: paymentRegulation,
        payment_provider: paymentProvider,
        pilgrims_count: totalTravelers,
        discount_code_id: discountCodeId || null,
        discount_amount: discountAmount || 0,
      };

      const createResponse = await fetch('/api/booking/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bookingData),
      });

      if (!createResponse.ok) {
        const errorData = await createResponse.json().catch(() => ({ error: 'Unknown error' }));
        throw new Error(errorData.error || 'Fout bij aanmaken van boeking');
      }

      const { booking } = await createResponse.json();
      const bookingId = booking.id;

      if (paymentProvider === 'cash' || paymentProvider === 'Contant betalen op kantoor') {
        router.push(`/booking/success?booking_id=${bookingId}&method=cash`);
      } else {
        const checkoutResponse = await fetch(`/api/booking/${bookingId}/checkout`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ payment_method: paymentRegulation }),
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
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Er is een onverwachte fout opgetreden');
      setIsSubmitting(false);
    }
  };

  // --- BookingSummary shared props ---

  const bookingSummaryProps = {
    tripName: trip.reisnaam,
    startDate: trip.startdatum,
    endDate: trip.einddatum,
    durationDays,
    personsConfig,
    travelers,
    roomtypes,
    selectedRooms,
    extras,
    selectedExtras,
    backgroundColor,
    buttonColor,
    textColor,
    headerBackgroundColor,
    depositEnabled,
    depositPercentage,
    totalTravelers,
    totalSelectedSpots,
    bookingStep,
    setBookingStep,
    paymentRegulation,
    setPaymentRegulation,
    tripId,
    organisationId,
    discountCodeId,
    discountAmount,
    setDiscountCodeId,
    setDiscountAmount,
    isSoldOut,
    trackEvent,
  };

  // --- Render ---

  return (
    <div className="pb-32">
      <MobileBookingHeader
        trip={trip}
        formattedStartDate={formattedStartDate}
        formattedEndDate={formattedEndDate}
        headerImageUrl={headerImageUrl}
        buttonColor={buttonColor}
        backgroundColor={backgroundColor}
        modalConfig={modalConfig}
        isSoldOut={isSoldOut}
        minPrice={minPrice}
        formattedPrice={formattedPrice}
      />

      <TabNavigation activeTab={activeTab} setActiveTab={setActiveTab} buttonColor={buttonColor} />

      {activeTab === 'booking' && (
        <>
          {bookingStep === 1 && (
            <div className="mt-4">
              <MobileTimeline
                trip={trip}
                days={days}
                flights={flights}
                accommodations={accommodations}
                transport={transport}
                activities={activities}
                buttonColor={buttonColor}
              />

              <MobilePersonsStep
                personsList={personsList}
                travelers={travelers}
                updateTraveler={updateTraveler}
                isSoldOut={isSoldOut}
                backgroundColor={backgroundColor}
              />

              <MobileRoomsStep
                roomtypes={roomtypes}
                selectedRooms={selectedRooms}
                updateRoom={updateRoom}
                trackEvent={trackEvent}
                isSoldOut={isSoldOut}
                backgroundColor={backgroundColor}
                buttonColor={buttonColor}
              />

              <MobileExtrasStep
                extras={extras}
                selectedExtras={selectedExtras}
                updateExtra={updateExtra}
                isSoldOut={isSoldOut}
                backgroundColor={backgroundColor}
                buttonColor={buttonColor}
              />

              <div className="mt-8 mb-8 px-4">
                <BookingSummary {...bookingSummaryProps} />
              </div>
            </div>
          )}

          {bookingStep === 2 && (
            <div className="min-h-screen bg-[#fcfcfc] pt-4 pb-24">
              <MobileSummaryStep
                aanhef={aanhef}
                setAanhef={setAanhef}
                voornaam={voornaam}
                setVoornaam={setVoornaam}
                achternaam={achternaam}
                setAchternaam={setAchternaam}
                adres={adres}
                setAdres={setAdres}
                postcode={postcode}
                handlePostcodeChange={handlePostcodeChange}
                plaats={plaats}
                setPlaats={setPlaats}
                land={land}
                setLand={setLand}
                geboortedatum={geboortedatum}
                handleBirthdateChange={handleBirthdateChange}
                telefoon={telefoon}
                setTelefoon={setTelefoon}
                emailadres={emailadres}
                setEmailadres={setEmailadres}
                paymentProvider={paymentProvider}
                setPaymentProvider={setPaymentProvider}
                termsAccepted={termsAccepted}
                setTermsAccepted={setTermsAccepted}
                validationErrors={validationErrors}
                setValidationErrors={setValidationErrors}
                isSubmitting={isSubmitting}
                isFormValid={isFormValid}
                handleSubmit={handleSubmit}
                setBookingStep={setBookingStep}
                paymentProviders={paymentProviders}
                buttonColor={buttonColor}
                headerBackgroundColor={headerBackgroundColor}
                trackEvent={trackEvent}
                hasTrackedFormInteraction={hasTrackedFormInteraction}
              />

              <div className="mx-4 mt-8">
                <BookingSummary {...bookingSummaryProps} />
              </div>
            </div>
          )}
        </>
      )}

      {activeTab === 'info' && <InfoTab longInfo={longInfo} />}
      {activeTab === 'faq' && <FaqTab faq={faq} />}

      <MobilePricingBar
        selectedRooms={selectedRooms}
        selectedExtras={selectedExtras}
        roomtypes={roomtypes}
        extras={extras}
        buttonColor={buttonColor}
      />
    </div>
  );
}
