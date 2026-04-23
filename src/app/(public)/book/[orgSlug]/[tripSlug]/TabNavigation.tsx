'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';

import DOMPurify from 'dompurify';
import { Loader2, TriangleAlert } from 'lucide-react';
import { toast } from 'sonner';

import { COUNTRIES } from '@/lib/constants/countries';
import SearchableSelect from '@/components/forms/SearchableSelect';
import { ErrorToast } from '@/components/ui/ErrorToast';
import { useBookingAnalytics } from '@/hooks/useBookingAnalytics';

import BookingSummary from './BookingSummary';
import ExtrasSection from './ExtrasSection';
import PersonsSection from './PersonsSection';
import RoomSelectionSection from './RoomSelectionSection';

type Tab = 'booking' | 'info' | 'faq';

interface FaqItem {
  question?: string;
  answer?: string;
}

interface FlightItem {
  flight_type?: string;
  flight_date?: string;
}

interface AccommodationItem {
  check_in_date?: string;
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
  naam?: string;
  datum?: string;
}

interface PersonConfig {
  name: string;
  active?: boolean;
  sortOrder?: number;
  order?: number;
}

interface RoomTypeItem {
  id: string;
  room_type?: string;
  price_per_person?: number;
  is_bookable?: boolean;
  description_1?: string | null;
  description_2?: string | null;
  description_3?: string | null;
  image_url?: string | null;
  [key: string]: unknown;
}

interface ExtraItem {
  id?: string;
  code?: string;
  name?: string;
  text_field_1?: string | null;
  text_field_2?: string | null;
  text_field_3?: string | null;
  image_url?: string | null;
  is_active?: boolean;
  price_per_person?: number;
  unit_price?: number;
  price_type?: 'per_person' | 'per_booking';
  [key: string]: unknown;
}

interface PaymentProviders {
  ideal?: boolean;
  IDEAL?: boolean;
  ideal_payment?: boolean;
  bancontact?: boolean;
  Bancontact?: boolean;
  bancontact_payment?: boolean;
  credit_card?: boolean;
  credit_debit?: boolean;
  'credit-/debetkaarten_(eer)'?: boolean;
  creditcard?: boolean;
  credit__debetkaarten__eer_?: boolean;
  cash?: boolean;
  contant_betaling?: boolean;
  contante_betaling?: boolean;
  [key: string]: boolean | undefined;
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
  personsConfig?: PersonConfig[] | string | null;
  secondaryColor?: string | null;
  tripName?: string;
  durationDays?: number;
  depositEnabled?: boolean;
  depositPercentage?: number | null;
  roomtypes?: RoomTypeItem[];
  extras?: ExtraItem[];
  paymentProviders?: PaymentProviders;
  tripId?: string;
  organisationId?: string;
  isVolgeboekt?: boolean;
}

// Helper function to get array of days between start and end date
// Uses "Noon Strategy" to avoid timezone issues
function getDaysArray(startStr: string, endStr: string): Date[] {
  const arr: Date[] = [];
  // Parse "2025-11-04" -> [2025, 10, 4] (maand is 0-based)
  const [sY, sM, sD] = startStr.split('-').map(Number);
  const [eY, eM, eD] = endStr.split('-').map(Number);

  // Maak datums aan op 12:00 uur 's middags lokaal om timezone shifts te voorkomen
  const dt = new Date(sY, sM - 1, sD, 12, 0, 0);
  const endDt = new Date(eY, eM - 1, eD, 12, 0, 0);

  while (dt <= endDt) {
    arr.push(new Date(dt)); // Clone date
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

  // Item Start (split op 'T' voor het geval het een timestamp is)
  const iStartStr = itemDateStr.split('T')[0];
  const [isY, isM, isD] = iStartStr.split('-').map(Number);
  const itemStart = new Date(isY, isM - 1, isD, 12, 0, 0);

  // Verschil in dagen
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

function resolveGender(aanhef: string): string | null {
  if (aanhef === 'heer') {
    return 'man';
  }
  if (aanhef === 'mevrouw') {
    return 'vrouw';
  }
  return null;
}

function resolveAccCity(acc: { city?: string; hotel_name?: string } | undefined): string | null {
  if (acc?.city && acc.city.trim() !== '') {
    return acc.city;
  }
  if (acc?.hotel_name) {
    return 'Stad onbekend';
  }
  return null;
}

export default function TabNavigation({
  buttonColor,
  longInfo,
  faq,
  textColor,
  startDate,
  endDate,
  headerBackgroundColor,
  backgroundColor,
  flights = [],
  accommodations = [],
  transport = [],
  activities = [],
  personsConfig,
  secondaryColor,
  tripName = '',
  durationDays = 0,
  depositEnabled = false,
  depositPercentage = null,
  roomtypes = [],
  extras = [],
  paymentProviders = {},
  tripId,
  organisationId,
  isVolgeboekt = false,
}: TabNavigationProps) {
  const router = useRouter();

  // Initialize analytics tracking
  const { trackEvent } = useBookingAnalytics(tripId || '');

  const [travelers, setTravelers] = useState<Record<string, number>>({});
  const [selectedRooms, setSelectedRooms] = useState<Record<string, number>>({});
  const [selectedExtras, setSelectedExtras] = useState<Record<string, number>>({});
  const [bookingStep, setBookingStep] = useState<1 | 2>(1);
  const [aanhef, setAanhef] = useState<'heer' | 'mevrouw' | ''>('');
  const [paymentProvider, setPaymentProvider] = useState<string>(''); // iDEAL, Bancontact, etc.
  const [paymentRegulation, setPaymentRegulation] = useState<'full' | 'deposit'>('full'); // Full payment or deposit
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [isBooking, setIsBooking] = useState(false);

  // Discount code state (lifted up from BookingSummary)
  const [discountCodeId, setDiscountCodeId] = useState<string | null>(null);
  const [discountAmount, setDiscountAmount] = useState<number>(0);

  // Form fields state
  const [voornaam, setVoornaam] = useState<string>('');
  const [achternaam, setAchternaam] = useState<string>('');
  const [adres, setAdres] = useState<string>('');
  const [postcode, setPostcode] = useState<string>('');
  const [plaats, setPlaats] = useState<string>('');
  const [land, setLand] = useState<string>('');
  const [geboortedatum, setGeboortedatum] = useState<string>('');
  const [telefoon, setTelefoon] = useState<string>('');
  const [emailadres, setEmailadres] = useState<string>('');

  // Validation errors state
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});
  const hasTrackedFormInteraction = useRef(false);

  // Reset form interaction tracking when moving to step 2
  useEffect(() => {
    if (bookingStep === 2) {
      hasTrackedFormInteraction.current = false;
    }
  }, [bookingStep]);

  // Validation function
  const validateForm = (): boolean => {
    const errors: Record<string, string> = {};

    // Check all required fields
    if (!aanhef) {
      errors.aanhef = 'Aanhef is verplicht';
    }
    if (!voornaam.trim()) {
      errors.voornaam = 'Voornaam is verplicht';
    }
    if (!achternaam.trim()) {
      errors.achternaam = 'Achternaam is verplicht';
    }
    if (!adres.trim()) {
      errors.adres = 'Adres is verplicht';
    }
    if (!postcode.trim()) {
      errors.postcode = 'Postcode is verplicht';
    }
    if (!plaats.trim()) {
      errors.plaats = 'Plaats is verplicht';
    }
    if (!land.trim()) {
      errors.land = 'Land is verplicht';
    }
    if (!geboortedatum) {
      errors.geboortedatum = 'Geboortedatum is verplicht';
    }
    if (!telefoon.trim()) {
      errors.telefoon = 'Telefoon is verplicht';
    }
    if (!emailadres.trim()) {
      errors.emailadres = 'E-mailadres is verplicht';
    }

    // Validate postcode format based on country
    if (postcode.trim()) {
      const landUpper = land.trim().toUpperCase();
      const postcodeTrimmed = postcode.trim().toUpperCase();

      if (landUpper === 'NEDERLAND' || landUpper === 'NL') {
        // Dutch format: 1234 AB (4 digits, optional space, 2 letters)
        // Accept both "1234AB" and "1234 AB"
        const dutchPostcodeRegex = /^\d{4}\s?[A-Z]{2}$/;
        if (!dutchPostcodeRegex.test(postcodeTrimmed)) {
          errors.postcode = 'Postcode moet het formaat 1234 AB hebben (Nederland)';
        } else {
          // Normalize to "1234 AB" format (add space if missing)
          const normalized = postcodeTrimmed.replace(/(\d{4})([A-Z]{2})/, '$1 $2');
          if (normalized !== postcodeTrimmed) {
            setPostcode(normalized);
          }
        }
      } else if (landUpper === 'BELGIË' || landUpper === 'BELGIE' || landUpper === 'BE') {
        // Belgian format: 1234 (4 digits only)
        const belgianPostcodeRegex = /^\d{4}$/;
        if (!belgianPostcodeRegex.test(postcodeTrimmed)) {
          errors.postcode = 'Postcode moet het formaat 1234 hebben (België)';
        }
      }
    }

    // Validate email format
    if (emailadres.trim()) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(emailadres.trim())) {
        errors.emailadres = 'Ongeldig e-mailadres formaat';
      }
    }

    // Check terms accepted
    if (!termsAccepted) {
      errors.terms = 'U moet akkoord gaan met de algemene voorwaarden';
    }

    setValidationErrors(errors);

    if (Object.keys(errors).length > 0) {
      // Show first error as toast
      const firstError = Object.values(errors)[0];
      toast.custom(() => <ErrorToast message={firstError} />, { duration: 4000 });
      return false;
    }

    return true;
  };

  // Initialize travelers state based on personsConfig
  useEffect(() => {
    if (!personsConfig) {
      const defaultPersons = ['Volwassenen', 'Kinderen', "Baby's"];
      const initial: Record<string, number> = {};
      defaultPersons.forEach((name) => {
        initial[name] = 0;
      });
      setTravelers(initial);
      return;
    }

    let parsed: unknown = personsConfig;
    if (typeof personsConfig === 'string') {
      try {
        parsed = JSON.parse(personsConfig);
      } catch {
        return;
      }
    }

    if (Array.isArray(parsed)) {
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
      setTravelers(initial);
    }
  }, [personsConfig]);

  // Re-validate postcode when country changes
  useEffect(() => {
    if (postcode.trim() && land.trim()) {
      const landUpper = land.trim().toUpperCase();
      const postcodeTrimmed = postcode.trim().toUpperCase();

      let isValid = true;
      if (landUpper === 'NEDERLAND' || landUpper === 'NL') {
        const dutchPostcodeRegex = /^\d{4}\s?[A-Z]{2}$/;
        isValid = dutchPostcodeRegex.test(postcodeTrimmed);
      } else if (landUpper === 'BELGIË' || landUpper === 'BELGIE' || landUpper === 'BE') {
        const belgianPostcodeRegex = /^\d{4}$/;
        isValid = belgianPostcodeRegex.test(postcodeTrimmed);
      }

      if (!isValid) {
        setValidationErrors((prev) => ({
          ...prev,
          postcode:
            landUpper === 'NEDERLAND' || landUpper === 'NL'
              ? 'Postcode moet het formaat 1234 AB hebben (Nederland)'
              : 'Postcode moet het formaat 1234 hebben (België)',
        }));
      } else {
        setValidationErrors((prev) => {
          const newErrors = { ...prev };
          delete newErrors.postcode;
          return newErrors;
        });
      }
    }
  }, [land, postcode]);

  // Helper om traveler count te updaten
  // Helper om traveler count te updaten
  const updateTraveler = (name: string, delta: number) => {
    // 1. Bereken nieuwe waarden op basis van huidige state (buiten de setter)
    const current = travelers[name] || 0;
    const newValue = Math.max(0, current + delta);

    // 2. Voer Tracking uit (Side Effect - mag nu wel)
    if (tripId && newValue > 0 && current === 0) {
      trackEvent('interaction_start', { source: 'persons', personType: name }).catch(() => {});
    }

    // 3. Update State (Pure update)
    setTravelers((prev) => {
      // We berekenen het hier opnieuw voor de zekerheid (thread safety),
      // maar zonder side effects.
      const cur = prev[name] || 0;
      return { ...prev, [name]: Math.max(0, cur + delta) };
    });
  };

  // Helper om room count te updaten
  const updateRoom = (roomTypeCountId: string, delta: number) => {
    setSelectedRooms((prev) => {
      const current = prev[roomTypeCountId] || 0;
      const newValue = Math.max(0, current + delta);
      return { ...prev, [roomTypeCountId]: newValue };
    });
  };

  // Bereken totalen voor validatie
  const getTotalTravelers = () => {
    // Telt iedereen mee behalve types met 'baby' in de naam
    return Object.entries(travelers).reduce((acc, [key, count]) => {
      return key.toLowerCase().includes('baby') ? acc : acc + count;
    }, 0);
  };

  // Bereken totaal aantal geselecteerde plekken (gewoon de som van alle values)
  const getTotalSelectedSpots = () => {
    return Object.values(selectedRooms).reduce((sum, count) => sum + count, 0);
  };

  // Validatie functie voor room changes
  const handleRoomChange = (roomId: string, delta: number) => {
    // Verlagen mag altijd
    if (delta < 0) {
      updateRoom(roomId, delta);
      return;
    }

    // Bereken hoeveel plekken er NU al verdeeld zijn (gewoon de som van de values)
    const currentAssignedSpots = Object.values(selectedRooms).reduce(
      (sum, count) => sum + count,
      0,
    );

    // Bereken totaal aantal reizigers (excl baby) - gebruik helper functie
    const totalTravelers = getTotalTravelers();

    // Check 1: Eerst personen invullen
    if (totalTravelers === 0) {
      toast.custom(
        () => <ErrorToast message="Selecteer eerst het aantal personen waarvoor u wilt boeken." />,
        { duration: 4000 },
      );
      return;
    }

    // Check 2: Limiet bereikt?
    // Als we er 1 bij doen, mag het totaal niet hoger zijn dan het aantal reizigers
    if (currentAssignedSpots + 1 > totalTravelers) {
      toast.custom(
        () => (
          <ErrorToast message="Aantal personen komt niet overeen met uw keuze. Pas eerst het aantal personen aan." />
        ),
        { duration: 4000 },
      );
      return;
    }

    // Update toegestaan
    updateRoom(roomId, delta);

    // Track interaction_start when user starts selecting rooms (count > 0)
    if (delta > 0 && tripId) {
      const currentCount = selectedRooms[roomId] || 0;
      if (currentCount === 0) {
        trackEvent('interaction_start', { source: 'rooms', roomId }).catch(() => {});
      }
    }
  };

  // Helper om extra count te updaten
  const updateExtra = (code: string, delta: number) => {
    setSelectedExtras((prev) => {
      const current = prev[code] || 0;
      const newValue = Math.max(0, current + delta);
      return { ...prev, [code]: newValue };
    });
  };

  // Calculate prices (same logic as BookingSummary)
  const calculatePrices = () => {
    // Calculate subtotal
    const subTotal =
      // Kamers (Aantal kamers * Prijs p.p.)
      Object.entries(selectedRooms).reduce((acc, [id, count]) => {
        const room = roomtypes.find((rt) => rt.id === id);
        return acc + count * (room?.price_per_person || 0);
      }, 0) +
      // Extra's
      Object.entries(selectedExtras).reduce((acc, [key, count]) => {
        const match = key.match(/^extra-(\d+)-/);
        if (match) {
          const index = parseInt(match[1]);
          const activeExtras = extras.filter((extra) => extra.is_active !== false);
          const seen = new Map<string, { extra: ExtraItem; originalIndex: number }>();
          activeExtras.forEach((extra, idx) => {
            const identifier = extra.code || extra.id || extra.name || `unnamed-${idx}`;
            if (!seen.has(identifier)) {
              seen.set(identifier, { extra, originalIndex: idx });
            }
          });
          const uniqueExtras = Array.from(seen.values());
          const found = uniqueExtras.find(({ originalIndex }) => originalIndex === index);
          const extra = found?.extra;

          if (extra) {
            const price = extra.price_per_person || extra.unit_price || 0;
            const priceType = extra.price_type || 'per_person';

            if (priceType === 'per_booking') {
              if (count > 0) {
                return acc + price;
              }
            } else {
              return acc + count * price;
            }
          }
        }
        return acc;
      }, 0);

    const discount = 0;
    const total = subTotal - discount;

    return { subTotal, discount, total };
  };

  // Handle booking submission
  const handleBooking = async () => {
    // 1. Validatie checks
    if (!validateForm() || !termsAccepted) {
      return;
    }

    // Validate payment provider is selected
    if (!paymentProvider) {
      toast.custom(() => <ErrorToast message="Selecteer een betaalwijze" />, { duration: 4000 });
      return;
    }

    if (!tripId || !organisationId) {
      toast.custom(() => <ErrorToast message="Boeking mislukt: Data ontbreekt" />, {
        duration: 4000,
      });
      return;
    }

    // 2. Start Loading
    setIsBooking(true);

    // Track intentie
    trackEvent('purchase_attempt').catch(() => {});

    try {
      // paymentRegulation is already 'full' or 'deposit', no normalization needed

      // Calculate prices
      const { total, subTotal: _subTotal, discount: _discount } = calculatePrices();

      // Prepare room selection array
      const roomSelection = Object.entries(selectedRooms)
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

      // Prepare extras selection array
      const extrasSelection = Object.entries(selectedExtras)
        .filter(([_, count]) => count > 0)
        .map(([key, count]) => {
          const match = key.match(/^extra-(\d+)-/);
          if (match) {
            const index = parseInt(match[1]);
            const activeExtras = extras.filter((extra) => extra.is_active !== false);
            const seen = new Map<string, { extra: ExtraItem; originalIndex: number }>();
            activeExtras.forEach((extra, idx) => {
              const identifier = extra.code || extra.id || extra.name || `unnamed-${idx}`;
              if (!seen.has(identifier)) {
                seen.set(identifier, { extra, originalIndex: idx });
              }
            });
            const uniqueExtras = Array.from(seen.values());
            const found = uniqueExtras.find(({ originalIndex }) => originalIndex === index);
            const extra = found?.extra;

            if (extra) {
              return {
                extra_code: extra.code || extra.id || extra.name,
                extra_name: extra.name || '',
                quantity: count,
              };
            }
          }
          return null;
        })
        .filter((item): item is NonNullable<typeof item> => item !== null);

      // Calculate total travelers (excluding babies)
      const totalTravelersCount = getTotalTravelers();

      // Prepare main booker data
      const mainBooker = {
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
        gender: resolveGender(aanhef),
      };

      // Prepare booking data
      const bookingData = {
        trip_id: tripId,
        organisation_id: organisationId,
        main_booker: mainBooker,
        travelers,
        room_selection: roomSelection,
        extras_selection: extrasSelection,
        calculated_amounts: {
          total_amount: total,
          rooms_amount: Object.entries(selectedRooms).reduce((acc, [id, count]) => {
            const room = roomtypes.find((rt) => rt.id === id);
            return acc + count * (room?.price_per_person || 0);
          }, 0),
          extras_amount: Object.entries(selectedExtras).reduce((acc, [key, count]) => {
            const match = key.match(/^extra-(\d+)-/);
            if (match) {
              const index = parseInt(match[1]);
              const activeExtras = extras.filter((extra) => extra.is_active !== false);
              const seen = new Map<string, { extra: ExtraItem; originalIndex: number }>();
              activeExtras.forEach((extra, idx) => {
                const identifier = extra.code || extra.id || extra.name || `unnamed-${idx}`;
                if (!seen.has(identifier)) {
                  seen.set(identifier, { extra, originalIndex: idx });
                }
              });
              const uniqueExtras = Array.from(seen.values());
              const found = uniqueExtras.find(({ originalIndex }) => originalIndex === index);
              const extra = found?.extra;

              if (extra) {
                const price = extra.price_per_person || extra.unit_price || 0;
                const priceType = extra.price_type || 'per_person';

                if (priceType === 'per_booking') {
                  if (count > 0) {
                    return acc + price;
                  }
                } else {
                  return acc + count * price;
                }
              }
            }
            return acc;
          }, 0),
          deposit_amount:
            depositEnabled && depositPercentage ? total * (depositPercentage / 100) : null,
        },
        payment_method: paymentRegulation, // Use paymentRegulation (full/deposit) instead of paymentProvider
        payment_provider: paymentProvider, // NIEUW: 'ideal', 'bancontact', 'creditcard', 'cash', etc.
        pilgrims_count: totalTravelersCount,
        discount_code_id: discountCodeId, // Zorg dat dit null is als er geen code is
        discount_amount: discountAmount || 0,
      };

      // API Stap 1: Create booking (always)
      const createResponse = await fetch('/api/booking/create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(bookingData),
      });

      if (!createResponse.ok) {
        const errorData = await createResponse.json().catch(() => ({ error: 'Unknown error' }));
        throw new Error(errorData.error || 'Fout bij aanmaken van boeking');
      }

      const { booking } = await createResponse.json();
      const bookingId = booking.id;

      // Conditional handling based on payment provider
      // Check paymentProvider (cash) vs paymentRegulation (full/deposit)
      if (paymentProvider === 'cash' || paymentProvider === 'Contant betalen op kantoor') {
        // CASH PAYMENT: Skip Stripe, go to confirmation
        router.push(`/booking/success?booking_id=${bookingId}&method=cash`);
        return;
      } else {
        // STRIPE PAYMENT: Continue with Checkout
        const checkoutResponse = await fetch(`/api/booking/${bookingId}/checkout`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            payment_method: paymentRegulation,
          }),
        });

        if (!checkoutResponse.ok) {
          const errorData = await checkoutResponse.json().catch(() => ({ error: 'Unknown error' }));
          throw new Error(errorData.error || 'Fout bij initiëren van checkout');
        }

        const { url } = await checkoutResponse.json();

        // Redirect to Stripe URL
        if (url) {
          window.location.href = url;
        } else {
          throw new Error('Geen checkout URL ontvangen');
        }
      }
    } catch (error: unknown) {
      console.error('Error creating booking:', error);
      toast.custom(
        () => (
          <ErrorToast
            message={
              error instanceof Error ? error.message : 'Er is een fout opgetreden bij het boeken'
            }
          />
        ),
        { duration: 4000 },
      );

      // 4. RESET ALLEEN BIJ ERROR
      setIsBooking(false);
    }
    // GEEN finally blok!
  };

  const [activeTab, setActiveTab] = useState<Tab>('booking');

  // Calculate days array and total days
  const days = startDate && endDate ? getDaysArray(startDate, endDate) : [];
  const totalDays = days.length;

  // Helper om datum naar YYYY-MM-DD string te zetten (voor vergelijking)
  // Zorg dat we altijd de lokale datum string terugkrijgen (niet UTC)
  const toYMD = (dateInput: string | Date): string => {
    let date: Date;
    if (typeof dateInput === 'string') {
      // Als het een string is, parse het handmatig om tijdzone issues te voorkomen
      const [parsedYear, parsedMonth, parsedDay] = dateInput.split('T')[0].split('-').map(Number);
      date = new Date(parsedYear, parsedMonth - 1, parsedDay, 12, 0, 0);
    } else {
      date = dateInput;
    }
    // Gebruik lokale datum componenten in plaats van UTC
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  // Helper om te bepalen of transport intercity is (grote verplaatsing tussen steden)
  const isIntercityTransport = (transportItem: TransportItem) => {
    if (!transportItem.route_name) {
      return false;
    }
    const lowerName = transportItem.route_name.toLowerCase();
    const type = (transportItem.transport_type || '').toLowerCase();

    // 1. Filter Airport transfers eruit
    if (lowerName.includes('airport') || lowerName.includes('luchthaven')) {
      return false;
    }

    // 2. Als het een TREIN is: Altijd tonen (dit is de rit tussen stations)
    if (type === 'trein') {
      return true;
    }

    // 3. Als het BUS (of overig) is:
    // Filter eruit als het een ritje naar het station is
    if (lowerName.includes('station')) {
      return false;
    }

    // 4. Wat overblijft is Hotel > Hotel busvervoer (Intercity)
    return true;
  };

  // Determine important dates - nieuwe regels
  const importantDates = new Set<string>();

  // REGEL 1: Trip Startdatum (Altijd tonen)
  if (startDate) {
    importantDates.add(toYMD(startDate));
  }

  // REGEL 2: Trip Einddatum (Altijd tonen)
  if (endDate) {
    importantDates.add(toYMD(endDate));
  }

  // REGEL 3: Accommodaties (ALLEEN Check-in, NIET Check-uit)
  accommodations?.forEach((acc: AccommodationItem) => {
    if (acc.check_in_date) {
      importantDates.add(toYMD(acc.check_in_date));
    }
    // check_out_date verwijderd om de tijdlijn schoner te houden
  });

  // REGEL 4: Activiteiten
  activities?.forEach((act: ActivityItem) => {
    if (act.datum) {
      importantDates.add(toYMD(act.datum));
    }
  });

  // REGEL 5: Transport (ALLEEN intercity transport: grote verplaatsing tussen steden)
  transport
    ?.filter((transportItem: TransportItem) => isIntercityTransport(transportItem))
    .forEach((transportItem: TransportItem) => {
      if (transportItem.transport_date) {
        importantDates.add(toYMD(transportItem.transport_date));
      }
    });

  // Generate dynamic grid template columns
  const gridTemplateCols = days
    .map((day) => {
      const isImportant = importantDates.has(toYMD(day));
      return isImportant ? 'minmax(80px, 1fr)' : '30px'; // 80px min voor leesbaarheid datum
    })
    .join(' ');

  return (
    <>
      {/* TAB NAVIGATIE */}
      <div className="mx-auto mt-16 mb-8 max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* AANGEPAST: gap-32 zorgt voor veel ruimte tussen de items */}
        <nav className="-mb-px flex gap-32 border-b border-gray-200" aria-label="Tabs">
          {/* Tab 1: Prijzen en boeken */}
          <button
            onClick={() => setActiveTab('booking')}
            className={`border-b-4 px-1 py-4 font-medium whitespace-nowrap transition-colors ${
              activeTab === 'booking'
                ? 'font-bold text-gray-900'
                : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700'
            } `}
            style={{
              fontSize: '20px',
              ...(activeTab === 'booking'
                ? { borderColor: buttonColor || '#000' }
                : { borderColor: 'transparent' }),
            }}
          >
            Prijzen en boeken
          </button>

          {/* Tab 2: Reisinformatie */}
          <button
            onClick={() => setActiveTab('info')}
            className={`border-b-4 px-1 py-4 font-medium whitespace-nowrap transition-colors ${
              activeTab === 'info'
                ? 'font-bold text-gray-900'
                : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700'
            } `}
            style={{
              fontSize: '20px',
              ...(activeTab === 'info'
                ? { borderColor: buttonColor || '#000' }
                : { borderColor: 'transparent' }),
            }}
          >
            Reisinformatie
          </button>

          {/* Tab 3: Veelgestelde vragen */}
          <button
            onClick={() => setActiveTab('faq')}
            className={`border-b-4 px-1 py-4 font-medium whitespace-nowrap transition-colors ${
              activeTab === 'faq'
                ? 'font-bold text-gray-900'
                : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700'
            } `}
            style={{
              fontSize: '20px',
              ...(activeTab === 'faq'
                ? { borderColor: buttonColor || '#000' }
                : { borderColor: 'transparent' }),
            }}
          >
            Veelgestelde vragen
          </button>
        </nav>
      </div>

      {/* WISSELENDE CONTENT */}
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {/* CONTENT: PRIJZEN EN BOEKEN */}
        {activeTab === 'booking' && (
          <>
            {/* TIJDLIJN (Alleen in Stap 1) */}
            {bookingStep === 1 && (
              <div className="mb-12 w-full rounded-[32px] border border-gray-100/50 bg-white p-10 shadow-sm">
                {/* Header Sectie */}
                <div className="mb-8">
                  <h2 className="mb-1 text-2xl font-bold" style={{ color: textColor || '#1f2937' }}>
                    Zo ziet uw reis eruit
                  </h2>
                  <p className="text-sm font-medium text-gray-500">
                    {startDate && endDate ? (
                      <>
                        {new Date(startDate).toLocaleDateString('nl-NL', {
                          day: 'numeric',
                          month: 'long',
                          year: 'numeric',
                        })}{' '}
                        t/m{' '}
                        {new Date(endDate).toLocaleDateString('nl-NL', {
                          day: 'numeric',
                          month: 'long',
                          year: 'numeric',
                        })}
                      </>
                    ) : (
                      'Datum niet beschikbaar'
                    )}
                  </p>
                </div>

                {/* Grid Container */}
                {totalDays > 0 ? (
                  <div className="w-full">
                    <div
                      className="grid w-full"
                      style={{
                        gridTemplateColumns: gridTemplateCols,
                        gridTemplateRows: '40px repeat(4, 80px)',
                        borderLeft: `1px solid ${headerBackgroundColor || '#000000'}`,
                      }}
                    >
                      {/* ACHTERGROND KOLOMMEN (Datum Headers) */}
                      {days.map((day, index) => {
                        const isLast = index === days.length - 1;
                        const dateStr = toYMD(day);
                        const isImportant = importantDates.has(dateStr);
                        const dayStr = day
                          .toLocaleDateString('nl-NL', { day: '2-digit', month: 'short' })
                          .toLowerCase();

                        return (
                          <div
                            key={index}
                            className="relative flex h-full flex-col items-center pt-2"
                            style={{
                              backgroundColor: backgroundColor || '#f3f4f6',
                              gridRow: '1 / span 5',
                              gridColumn: index + 1,
                              borderRight: isLast
                                ? 'none'
                                : `1px solid ${headerBackgroundColor || '#000000'}`,
                            }}
                          >
                            {/* Datum Label: alleen tonen als belangrijk */}
                            {isImportant && (
                              <span className="mb-2 text-sm font-semibold whitespace-nowrap opacity-70">
                                {dayStr}
                              </span>
                            )}
                          </div>
                        );
                      })}

                      {/* ------------------------------------------------------------------ */}
                      {/* RIJ 2: VLUCHTEN */}
                      {/* ------------------------------------------------------------------ */}
                      {days.map((day, dayIndex) => {
                        const dayStr = toYMD(day);

                        // Filter alle heenvluchten op deze dag (gebruik departure_time datum)
                        const dailyHeenFlights =
                          flights?.filter((flight: FlightItem) => {
                            if (
                              flight.flight_type !== 'heen' &&
                              flight.flight_type !== 'heenreis'
                            ) {
                              return false;
                            }
                            // Gebruik flight_date als die bestaat, anders startdatum
                            const flightDate = flight.flight_date || startDate;
                            return flightDate ? toYMD(flightDate) === dayStr : false;
                          }) || [];

                        // Filter alle terugvluchten op deze dag (gebruik departure_time datum)
                        const dailyTerugFlights =
                          flights?.filter((flight: FlightItem) => {
                            if (
                              flight.flight_type !== 'terug' &&
                              flight.flight_type !== 'terugreis'
                            ) {
                              return false;
                            }
                            // Gebruik flight_date als die bestaat, anders einddatum
                            const flightDate = flight.flight_date || endDate;
                            return flightDate ? toYMD(flightDate) === dayStr : false;
                          }) || [];

                        const pos = startDate
                          ? getGridPosition(startDate, dayStr)
                          : { colStart: 1, colSpan: 1 };

                        return (
                          <div
                            key={`flights-day-${dayIndex}`}
                            className="relative"
                            style={{ gridColumn: `${pos.colStart} / span 1`, gridRow: '2' }}
                          >
                            <div className="flex flex-col gap-1">
                              {/* Heenvluchten voor deze dag */}
                              {dailyHeenFlights.map((_flight: FlightItem, i: number) => (
                                <div
                                  key={`flight-heen-${dayIndex}-${i}`}
                                  className="relative z-10 mx-2 my-1 flex cursor-default items-center gap-2 overflow-hidden rounded-lg px-3 py-2 text-sm leading-tight font-bold text-white shadow-sm transition-all hover:scale-[1.02]"
                                  style={{ backgroundColor: buttonColor || '#000' }}
                                >
                                  {/* Plane Icon */}
                                  <Image
                                    src="/travel/heenvlucht.png"
                                    alt="Vlucht"
                                    width={16}
                                    height={16}
                                    className="h-4 w-4 shrink-0 brightness-0 invert"
                                  />
                                  <span>
                                    Heenvlucht{dailyHeenFlights.length > 1 ? ` ${i + 1}` : ''}
                                  </span>
                                </div>
                              ))}

                              {/* Terugvluchten voor deze dag */}
                              {dailyTerugFlights.map((_flight: FlightItem, i: number) => (
                                <div
                                  key={`flight-terug-${dayIndex}-${i}`}
                                  className="relative z-10 mx-2 my-1 flex cursor-default items-center gap-2 overflow-hidden rounded-lg px-3 py-2 text-sm leading-tight font-bold text-white shadow-sm transition-all hover:scale-[1.02]"
                                  style={{ backgroundColor: buttonColor || '#000' }}
                                >
                                  {/* Plane Icon */}
                                  <Image
                                    src="/travel/terugvlucht.png"
                                    alt="Vlucht"
                                    width={16}
                                    height={16}
                                    className="h-4 w-4 shrink-0 brightness-0 invert"
                                  />
                                  <span>
                                    Terugvlucht{dailyTerugFlights.length > 1 ? ` ${i + 1}` : ''}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })}

                      {/* ------------------------------------------------------------------ */}
                      {/* RIJ 3: VERBLIJF (ACCOMMODATIES) */}
                      {/* ------------------------------------------------------------------ */}
                      {accommodations?.map((acc: AccommodationItem, i: number) => {
                        if (!acc.check_in_date) {
                          return null;
                        }
                        const pos = startDate
                          ? getGridPosition(startDate, acc.check_in_date, acc.check_out_date)
                          : { colStart: 1, colSpan: 1 };

                        // Bereken nachten
                        const start = new Date(acc.check_in_date!);
                        const end = new Date(acc.check_out_date || acc.check_in_date!);
                        const nights = Math.round(
                          (end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24),
                        );

                        return (
                          <div
                            key={`stay-${i}`}
                            className="relative z-10 mx-2 my-1 flex cursor-default items-start gap-2 overflow-hidden rounded-lg px-3 py-2 text-sm leading-tight text-white shadow-sm transition-all hover:scale-[1.02]"
                            style={{
                              gridColumn: `${pos.colStart} / span ${pos.colSpan}`,
                              gridRow: '3',
                              backgroundColor: buttonColor || '#000',
                            }}
                          >
                            {/* Icoon iets omlaag voor alignment met multiline text */}
                            <div className="mt-0.5 shrink-0">
                              <Image
                                src="/travel/verblijf.png"
                                alt="Verblijf"
                                width={16}
                                height={16}
                                className="h-4 w-4 brightness-0 invert"
                              />
                            </div>

                            <div className="flex flex-col">
                              <span className="font-bold">Verblijf in {acc.hotel_name}</span>
                              <span className="font-medium opacity-90">{nights} nachten</span>
                            </div>
                          </div>
                        );
                      })}

                      {/* ------------------------------------------------------------------ */}
                      {/* RIJ 4: TRANSPORT (ALLEEN HOTEL > HOTEL) */}
                      {/* ------------------------------------------------------------------ */}
                      {days.map((day, dayIndex) => {
                        const dayStr = toYMD(day);

                        // Filter alle intercity transport items op deze dag
                        const dailyTransports =
                          transport?.filter((item: TransportItem) => {
                            if (!item.transport_date) {
                              return false;
                            }
                            if (!isIntercityTransport(item)) {
                              return false;
                            }
                            return toYMD(item.transport_date) === dayStr;
                          }) || [];

                        if (dailyTransports.length === 0) {
                          return null;
                        }

                        const pos = startDate
                          ? getGridPosition(startDate, dayStr)
                          : { colStart: 1, colSpan: 1 };

                        return (
                          <div
                            key={`transport-day-${dayIndex}`}
                            className="relative"
                            style={{ gridColumn: `${pos.colStart} / span 1`, gridRow: '4' }}
                          >
                            <div className="flex flex-col gap-1">
                              {dailyTransports.map((trans: TransportItem, i: number) => {
                                // 1. Datum strings normaliseren (eerste 10 karakters: YYYY-MM-DD)
                                const transDateStr = String(trans.transport_date).substring(0, 10);

                                // 2. Zoek Origin (Hotel waar check-out == transport datum)
                                const originAcc = accommodations?.find((acc: AccommodationItem) => {
                                  if (!acc.check_out_date) {
                                    return false;
                                  }
                                  return (
                                    String(acc.check_out_date).substring(0, 10) === transDateStr
                                  );
                                });

                                // 3. Zoek Destination (Hotel waar check-in == transport datum)
                                const destAcc = accommodations?.find((acc: AccommodationItem) => {
                                  if (!acc.check_in_date) {
                                    return false;
                                  }
                                  return (
                                    String(acc.check_in_date).substring(0, 10) === transDateStr
                                  );
                                });

                                // 4. Bepaal namen (Prioriteit: City uit DB -> "Stad onbekend" (debug) -> Hotelnaam -> Fallback parsing)
                                // We gebruiken 'trim()' om zeker te zijn dat leestekens geen issues geven
                                const fromCity = resolveAccCity(originAcc);
                                const toCity = resolveAccCity(destAcc);

                                let routeLabel: string;

                                if (fromCity && toCity) {
                                  // Happy flow: We hebben beide accommodaties gevonden
                                  routeLabel = `Reis van ${fromCity} naar ${toCity}`;
                                } else {
                                  // Fallback: Als match mislukt, probeer de route_name te parsen
                                  // Verwijder "Station " uit de naam voor nettere weergave en gebruik → in plaats van >
                                  const cleanedRoute = (trans.route_name || '')
                                    .replace(/Station\s+/gi, '')
                                    .replace(/\s*>\s*/g, ' → ')
                                    .replace(/Hotel\s+/gi, '');
                                  const parts = cleanedRoute.split(/→/);
                                  const rawFrom = parts[0]?.trim() || 'Start';
                                  const rawTo = parts[1]?.trim() || 'Eind';
                                  routeLabel = `Reis van ${fromCity || rawFrom} naar ${toCity || rawTo}`;
                                }

                                return (
                                  <div
                                    key={`trans-${dayIndex}-${i}`}
                                    className="relative z-10 mx-2 my-1 flex cursor-default items-center gap-2 overflow-hidden rounded-lg px-3 py-2 text-sm leading-tight font-bold text-white shadow-sm transition-all hover:scale-[1.02]"
                                    style={{ backgroundColor: buttonColor || '#000' }}
                                  >
                                    {/* Transport Icon */}
                                    <Image
                                      src={
                                        trans.transport_type &&
                                        trans.transport_type.toLowerCase() === 'trein'
                                          ? '/travel/trein.png'
                                          : '/travel/bus.png'
                                      }
                                      alt="Transport"
                                      width={16}
                                      height={16}
                                      className="h-4 w-4 shrink-0 brightness-0 invert"
                                    />
                                    <span>{routeLabel}</span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}

                      {/* ------------------------------------------------------------------ */}
                      {/* RIJ 5: UMRAH ACTIVITEIT */}
                      {/* ------------------------------------------------------------------ */}
                      {activities
                        ?.filter(
                          (activity: ActivityItem) =>
                            activity.naam && activity.naam.toLowerCase().includes('umrah'),
                        )
                        .map((act: ActivityItem, i: number) => {
                          if (!act.datum) {
                            return null;
                          }
                          const pos = startDate
                            ? getGridPosition(startDate, act.datum)
                            : { colStart: 1, colSpan: 1 };
                          return (
                            <div
                              key={`act-${i}`}
                              className="relative z-10 mx-2 my-1 flex cursor-default items-center gap-2 overflow-hidden rounded-lg px-3 py-2 text-sm leading-tight font-bold text-white shadow-sm transition-all hover:scale-[1.02]"
                              style={{
                                gridColumn: `${pos.colStart} / span 1`,
                                gridRow: '5',
                                backgroundColor: buttonColor || '#000',
                              }}
                            >
                              {/* Umrah Icon */}
                              <Image
                                src="/travel/umrah.png"
                                alt="Umrah"
                                width={16}
                                height={16}
                                className="h-4 w-4 shrink-0 brightness-0 invert"
                              />
                              <span>Verrichten van de Umrah</span>
                            </div>
                          );
                        })}
                    </div>
                  </div>
                ) : (
                  <div className="flex h-64 w-full items-center justify-center rounded-2xl border-2 border-dashed border-gray-200 bg-gray-50">
                    <span className="font-medium text-gray-400">Geen datum beschikbaar</span>
                  </div>
                )}
              </div>
            )}

            {/* --- TERUG KNOP (Alleen Stap 2) --- */}
            {/* Staat BOVEN de grid zodat kolommen uitgelijnd blijven */}
            {bookingStep === 2 && (
              <div className="mb-6">
                <button
                  onClick={() => {
                    setBookingStep(1);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="flex items-center gap-2 px-1 text-lg font-bold text-gray-500 transition-colors hover:text-gray-900"
                >
                  {/* Chevron Left Icon */}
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
                  >
                    <path d="m15 18-6-6 6-6" />
                  </svg>
                  Terug naar overzicht
                </button>
              </div>
            )}

            {/* DE MAIN GRID (Begint altijd op dezelfde hoogte) */}
            <div className="mb-24 grid w-full grid-cols-1 items-start gap-8 lg:grid-cols-5">
              {/* LINKER KOLOM (60% - col-span-3) */}
              <div className={`flex flex-col lg:col-span-3 ${bookingStep === 1 ? '' : 'h-full'}`}>
                {bookingStep === 1 ? (
                  <>
                    {/* STAP 1: Selectie (Personen/Kamers/Extra's) */}
                    <div className="space-y-12">
                      {/* 1. Aantal personen component */}
                      <div className="mb-12">
                        <PersonsSection
                          personsConfig={personsConfig}
                          textColor={textColor}
                          secondaryColor={secondaryColor}
                          backgroundColor={backgroundColor}
                          travelers={travelers}
                          updateTraveler={updateTraveler}
                          isVolgeboekt={isVolgeboekt}
                          trackEvent={trackEvent}
                        />
                      </div>

                      {/* 2. Kamerkeuze en Extra's */}
                      {/* 2. Kamerkeuze component */}
                      <RoomSelectionSection
                        roomtypes={roomtypes}
                        textColor={textColor}
                        secondaryColor={secondaryColor}
                        backgroundColor={backgroundColor}
                        buttonColor={buttonColor}
                        selectedRooms={selectedRooms}
                        updateRoom={handleRoomChange}
                        isVolgeboekt={isVolgeboekt}
                        trackEvent={trackEvent}
                      />

                      {/* 3. Extra's component */}
                      <ExtrasSection
                        extras={extras}
                        textColor={textColor}
                        secondaryColor={secondaryColor}
                        backgroundColor={backgroundColor}
                        buttonColor={buttonColor}
                        selectedExtras={selectedExtras}
                        updateExtra={updateExtra}
                        isVolgeboekt={isVolgeboekt}
                        trackEvent={trackEvent}
                      />
                    </div>
                  </>
                ) : (
                  <>
                    {/* STAP 2: Gegevens invullen (ZONDER Terug knop hierin!) */}
                    {/* Formulier Container */}
                    <div className="flex min-h-0 flex-1 flex-col rounded-[32px] border border-gray-100/50 bg-white p-8 shadow-sm">
                      {/* Header */}
                      <h2 className="mb-6 text-2xl font-bold text-gray-900">
                        Gegevens hoofdboeker
                      </h2>

                      {/* Waarschuwingsblok */}
                      <div className="mb-8 flex items-start gap-4 rounded-xl bg-[#F9F4E8] p-6">
                        <TriangleAlert className="h-8 w-8 shrink-0 text-[#B89B5F]" />
                        <div>
                          <p className="font-bold text-gray-900">Let op!</p>
                          <p className="text-gray-700">
                            De gegevens moeten overeenkomen met de gegevens op uw paspoort!
                          </p>
                        </div>
                      </div>

                      {/* Formulier */}

                      <div className="space-y-6">
                        {/* Aanhef: Radio buttons */}
                        <div className="grid grid-cols-[30%_70%] items-start gap-4">
                          <label className="pt-3 font-bold text-gray-700">Aanhef</label>
                          <div className="flex flex-col">
                            <div className="flex gap-6">
                              <label className="flex cursor-pointer items-center">
                                <input
                                  type="radio"
                                  name="aanhef"
                                  value="heer"
                                  checked={aanhef === 'heer'}
                                  onChange={() => {
                                    setAanhef('heer');
                                    setValidationErrors((prev) => ({ ...prev, aanhef: '' }));
                                    // Track interaction_details_form on first interaction
                                    if (!hasTrackedFormInteraction.current && trackEvent) {
                                      hasTrackedFormInteraction.current = true;
                                      trackEvent('interaction_details_form', {
                                        field: 'aanhef',
                                      }).catch(() => {});
                                    }
                                  }}
                                  className="sr-only"
                                />
                                <div
                                  className={`mr-3 flex h-5 w-5 items-center justify-center rounded-full border-2 ${
                                    aanhef === 'heer' ? 'border-[#C5A065]' : 'border-gray-300'
                                  }`}
                                >
                                  {aanhef === 'heer' && (
                                    <div className="h-3 w-3 rounded-full bg-[#C5A065]"></div>
                                  )}
                                </div>
                                <span className="text-gray-700">De heer</span>
                              </label>
                              <label className="flex cursor-pointer items-center">
                                <input
                                  type="radio"
                                  name="aanhef"
                                  value="mevrouw"
                                  checked={aanhef === 'mevrouw'}
                                  onChange={() => {
                                    setAanhef('mevrouw');
                                    setValidationErrors((prev) => ({ ...prev, aanhef: '' }));
                                    // Track interaction_details_form on first interaction
                                    if (!hasTrackedFormInteraction.current && trackEvent) {
                                      hasTrackedFormInteraction.current = true;
                                      trackEvent('interaction_details_form', {
                                        field: 'aanhef',
                                      }).catch(() => {});
                                    }
                                  }}
                                  className="sr-only"
                                />
                                <div
                                  className={`mr-3 flex h-5 w-5 items-center justify-center rounded-full border-2 ${
                                    aanhef === 'mevrouw' ? 'border-[#C5A065]' : 'border-gray-300'
                                  }`}
                                >
                                  {aanhef === 'mevrouw' && (
                                    <div className="h-3 w-3 rounded-full bg-[#C5A065]"></div>
                                  )}
                                </div>
                                <span className="text-gray-700">Mevrouw</span>
                              </label>
                            </div>
                            {validationErrors.aanhef && (
                              <p className="mt-1 text-sm text-red-600">{validationErrors.aanhef}</p>
                            )}
                          </div>
                        </div>

                        {/* Voornaam */}
                        <div className="grid grid-cols-[30%_70%] items-start gap-4">
                          <label className="pt-3 font-bold text-gray-700">Voornaam</label>
                          <div className="flex flex-col">
                            <input
                              type="text"
                              value={voornaam}
                              onChange={(e) => {
                                setVoornaam(e.target.value);
                                setValidationErrors((prev) => ({ ...prev, voornaam: '' }));
                                // Track interaction_details_form on first interaction
                                if (!hasTrackedFormInteraction.current && trackEvent) {
                                  hasTrackedFormInteraction.current = true;
                                  trackEvent('interaction_details_form', {
                                    field: 'voornaam',
                                  }).catch(() => {});
                                }
                              }}
                              onFocus={() => {
                                // Track interaction_details_form on first focus
                                if (!hasTrackedFormInteraction.current && trackEvent) {
                                  hasTrackedFormInteraction.current = true;
                                  trackEvent('interaction_details_form', {
                                    field: 'voornaam',
                                  }).catch(() => {});
                                }
                              }}
                              placeholder="Voer uw voornaam in"
                              className={`w-full rounded-lg border-0 px-4 py-3 text-gray-900 placeholder:text-gray-400 focus:ring-2 focus:ring-[#C5A065] focus:outline-none ${
                                validationErrors.voornaam ? 'ring-2 ring-red-500' : ''
                              }`}
                              style={{ backgroundColor: headerBackgroundColor || '#F3F1EC' }}
                            />
                            {validationErrors.voornaam && (
                              <p className="mt-1 text-sm text-red-600">
                                {validationErrors.voornaam}
                              </p>
                            )}
                          </div>
                        </div>

                        {/* Achternaam */}
                        <div className="grid grid-cols-[30%_70%] items-start gap-4">
                          <label className="pt-3 font-bold text-gray-700">Achternaam</label>
                          <div className="flex flex-col">
                            <input
                              type="text"
                              value={achternaam}
                              onChange={(e) => {
                                setAchternaam(e.target.value);
                                setValidationErrors((prev) => ({ ...prev, achternaam: '' }));
                                // Track interaction_details_form on first interaction
                                if (!hasTrackedFormInteraction.current && trackEvent) {
                                  hasTrackedFormInteraction.current = true;
                                  trackEvent('interaction_details_form', {
                                    field: 'achternaam',
                                  }).catch(() => {});
                                }
                              }}
                              onFocus={() => {
                                // Track interaction_details_form on first focus
                                if (!hasTrackedFormInteraction.current && trackEvent) {
                                  hasTrackedFormInteraction.current = true;
                                  trackEvent('interaction_details_form', {
                                    field: 'achternaam',
                                  }).catch(() => {});
                                }
                              }}
                              placeholder="Voer uw achternaam in"
                              className={`w-full rounded-lg border-0 px-4 py-3 text-gray-900 placeholder:text-gray-400 focus:ring-2 focus:ring-[#C5A065] focus:outline-none ${
                                validationErrors.achternaam ? 'ring-2 ring-red-500' : ''
                              }`}
                              style={{ backgroundColor: headerBackgroundColor || '#F3F1EC' }}
                            />
                            {validationErrors.achternaam && (
                              <p className="mt-1 text-sm text-red-600">
                                {validationErrors.achternaam}
                              </p>
                            )}
                          </div>
                        </div>

                        {/* Adres */}
                        <div className="grid grid-cols-[30%_70%] items-start gap-4">
                          <label className="pt-3 font-bold text-gray-700">Adres</label>
                          <div className="flex flex-col">
                            <input
                              type="text"
                              value={adres}
                              onChange={(e) => {
                                setAdres(e.target.value);
                                setValidationErrors((prev) => ({ ...prev, adres: '' }));
                                // Track interaction_details_form on first interaction
                                if (!hasTrackedFormInteraction.current && trackEvent) {
                                  hasTrackedFormInteraction.current = true;
                                  trackEvent('interaction_details_form', { field: 'adres' }).catch(
                                    () => {},
                                  );
                                }
                              }}
                              onFocus={() => {
                                // Track interaction_details_form on first focus
                                if (!hasTrackedFormInteraction.current && trackEvent) {
                                  hasTrackedFormInteraction.current = true;
                                  trackEvent('interaction_details_form', { field: 'adres' }).catch(
                                    () => {},
                                  );
                                }
                              }}
                              placeholder="Voer uw adres in"
                              className={`w-full rounded-lg border-0 px-4 py-3 text-gray-900 placeholder:text-gray-400 focus:ring-2 focus:ring-[#C5A065] focus:outline-none ${
                                validationErrors.adres ? 'ring-2 ring-red-500' : ''
                              }`}
                              style={{ backgroundColor: headerBackgroundColor || '#F3F1EC' }}
                            />
                            {validationErrors.adres && (
                              <p className="mt-1 text-sm text-red-600">{validationErrors.adres}</p>
                            )}
                          </div>
                        </div>

                        {/* Postcode */}
                        <div className="grid grid-cols-[30%_70%] items-start gap-4">
                          <label className="pt-3 font-bold text-gray-700">Postcode</label>
                          <div className="flex flex-col">
                            <input
                              type="text"
                              value={postcode}
                              onChange={(e) => {
                                setPostcode(e.target.value);
                                setValidationErrors((prev) => ({ ...prev, postcode: '' }));
                              }}
                              placeholder="Voer uw postcode in"
                              className={`w-full rounded-lg border-0 px-4 py-3 text-gray-900 placeholder:text-gray-400 focus:ring-2 focus:ring-[#C5A065] focus:outline-none ${
                                validationErrors.postcode ? 'ring-2 ring-red-500' : ''
                              }`}
                              style={{ backgroundColor: headerBackgroundColor || '#F3F1EC' }}
                            />
                            {validationErrors.postcode && (
                              <p className="mt-1 text-sm text-red-600">
                                {validationErrors.postcode}
                              </p>
                            )}
                          </div>
                        </div>

                        {/* Plaats */}
                        <div className="grid grid-cols-[30%_70%] items-start gap-4">
                          <label className="pt-3 font-bold text-gray-700">Plaats</label>
                          <div className="flex flex-col">
                            <input
                              type="text"
                              value={plaats}
                              onChange={(e) => {
                                setPlaats(e.target.value);
                                setValidationErrors((prev) => ({ ...prev, plaats: '' }));
                              }}
                              placeholder="Voer uw plaats in"
                              className={`w-full rounded-lg border-0 px-4 py-3 text-gray-900 placeholder:text-gray-400 focus:ring-2 focus:ring-[#C5A065] focus:outline-none ${
                                validationErrors.plaats ? 'ring-2 ring-red-500' : ''
                              }`}
                              style={{ backgroundColor: headerBackgroundColor || '#F3F1EC' }}
                            />
                            {validationErrors.plaats && (
                              <p className="mt-1 text-sm text-red-600">{validationErrors.plaats}</p>
                            )}
                          </div>
                        </div>

                        {/* Land */}
                        <div className="grid grid-cols-[30%_70%] items-start gap-4">
                          <label className="pt-3 font-bold text-gray-700">Land</label>
                          <div className="flex flex-col">
                            <SearchableSelect
                              value={land}
                              onChange={(value) => {
                                setLand(typeof value === 'string' ? value : '');
                                setValidationErrors((prev) => ({
                                  ...prev,
                                  land: '',
                                  postcode: '',
                                }));
                              }}
                              options={COUNTRIES}
                              placeholder="Selecteer uw land"
                              className={`w-full rounded-lg px-4 py-3 text-gray-900 placeholder:text-gray-400 focus:ring-2 focus:ring-[#C5A065] focus:outline-none ${
                                validationErrors.land ? 'ring-2 ring-red-500' : ''
                              }`}
                              style={{
                                backgroundColor: headerBackgroundColor || '#F3F1EC',
                                border: 'none',
                              }}
                              required
                            />
                            {validationErrors.land && (
                              <p className="mt-1 text-sm text-red-600">{validationErrors.land}</p>
                            )}
                          </div>
                        </div>

                        {/* Geboortedatum */}
                        <div className="grid grid-cols-[30%_70%] items-start gap-4">
                          <label className="pt-3 font-bold text-gray-700">Geboortedatum</label>
                          <div className="flex flex-col">
                            <input
                              type="date"
                              value={geboortedatum}
                              onChange={(e) => {
                                setGeboortedatum(e.target.value);
                                setValidationErrors((prev) => ({ ...prev, geboortedatum: '' }));
                              }}
                              className={`w-full rounded-lg border-0 px-4 py-3 text-gray-900 placeholder:text-gray-400 focus:ring-2 focus:ring-[#C5A065] focus:outline-none ${
                                validationErrors.geboortedatum ? 'ring-2 ring-red-500' : ''
                              }`}
                              style={{ backgroundColor: headerBackgroundColor || '#F3F1EC' }}
                            />
                            {validationErrors.geboortedatum && (
                              <p className="mt-1 text-sm text-red-600">
                                {validationErrors.geboortedatum}
                              </p>
                            )}
                          </div>
                        </div>

                        {/* Telefoon */}
                        <div className="grid grid-cols-[30%_70%] items-start gap-4">
                          <label className="pt-3 font-bold text-gray-700">Telefoon</label>
                          <div className="flex flex-col">
                            <input
                              type="tel"
                              value={telefoon}
                              onChange={(e) => {
                                setTelefoon(e.target.value);
                                setValidationErrors((prev) => ({ ...prev, telefoon: '' }));
                              }}
                              placeholder="Voer uw telefoonnummer in"
                              className={`w-full rounded-lg border-0 px-4 py-3 text-gray-900 placeholder:text-gray-400 focus:ring-2 focus:ring-[#C5A065] focus:outline-none ${
                                validationErrors.telefoon ? 'ring-2 ring-red-500' : ''
                              }`}
                              style={{ backgroundColor: headerBackgroundColor || '#F3F1EC' }}
                            />
                            {validationErrors.telefoon && (
                              <p className="mt-1 text-sm text-red-600">
                                {validationErrors.telefoon}
                              </p>
                            )}
                          </div>
                        </div>

                        {/* E-mailadres */}
                        <div className="grid grid-cols-[30%_70%] items-start gap-4">
                          <label className="pt-3 font-bold text-gray-700">E-mailadres</label>
                          <div className="flex flex-col">
                            <input
                              type="email"
                              value={emailadres}
                              onChange={(e) => {
                                setEmailadres(e.target.value);
                                setValidationErrors((prev) => ({ ...prev, emailadres: '' }));
                              }}
                              placeholder="Voer uw e-mailadres in"
                              className={`w-full rounded-lg border-0 px-4 py-3 text-gray-900 placeholder:text-gray-400 focus:ring-2 focus:ring-[#C5A065] focus:outline-none ${
                                validationErrors.emailadres ? 'ring-2 ring-red-500' : ''
                              }`}
                              style={{ backgroundColor: headerBackgroundColor || '#F3F1EC' }}
                            />
                            {validationErrors.emailadres && (
                              <p className="mt-1 text-sm text-red-600">
                                {validationErrors.emailadres}
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </div>

              {/* RECHTER KOLOM (40% - col-span-2) */}
              <div className={`flex flex-col lg:col-span-2 ${bookingStep === 1 ? '' : 'h-full'}`}>
                <BookingSummary
                  tripName={tripName}
                  startDate={startDate ?? null}
                  endDate={endDate ?? null}
                  durationDays={durationDays}
                  personsConfig={personsConfig ?? null}
                  travelers={travelers}
                  roomtypes={roomtypes ?? []}
                  selectedRooms={selectedRooms}
                  extras={extras ?? []}
                  selectedExtras={selectedExtras}
                  backgroundColor={backgroundColor}
                  buttonColor={buttonColor}
                  textColor={textColor}
                  headerBackgroundColor={headerBackgroundColor}
                  depositEnabled={depositEnabled}
                  depositPercentage={depositPercentage}
                  totalTravelers={getTotalTravelers()}
                  totalSelectedSpots={getTotalSelectedSpots()}
                  bookingStep={bookingStep}
                  setBookingStep={setBookingStep}
                  paymentRegulation={paymentRegulation}
                  setPaymentRegulation={setPaymentRegulation}
                  tripId={tripId || ''}
                  organisationId={organisationId || ''}
                  discountCodeId={discountCodeId}
                  discountAmount={discountAmount}
                  setDiscountCodeId={setDiscountCodeId}
                  setDiscountAmount={setDiscountAmount}
                  isSoldOut={isVolgeboekt}
                  trackEvent={trackEvent}
                />
              </div>
            </div>

            {/* Betaal & Bevestig Sectie (Alleen Stap 2, Volledige Breedte) */}
            {bookingStep === 2 && (
              <div className="mt-12 mb-24 w-full">
                <div className="flex flex-col items-start justify-between gap-12 rounded-[32px] border border-gray-100 bg-white p-10 shadow-sm lg:flex-row">
                  {/* Linkerkant: Betaalopties */}
                  <div className="flex-1">
                    <h3 className="mb-6 text-xl font-bold text-gray-900">Betaalmethode</h3>
                    <div className="space-y-4">
                      {/* iDEAL */}
                      {(paymentProviders.ideal ||
                        paymentProviders.IDEAL ||
                        paymentProviders.ideal_payment) && (
                        <label className="flex cursor-pointer items-center">
                          <input
                            type="radio"
                            name="paymentMethod"
                            value="ideal"
                            checked={paymentProvider === 'ideal'}
                            onChange={() => {
                              setPaymentProvider('ideal');
                              // Track interaction_payment_method
                              if (trackEvent) {
                                trackEvent('interaction_payment_method', { method: 'ideal' }).catch(
                                  () => {},
                                );
                              }
                            }}
                            className="sr-only"
                          />
                          <div
                            className={`mr-3 flex h-5 w-5 items-center justify-center rounded-full border-2 ${
                              paymentProvider === 'ideal'
                                ? `border-[${buttonColor || '#C5A065'}]`
                                : 'border-gray-300'
                            }`}
                            style={
                              paymentProvider === 'ideal'
                                ? { borderColor: buttonColor || '#C5A065' }
                                : {}
                            }
                          >
                            {paymentProvider === 'ideal' && (
                              <div
                                className="h-3 w-3 rounded-full"
                                style={{ backgroundColor: buttonColor || '#C5A065' }}
                              />
                            )}
                          </div>
                          <span
                            className={`${paymentProvider === 'ideal' ? 'font-bold text-black' : 'text-gray-500'}`}
                          >
                            iDEAL
                          </span>
                          <Image
                            src="/logos/ideal_icon.png"
                            alt="iDEAL"
                            width={24}
                            height={24}
                            className="ml-3"
                          />
                        </label>
                      )}

                      {/* Bancontact */}
                      {(paymentProviders.bancontact ||
                        paymentProviders.Bancontact ||
                        paymentProviders.bancontact_payment) && (
                        <label className="flex cursor-pointer items-center">
                          <input
                            type="radio"
                            name="paymentMethod"
                            value="bancontact"
                            checked={paymentProvider === 'bancontact'}
                            onChange={() => {
                              setPaymentProvider('bancontact');
                              // Track interaction_payment_method
                              if (trackEvent) {
                                trackEvent('interaction_payment_method', {
                                  method: 'bancontact',
                                }).catch(() => {});
                              }
                            }}
                            className="sr-only"
                          />
                          <div
                            className={`mr-3 flex h-5 w-5 items-center justify-center rounded-full border-2 ${
                              paymentProvider === 'bancontact'
                                ? `border-[${buttonColor || '#C5A065'}]`
                                : 'border-gray-300'
                            }`}
                            style={
                              paymentProvider === 'bancontact'
                                ? { borderColor: buttonColor || '#C5A065' }
                                : {}
                            }
                          >
                            {paymentProvider === 'bancontact' && (
                              <div
                                className="h-3 w-3 rounded-full"
                                style={{ backgroundColor: buttonColor || '#C5A065' }}
                              />
                            )}
                          </div>
                          <span
                            className={`${paymentProvider === 'bancontact' ? 'font-bold text-black' : 'text-gray-500'}`}
                          >
                            Bancontact
                          </span>
                          <Image
                            src="/logos/bancontact_logo.png"
                            alt="Bancontact"
                            width={24}
                            height={24}
                            className="ml-3"
                          />
                        </label>
                      )}

                      {/* Credit-/Debetkaarten */}
                      {(paymentProviders.credit_card ||
                        paymentProviders.credit_debit ||
                        paymentProviders['credit-/debetkaarten_(eer)'] ||
                        paymentProviders.creditcard ||
                        paymentProviders.credit__debetkaarten__eer_) && (
                        <label className="flex cursor-pointer items-center">
                          <input
                            type="radio"
                            name="paymentMethod"
                            value="creditcard"
                            checked={paymentProvider === 'creditcard'}
                            onChange={() => {
                              setPaymentProvider('creditcard');
                              // Track interaction_payment_method
                              if (trackEvent) {
                                trackEvent('interaction_payment_method', {
                                  method: 'creditcard',
                                }).catch(() => {});
                              }
                            }}
                            className="sr-only"
                          />
                          <div
                            className={`mr-3 flex h-5 w-5 items-center justify-center rounded-full border-2 ${
                              paymentProvider === 'creditcard'
                                ? `border-[${buttonColor || '#C5A065'}]`
                                : 'border-gray-300'
                            }`}
                            style={
                              paymentProvider === 'creditcard'
                                ? { borderColor: buttonColor || '#C5A065' }
                                : {}
                            }
                          >
                            {paymentProvider === 'creditcard' && (
                              <div
                                className="h-3 w-3 rounded-full"
                                style={{ backgroundColor: buttonColor || '#C5A065' }}
                              />
                            )}
                          </div>
                          <span
                            className={`${paymentProvider === 'creditcard' ? 'font-bold text-black' : 'text-gray-500'}`}
                          >
                            Credit-/Debetkaarten
                          </span>
                          <div className="ml-3 flex items-center gap-2">
                            <Image
                              src="/logos/mastercard_icon.png"
                              alt="Mastercard"
                              width={24}
                              height={24}
                              className="object-contain"
                            />
                            <Image
                              src="/logos/visa_icon.png"
                              alt="Visa"
                              width={24}
                              height={14}
                              className="object-contain"
                            />
                          </div>
                        </label>
                      )}

                      {/* Contant betalen */}
                      {(paymentProviders.cash ||
                        paymentProviders.contant_betaling ||
                        paymentProviders.contante_betaling ||
                        paymentProviders['contante_betaling']) && (
                        <label className="flex cursor-pointer items-center">
                          <input
                            type="radio"
                            name="paymentMethod"
                            value="cash"
                            checked={paymentProvider === 'cash'}
                            onChange={() => {
                              setPaymentProvider('cash');
                              // Track interaction_payment_method
                              if (trackEvent) {
                                trackEvent('interaction_payment_method', { method: 'cash' }).catch(
                                  () => {},
                                );
                              }
                            }}
                            className="sr-only"
                          />
                          <div
                            className={`mr-3 flex h-5 w-5 items-center justify-center rounded-full border-2 ${
                              paymentProvider === 'cash'
                                ? `border-[${buttonColor || '#C5A065'}]`
                                : 'border-gray-300'
                            }`}
                            style={
                              paymentProvider === 'cash'
                                ? { borderColor: buttonColor || '#C5A065' }
                                : {}
                            }
                          >
                            {paymentProvider === 'cash' && (
                              <div
                                className="h-3 w-3 rounded-full"
                                style={{ backgroundColor: buttonColor || '#C5A065' }}
                              />
                            )}
                          </div>
                          <span
                            className={`${paymentProvider === 'cash' ? 'font-bold text-black' : 'text-gray-500'}`}
                          >
                            Contant betalen op kantoor
                          </span>
                          <Image
                            src="/logos/contant_icon.png"
                            alt="Contant betalen"
                            width={24}
                            height={24}
                            className="ml-3"
                          />
                        </label>
                      )}
                    </div>
                  </div>

                  {/* Rechterkant: Actie & Voorwaarden */}
                  <div className="w-full lg:w-[40%]">
                    {/* Privacy Tekst */}
                    <p className="mb-4 text-base text-gray-500">
                      Je persoonlijke gegevens zullen worden gebruikt om je bestelling te verwerken,
                      om je beleving op deze site te optimaliseren en voor andere doeleinden zoals
                      beschreven in onze{' '}
                      <a href="#" className="underline">
                        privacybeleid
                      </a>
                      .
                    </p>

                    {/* Voorwaarden Checkbox */}
                    <label className="mb-6 flex cursor-pointer items-start">
                      <input
                        type="checkbox"
                        checked={termsAccepted}
                        onChange={(e) => setTermsAccepted(e.target.checked)}
                        className="sr-only"
                      />
                      <div
                        className={`mt-0.5 mr-3 flex h-5 w-5 shrink-0 items-center justify-center rounded border-2 ${
                          termsAccepted ? `border-[${buttonColor || '#C5A065'}]` : 'border-gray-300'
                        }`}
                        style={
                          termsAccepted
                            ? {
                                borderColor: buttonColor || '#C5A065',
                                backgroundColor: buttonColor || '#C5A065',
                              }
                            : {}
                        }
                      >
                        {termsAccepted && (
                          <svg
                            className="h-4 w-4 text-white"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M5 13l4 4L19 7"
                            />
                          </svg>
                        )}
                      </div>
                      <span className="text-base text-gray-700">
                        Ik ga akkoord met de{' '}
                        <a href="#" className="underline">
                          algemene voorwaarden
                        </a>
                        .
                      </span>
                    </label>

                    {/* Boeken Knop */}
                    <button
                      className={`mt-6 flex w-full transform items-center justify-center gap-2 rounded-xl py-4 text-xl font-bold text-white shadow-lg transition-all active:scale-[0.99] ${
                        !termsAccepted || !paymentProvider || isBooking
                          ? 'cursor-not-allowed opacity-50'
                          : ''
                      }`}
                      style={{ backgroundColor: buttonColor || '#000' }}
                      disabled={!termsAccepted || !paymentProvider || isBooking}
                      onClick={handleBooking}
                    >
                      {isBooking ? (
                        <>
                          <Loader2 className="h-5 w-5 animate-spin" />
                          Verwerken...
                        </>
                      ) : (
                        'Boeken'
                      )}
                    </button>
                    {validationErrors.terms && (
                      <p className="mt-2 text-sm text-red-600">{validationErrors.terms}</p>
                    )}
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {/* CONTENT: REISINFORMATIE */}
        {activeTab === 'info' && (
          <div>
            <h2 className="mb-4 text-2xl font-bold">Reisinformatie</h2>
            <div className="prose max-w-none text-gray-600" style={{ fontSize: '20px' }}>
              {/* Render HTML content from longInfo if available */}
              {longInfo ? (
                <div
                  dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(longInfo) }}
                  style={{ fontSize: '20px' }}
                  className="[&_*]:text-[20px]"
                />
              ) : (
                <p>Geen extra informatie beschikbaar.</p>
              )}
            </div>
          </div>
        )}

        {/* CONTENT: FAQ */}
        {activeTab === 'faq' && (
          <div>
            <h2 className="mb-4 text-2xl font-bold">Veelgestelde vragen</h2>
            {/* Placeholder voor FAQ lijst */}
            {faq && Array.isArray(faq) && faq.length > 0 ? (
              <div className="space-y-6" style={{ fontSize: '20px' }}>
                {faq.map((item: FaqItem, index: number) => (
                  <div key={index} className="border-b border-gray-200 pb-4">
                    <h3 className="mb-2 font-semibold" style={{ fontSize: '20px' }}>
                      {item.question || `Vraag ${index + 1}`}
                    </h3>
                    <p className="text-gray-600">{item.answer || 'Geen antwoord beschikbaar.'}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p style={{ fontSize: '20px' }}>Geen veelgestelde vragen beschikbaar.</p>
            )}
          </div>
        )}
      </div>
    </>
  );
}
