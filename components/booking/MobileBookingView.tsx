'use client';

import { useEffect, useRef,useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';

import DOMPurify from 'dompurify';
import { ChevronLeft, Loader2, TriangleAlert } from 'lucide-react';
import { toast } from 'sonner';

import { COUNTRIES } from '@/lib/constants/countries';
import SearchableSelect from '@/components/ui/SearchableSelect';
import { useBookingAnalytics } from '@/hooks/useBookingAnalytics';

import type { DesktopBookingViewProps } from './DesktopBookingView';

import BookingSummary from '@/app/(public)/book/[orgSlug]/[tripSlug]/BookingSummary';

type Tab = 'booking' | 'info' | 'faq';

// Helper function to get array of days between start and end date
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

// Helper to convert date to YYYY-MM-DD string
const toYMD = (d: string | Date): string => {
  let date: Date;
  if (typeof d === 'string') {
    const [y, m, dayNum] = d.split('T')[0].split('-').map(Number);
    date = new Date(y, m - 1, dayNum, 12, 0, 0);
  } else {
    date = d;
  }
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

// Helper om te bepalen of transport intercity is (grote verplaatsing tussen steden)
const isIntercityTransport = (t: any) => {
  if (!t.route_name) {return false;}
  const lowerName = t.route_name.toLowerCase();
  const type = (t.transport_type || '').toLowerCase();

  // 1. Filter Airport transfers eruit
  if (lowerName.includes('airport') || lowerName.includes('luchthaven')) {return false;}

  // 2. Als het een TREIN is: Altijd tonen (dit is de rit tussen stations)
  if (type === 'trein') {return true;}

  // 3. Als het BUS (of overig) is:
  // Filter eruit als het een ritje naar het station is
  if (lowerName.includes('station')) {return false;}

  // 4. Wat overblijft is Hotel > Hotel busvervoer (Intercity)
  return true;
};

export default function MobileBookingView({
  trip,
  formattedStartDate,
  formattedEndDate,
  durationDays,
  headerImageUrl,
  secondaryColor,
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
  // Tab state
  const [activeTab, setActiveTab] = useState<Tab>('booking');

  // State voor travelers, rooms, extras
  const [travelers, setTravelers] = useState<Record<string, number>>({});
  const [selectedRooms, setSelectedRooms] = useState<Record<string, number>>({});
  const [selectedExtras, setSelectedExtras] = useState<Record<string, number>>({});

  // Booking Summary State
  const [bookingStep, setBookingStep] = useState<1 | 2>(1);
  const [paymentRegulation, setPaymentRegulation] = useState<'full' | 'deposit'>('full');
  const [discountCodeId, setDiscountCodeId] = useState<string | null>(null);
  const [discountAmount, setDiscountAmount] = useState<number>(0);

  // Form State (Exact als Desktop - Losse variabelen)
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Initialize analytics tracking
  const { trackEvent } = useBookingAnalytics(tripId || '');
  const hasTrackedFormInteraction = useRef(false);
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});
  const [aanhef, setAanhef] = useState<'heer' | 'mevrouw' | ''>('');
  const [voornaam, setVoornaam] = useState<string>('');
  const [achternaam, setAchternaam] = useState<string>('');
  const [adres, setAdres] = useState<string>('');
  const [postcode, setPostcode] = useState<string>('');
  const [plaats, setPlaats] = useState<string>('');
  const [land, setLand] = useState<string>('');
  const [geboortedatum, setGeboortedatum] = useState<string>('');
  const [telefoon, setTelefoon] = useState<string>('');
  const [emailadres, setEmailadres] = useState<string>('');
  const [paymentProvider, setPaymentProvider] = useState<string>('');
  const [termsAccepted, setTermsAccepted] = useState(false);

  // Form Data State (Match Desktop) - Voor backwards compatibility
  const formData = {
    gender: aanhef === 'heer' ? 'man' : aanhef === 'mevrouw' ? 'vrouw' : 'man',
    first_name: voornaam,
    last_name: achternaam,
    birthdate: geboortedatum,
    nationality: 'NL',
    address: adres,
    zipcode: postcode,
    city: plaats,
    country: land,
    email: emailadres,
    phone: telefoon,
    payment_method: paymentProvider,
    terms_accepted: termsAccepted,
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

    let parsed: any = personsConfig;
    if (typeof personsConfig === 'string') {
      try {
        parsed = JSON.parse(personsConfig);
      } catch (e) {
        return;
      }
    }

    if (Array.isArray(parsed)) {
      const filtered = parsed
        .filter((person: any) => person.active !== false)
        .sort((a: any, b: any) => {
          const orderA = a.sortOrder ?? a.order ?? 999;
          const orderB = b.sortOrder ?? b.order ?? 999;
          return orderA - orderB;
        });

      const initial: Record<string, number> = {};
      filtered.forEach((person: any) => {
        initial[person.name] = 0;
      });
      setTravelers(initial);
    }
  }, [personsConfig]);

  // Reset form interaction tracking when moving to step 2
  useEffect(() => {
    if (bookingStep === 2) {
      hasTrackedFormInteraction.current = false;
    }
  }, [bookingStep]);

  // --- LOGICA & VALIDATIE (Desktop Parity) ---

  // Helper: Telt alle reizigers behalve baby's (generaliseert voor custom types zoals Senioren, Gehandicapten, etc.)
  const getRelevantTravelersCount = (currentTravelers: Record<string, number>) => {
    // Loop door alle keys en tel alles op behalve keys die 'baby' bevatten (case-insensitive)
    return Object.entries(currentTravelers).reduce((acc, [key, count]) => {
      return key.toLowerCase().includes('baby') ? acc : acc + count;
    }, 0);
  };

  const updateTraveler = (name: string, delta: number) => {
    // 1. Bereken waarden vooraf
    const current = travelers[name] || 0;
    const newValue = current + delta;

    // Checks
    if (newValue < 0) {return;}

    // Validatie
    if (name.toLowerCase().includes('volwassen') && newValue < 1) {
      toast.error('Er moet minimaal 1 volwassene zijn.');
      return;
    }

    // 2. Tracking (Side Effect - Buiten de setter!)
    if (tripId && trackEvent) {
      // Track start
      if (newValue > 0 && current === 0) {
        trackEvent('interaction_start', { source: 'persons', personType: name }).catch(
          console.error,
        );
      }
      // Track interactie
      trackEvent('interaction_persons', { delta, personType: name }).catch(console.error);
    }

    // 3. Update State
    setTravelers((prev) => ({ ...prev, [name]: newValue }));
  };

  const updateRoom = (roomTypeId: string, delta: number) => {
    // 1. Zoek de kamer om te checken of hij bestaat (en evt. andere checks)
    const room = roomtypes.find((r) => r.id === roomTypeId || r.room_type === roomTypeId);
    if (!room) {return;}

    setSelectedRooms((prev) => {
      const currentCount = prev[roomTypeId] || 0;
      const newCount = currentCount + delta;

      if (newCount < 0) {return prev;}

      // VALIDATIE: Check of we niet meer plekken selecteren dan er reizigers zijn
      if (delta > 0) {
        const totalPax = getRelevantTravelersCount(travelers);

        // Bereken hoeveel plekken er AL geselecteerd zijn (simpele som van de values)
        const currentTotalSelected = Object.values(prev).reduce((sum, count) => sum + count, 0);

        // Nieuwe totaal aantal plekken
        const newTotalSelected = currentTotalSelected + delta;

        if (newTotalSelected > totalPax) {
          toast.error(`Je kunt maximaal ${totalPax} plekken selecteren voor ${totalPax} personen.`);
          return prev;
        }
      }

      return { ...prev, [roomTypeId]: newCount };
    });
  };

  // Helper om extra count te updaten
  const updateExtra = (code: string, delta: number) => {
    setSelectedExtras((prev) => {
      const current = prev[code] || 0;
      const newValue = Math.max(0, current + delta);
      return { ...prev, [code]: newValue };
    });
  };

  // Form Handlers

  // Helper: Input Mask voor datum (DD-MM-YYYY)
  const handleBirthdateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let val = e.target.value.replace(/\D/g, ''); // Verwijder alles behalve cijfers
    if (val.length > 8) {val = val.slice(0, 8);} // Max 8 cijfers

    // Formatteer met streepjes
    if (val.length > 4) {
      val = `${val.slice(0, 2)}-${val.slice(2, 4)}-${val.slice(4)}`;
    } else if (val.length > 2) {
      val = `${val.slice(0, 2)}-${val.slice(2)}`;
    }

    setGeboortedatum(val);
    if (validationErrors.geboortedatum)
      {setValidationErrors((prev) => ({ ...prev, geboortedatum: '' }));}
  };

  // Helper: Postcode formatter (Hoofdletters + Spatie strip optioneel)
  const handlePostcodeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value.toUpperCase();
    setPostcode(val);
    if (validationErrors.postcode) {setValidationErrors((prev) => ({ ...prev, postcode: '' }));}
  };

  // Helper: Datum Validatie Check
  const isValidDate = (dateString: string): boolean => {
    // Regex check: DD-MM-YYYY
    const regex = /^(\d{2})-(\d{2})-(\d{4})$/;
    if (!regex.test(dateString)) {return false;}

    const parts = dateString.split('-');
    const day = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10);
    const year = parseInt(parts[2], 10);

    // Basis ranges
    if (year < 1900 || year > new Date().getFullYear()) {return false;}
    if (month == 0 || month > 12) {return false;}

    const monthLength = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

    // Schrikkeljaar check
    if (year % 400 == 0 || (year % 100 != 0 && year % 4 == 0)) {
      monthLength[1] = 29;
    }

    return day > 0 && day <= monthLength[month - 1];
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setValidationErrors({});

    // 1. Validatie (Gebruik losse state variabelen)
    const newErrors: Record<string, string> = {};
    if (!voornaam) {newErrors.voornaam = 'Voornaam is verplicht';}
    if (!achternaam) {newErrors.achternaam = 'Achternaam is verplicht';}
    if (!emailadres) {newErrors.emailadres = 'E-mailadres is verplicht';}
    if (!telefoon) {newErrors.telefoon = 'Telefoonnummer is verplicht';}
    if (!adres) {newErrors.adres = 'Adres is verplicht';}
    if (!postcode) {newErrors.postcode = 'Postcode is verplicht';}
    if (!plaats) {newErrors.plaats = 'Woonplaats is verplicht';}

    // Geboortedatum validatie
    if (!geboortedatum) {
      newErrors.geboortedatum = 'Geboortedatum is verplicht';
    } else if (!isValidDate(geboortedatum)) {
      newErrors.geboortedatum = 'Voer een geldige geboortedatum in (dd-mm-jjjj)';
    }

    // Postcode validatie (alleen voor Nederland)
    if (postcode && (land === 'NL' || land === 'Nederland')) {
      const postcodeRegex = /^[0-9]{4}[A-Z]{2}$/;
      const cleanPostcode = postcode.replace(/\s/g, ''); // Verwijder spaties
      if (!postcodeRegex.test(cleanPostcode)) {
        newErrors.postcode = 'Voer een geldige Nederlandse postcode in (1234AB)';
      }
    }

    if (!termsAccepted) {newErrors.termsAccepted = 'Je moet akkoord gaan met de voorwaarden';}
    if (!paymentProvider) {newErrors.paymentProvider = 'Kies een betaalmethode';}

    if (Object.keys(newErrors).length > 0) {
      setValidationErrors(newErrors);
      setIsSubmitting(false);
      toast.error('Controleer de gemarkeerde velden');
      return;
    }

    // Track intentie tot boeken
    trackEvent('purchase_attempt').catch(console.error);

    // 2. Data voorbereiden (Exacte kopie van TabNavigation logica)
    try {
      // Converteer DD-MM-YYYY naar YYYY-MM-DD voor de API
      let formattedBirthDate = geboortedatum;
      if (geboortedatum && geboortedatum.includes('-')) {
        const parts = geboortedatum.split('-');
        if (parts.length === 3) {
          // parts[0] = dag, parts[1] = maand, parts[2] = jaar
          formattedBirthDate = `${parts[2]}-${parts[1]}-${parts[0]}`;
        }
      }

      // Bereken totalen
      const roomsAmount = Object.entries(selectedRooms).reduce((acc, [id, count]) => {
        const room = roomtypes.find((r) => r.id === id || r.room_type === id);
        return acc + count * (room?.price_per_person || 0);
      }, 0);

      const extrasAmount = Object.entries(selectedExtras).reduce((acc, [key, count]) => {
        const match = key.match(/^extra-(\d+)-/);
        if (match) {
          const index = parseInt(match[1]);
          const activeExtras = extras.filter((extra) => extra.is_active !== false);
          const seen = new Map<string, { extra: any; originalIndex: number }>();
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
              return count > 0 ? acc + price : acc;
            } else {
              return acc + count * price;
            }
          }
        }
        return acc;
      }, 0);

      let totalAmount = roomsAmount + extrasAmount;
      if (discountCodeId && discountAmount > 0) {
        totalAmount = Math.max(0, totalAmount - discountAmount);
      }

      const depositAmount =
        depositEnabled && depositPercentage ? totalAmount * (depositPercentage / 100) : null;

      // Room selection array bouwen
      const roomSelection = Object.entries(selectedRooms)
        .filter(([_, count]) => count > 0)
        .map(([id, count]) => {
          const room = roomtypes.find((r) => r.id === id || r.room_type === id);
          return {
            room_type_count_id: id,
            room_type: room?.room_type || '',
            room_type_label: room?.room_type || '',
            quantity: count,
          };
        });

      // Extras selection array bouwen
      const extrasSelection = Object.entries(selectedExtras)
        .filter(([_, count]) => count > 0)
        .map(([key, count]) => {
          const match = key.match(/^extra-(\d+)-/);
          if (match) {
            const index = parseInt(match[1]);
            const activeExtras = extras.filter((extra) => extra.is_active !== false);
            const seen = new Map<string, { extra: any; originalIndex: number }>();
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

      const bookingData = {
        trip_id: tripId,
        organisation_id: organisationId,
        main_booker: {
          aanhef: aanhef === 'heer' ? 'heer' : 'mevrouw',
          voornaam: voornaam,
          achternaam: achternaam,
          adres: adres,
          postcode: postcode,
          plaats: plaats,
          land: land || 'NL',
          geboortedatum: formattedBirthDate,
          telefoon: telefoon,
          emailadres: emailadres,
          gender: aanhef === 'heer' ? 'man' : 'vrouw',
        },
        travelers,
        room_selection: roomSelection,
        extras_selection: extrasSelection,
        calculated_amounts: {
          total_amount: totalAmount,
          rooms_amount: roomsAmount,
          extras_amount: extrasAmount,
          deposit_amount: depositAmount,
        },
        payment_method: paymentRegulation, // 'full' of 'deposit'
        payment_provider: paymentProvider, // 'ideal', 'bancontact', etc.
        pilgrims_count: totalTravelers,
        discount_code_id: discountCodeId || null,
        discount_amount: discountAmount || 0,
      };

      // 3. API Call naar /api/booking/create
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

      // 4. Afhandeling betaling (Cash vs Online)
      if (paymentProvider === 'cash' || paymentProvider === 'Contant betalen op kantoor') {
        router.push(`/booking/success?booking_id=${bookingId}&method=cash`);
      } else {
        // Start Checkout
        const checkoutResponse = await fetch(`/api/booking/${bookingId}/checkout`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            payment_method: paymentRegulation,
          }),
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
      console.error(error);
      toast.error(error instanceof Error ? error.message : 'Er is een onverwachte fout opgetreden');
      // RESET ALLEEN BIJ ERROR
      setIsSubmitting(false);
    }
    // GEEN finally blok!
  };

  // Calculate prices
  const calculatePrices = () => {
    const subTotal =
      // Kamers (Aantal kamers * Prijs p.p.)
      Object.entries(selectedRooms).reduce((acc, [id, count]) => {
        const room = roomtypes.find((r) => r.id === id);
        return acc + count * (room?.price_per_person || 0);
      }, 0) +
      // Extra's
      Object.entries(selectedExtras).reduce((acc, [key, count]) => {
        const match = key.match(/^extra-(\d+)-/);
        if (match) {
          const index = parseInt(match[1]);
          const activeExtras = extras.filter((extra) => extra.is_active !== false);
          const seen = new Map<string, { extra: any; originalIndex: number }>();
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

  // Format currency
  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('nl-NL', {
      style: 'currency',
      currency: 'EUR',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount);
  };

  // Get persons list for rendering
  const getPersonsList = () => {
    if (!personsConfig) {
      return [
        { name: 'Volwassenen', description: 'Vanaf 12 jaar', active: true, sortOrder: 1 },
        { name: 'Kinderen', description: '2 t/m 11 jaar', active: true, sortOrder: 2 },
        { name: "Baby's", description: '0 t/m 1 jaar', active: true, sortOrder: 3 },
      ];
    }

    let parsed: any = personsConfig;
    if (typeof personsConfig === 'string') {
      try {
        parsed = JSON.parse(personsConfig);
      } catch (e) {
        return [];
      }
    }

    if (Array.isArray(parsed)) {
      return parsed
        .filter((person: any) => person.active !== false)
        .sort((a: any, b: any) => {
          const orderA = a.sortOrder ?? a.order ?? 999;
          const orderB = b.sortOrder ?? b.order ?? 999;
          return orderA - orderB;
        });
    }

    return [];
  };

  // Timeline data
  const days =
    trip.startdatum && trip.einddatum ? getDaysArray(trip.startdatum, trip.einddatum) : [];

  // Determine important dates for timeline
  const importantDates = new Set<string>();
  if (trip.startdatum) {importantDates.add(toYMD(trip.startdatum));}
  if (trip.einddatum) {importantDates.add(toYMD(trip.einddatum));}
  accommodations?.forEach((acc: any) => {
    if (acc.check_in_date) {importantDates.add(toYMD(acc.check_in_date));}
  });
  activities?.forEach((act: any) => {
    if (act.datum) {importantDates.add(toYMD(act.datum));}
  });
  transport
    ?.filter((t: any) => isIntercityTransport(t))
    .forEach((t: any) => {
      if (t.transport_date) {importantDates.add(toYMD(t.transport_date));}
    });

  // Extract features from modalConfig (same as desktop: up to 5)
  const features = [1, 2, 3, 4, 5]
    .map((num) => (modalConfig as any)?.[`text_field_${num}`])
    .filter(Boolean);

  // Format min price for display
  const formattedMinPrice = formattedPrice;

  const personsList = getPersonsList();

  // Bereken totaal aantal reizigers (exclusief baby's voor bed-validatie)
  // Generaliseert voor alle custom types zoals Senioren, Gehandicapten, etc.
  const totalTravelers = Object.entries(travelers).reduce((acc, [key, count]) => {
    return key.toLowerCase().includes('baby') ? acc : acc + count;
  }, 0);

  // Totaal aantal geselecteerde plekken in kamers
  const totalSelectedSpots = Object.values(selectedRooms).reduce((a, b) => a + b, 0);

  // Realtime validatie check voor de button state
  const isFormValid =
    aanhef !== '' &&
    voornaam.trim() !== '' &&
    achternaam.trim() !== '' &&
    adres.trim() !== '' &&
    postcode.trim() !== '' &&
    plaats.trim() !== '' &&
    land.trim() !== '' &&
    geboortedatum !== '' &&
    telefoon.trim() !== '' &&
    emailadres.trim() !== '' &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailadres) && // Eenvoudige email regex
    paymentProvider !== '' &&
    termsAccepted;

  return (
    <div className="pb-32">
      {/* 1. HERO SECTIE (Unieke Split View) */}
      <div className="px-4 py-4">
        <div className="grid h-[280px] grid-cols-2 gap-3">
          {/* LINKS: Foto (Hoog & Smal) */}
          <div className="relative z-10 h-full w-full overflow-hidden rounded-[22px] bg-white shadow-sm">
            {headerImageUrl ? (
              <Image
                src={headerImageUrl}
                alt="Trip"
                fill
                className="rounded-[22px] object-cover"
                priority
                sizes="(max-width: 768px) 50vw, 33vw"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-gray-200 text-gray-400">
                Geen afbeelding
              </div>
            )}
          </div>

          {/* RECHTS: Info Card (Wit) */}
          <div className="flex h-full flex-col justify-between overflow-hidden rounded-[22px] bg-white p-3 shadow-md">
            <div>
              <h1 className="mb-1 text-lg leading-tight font-bold">{trip.reisnaam}</h1>
              <p className="mb-2 text-xs text-gray-500">
                {formattedStartDate} t/m {formattedEndDate}
              </p>

              {/* Features (vinkjes) */}
              <div className="space-y-1">
                {features.map((text, index) => (
                  <div key={index} className="flex items-start gap-1.5">
                    {/* Check Icon */}
                    <div className="mt-0.5 shrink-0">
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="h-3 w-3"
                        style={{ color: buttonColor || '#000' }}
                      >
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    </div>
                    {/* Tekst */}
                    <span className="line-clamp-1 text-xs text-gray-700">{text}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Prijs Blokje */}
            {minPrice > 0 && (
              <div
                className="mt-auto flex items-center justify-between rounded-xl p-2"
                style={{ backgroundColor: backgroundColor || '#fdf8f6' }}
              >
                {/* LINKS: Label */}
                <div
                  className={`mr-1 text-[10px] leading-tight font-bold tracking-wide uppercase ${isSoldOut ? 'text-red-500' : ''}`}
                  style={isSoldOut ? {} : { color: buttonColor || '#b8860b' }}
                >
                  {isSoldOut
                    ? 'Uitverkocht'
                    : (modalConfig as any)?.promotion_label || 'Dikste deal!'}
                </div>

                {/* RECHTS: Stack (Onder elkaar) */}
                <div className="flex flex-col justify-center text-right">
                  <span
                    className="mb-0.5 text-[9px] leading-none"
                    style={{ color: buttonColor || '#b8860b', opacity: 0.8 }}
                  >
                    vanaf p.p.
                  </span>
                  {/* Prijsregel (Flex row om euroteken en bedrag naast elkaar te dwingen) */}
                  <div
                    className="flex items-baseline justify-end gap-0.5"
                    style={{ color: buttonColor || '#b8860b' }}
                  >
                    <span className="text-lg font-bold">€</span>
                    <span className="text-lg font-bold">{formattedMinPrice}</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 2. TABS */}
      <div className="border-b border-gray-200 px-4">
        <nav className="flex gap-6" aria-label="Tabs">
          <button
            onClick={() => setActiveTab('booking')}
            className={`py-3 text-sm font-medium transition-colors ${
              activeTab === 'booking' ? 'border-b-2 text-gray-900' : 'text-gray-500'
            }`}
            style={{
              ...(activeTab === 'booking' ? { borderColor: buttonColor || '#000' } : {}),
            }}
          >
            Prijzen en boeken
          </button>
          <button
            onClick={() => setActiveTab('info')}
            className={`py-3 text-sm font-medium transition-colors ${
              activeTab === 'info' ? 'border-b-2 text-gray-900' : 'text-gray-500'
            }`}
            style={{
              ...(activeTab === 'info' ? { borderColor: buttonColor || '#000' } : {}),
            }}
          >
            Reisinformatie
          </button>
          <button
            onClick={() => setActiveTab('faq')}
            className={`py-3 text-sm font-medium transition-colors ${
              activeTab === 'faq' ? 'border-b-2 text-gray-900' : 'text-gray-500'
            }`}
            style={{
              ...(activeTab === 'faq' ? { borderColor: buttonColor || '#000' } : {}),
            }}
          >
            Veelgestelde vragen
          </button>
        </nav>
      </div>

      {/* 3. TAB CONTENT */}
      {activeTab === 'booking' && (
        <>
          {/* STAP 1: KAMERS & EXTRA'S */}
          {bookingStep === 1 && (
            <div className="mt-4">
              {/* Tijdlijn Sectie (In wit vlak) */}
              <div className="mx-4 mb-8 rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
                <h2 className="mb-1 text-lg font-bold">Zo ziet uw reis eruit</h2>
                <p className="mb-6 text-xs text-gray-500">
                  {trip.startdatum && trip.einddatum
                    ? `${new Date(trip.startdatum).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' })} t/m ${new Date(trip.einddatum).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' })}`
                    : ''}
                </p>

                {/* Scroll Container */}
                <div className="no-scrollbar w-full overflow-x-auto">
                  <div
                    className="relative rounded-xl border border-gray-100/50 bg-yellow-50/20"
                    style={{
                      height: '420px',
                      width: `${Math.max(days.length * 65, 350)}px`,
                      minWidth: '100%',
                    }}
                  >
                    {/* 1. GRID & DATUMS */}
                    {days.map((day, i) => (
                      <div
                        key={i}
                        className="absolute top-0 bottom-0 flex flex-col items-center border-r border-gray-100/50"
                        style={{ left: `${i * 65}px`, width: '65px' }}
                      >
                        <div className="mt-2 text-[10px] font-medium text-gray-400">
                          {day.toLocaleDateString('nl-NL', { day: '2-digit', month: 'short' })}
                        </div>
                      </div>
                    ))}

                    {/* 2. ITEMS (Huidige logica behouden) */}
                    {(() => {
                      const startMs = new Date(trip.startdatum).getTime();
                      const dayMs = 24 * 60 * 60 * 1000;
                      const colWidth = 65;

                      const getPos = (dateStr: string | null) => {
                        if (!dateStr) {return 0;}
                        const d = new Date(dateStr);
                        const dateNoon = new Date(
                          d.getFullYear(),
                          d.getMonth(),
                          d.getDate(),
                          12,
                          0,
                          0,
                        ).getTime();
                        const startNoon = new Date(
                          new Date(trip.startdatum).getFullYear(),
                          new Date(trip.startdatum).getMonth(),
                          new Date(trip.startdatum).getDate(),
                          12,
                          0,
                          0,
                        ).getTime();
                        const diff = dateNoon - startNoon;
                        const daysDiff = Math.floor(diff / dayMs);
                        return Math.max(0, daysDiff) * colWidth;
                      };
                      const itemStyle = { backgroundColor: buttonColor || '#b8860b' };
                      const baseItemClass =
                        'absolute rounded-lg text-white px-1 py-1 flex flex-col items-center justify-center shadow-sm z-10 text-center leading-tight whitespace-normal overflow-hidden';

                      return (
                        <>
                          {/* RIJ 1: VLUCHTEN */}
                          {days.map((day, dayIndex) => {
                            const dayStr = toYMD(day);

                            // Filter alle heenvluchten op deze dag
                            const dailyHeenFlights =
                              flights?.filter((f: any) => {
                                if (f.flight_type !== 'heen' && f.flight_type !== 'heenreis')
                                  {return false;}
                                const flightDate = f.flight_date || trip.startdatum;
                                return flightDate ? toYMD(flightDate) === dayStr : false;
                              }) || [];

                            // Filter alle terugvluchten op deze dag
                            const dailyTerugFlights =
                              flights?.filter((f: any) => {
                                if (f.flight_type !== 'terug' && f.flight_type !== 'terugreis')
                                  {return false;}
                                const flightDate = f.flight_date || trip.einddatum;
                                return flightDate ? toYMD(flightDate) === dayStr : false;
                              }) || [];

                            const pos = getPos(dayStr);
                            let topOffset = 8;

                            return (
                              <div key={`flights-day-${dayIndex}`}>
                                {/* Heenvluchten voor deze dag */}
                                {dailyHeenFlights.map((f: any, idx: number) => {
                                  const currentTop = topOffset;
                                  // Gebruik min-h in plaats van vaste h, en verhoog offset met werkelijke hoogte + spacing
                                  const itemHeight = 80; // min-h-[80px] = 80px
                                  topOffset += itemHeight + 4; // 4px spacing tussen items
                                  return (
                                    <div
                                      key={`flight-heen-${dayIndex}-${idx}`}
                                      className={`${baseItemClass} h-auto min-h-[80px]`}
                                      style={{
                                        ...itemStyle,
                                        left: `${pos + 2}px`,
                                        width: `${colWidth - 4}px`,
                                        top: `${currentTop}px`,
                                      }}
                                    >
                                      <div className="relative mb-1 h-4 w-4 shrink-0">
                                        <Image
                                          src="/travel/heenvlucht.png"
                                          alt="vlucht"
                                          fill
                                          className="object-contain brightness-0 invert"
                                        />
                                      </div>
                                      <span className="text-[9px] leading-tight font-bold">
                                        Heenvlucht{dailyHeenFlights.length > 1 ? ` ${idx + 1}` : ''}
                                      </span>
                                    </div>
                                  );
                                })}

                                {/* Terugvluchten voor deze dag */}
                                {dailyTerugFlights.map((f: any, idx: number) => {
                                  const currentTop = topOffset;
                                  const itemHeight = 80;
                                  topOffset += itemHeight + 4;
                                  return (
                                    <div
                                      key={`flight-terug-${dayIndex}-${idx}`}
                                      className={`${baseItemClass} h-auto min-h-[80px]`}
                                      style={{
                                        ...itemStyle,
                                        left: `${pos + 2}px`,
                                        width: `${colWidth - 4}px`,
                                        top: `${currentTop}px`,
                                      }}
                                    >
                                      <div className="relative mb-1 h-4 w-4 shrink-0">
                                        <Image
                                          src="/travel/terugvlucht.png"
                                          alt="vlucht"
                                          fill
                                          className="object-contain brightness-0 invert"
                                        />
                                      </div>
                                      <span className="text-[9px] leading-tight font-bold">
                                        Terugvlucht
                                        {dailyTerugFlights.length > 1 ? ` ${idx + 1}` : ''}
                                      </span>
                                    </div>
                                  );
                                })}
                              </div>
                            );
                          })}

                          {/* RIJ 2: VERBLIJVEN */}
                          {accommodations?.map((acc: any, idx: number) => {
                            if (!acc.check_in_date || !acc.check_out_date) {return null;}
                            const startPos = getPos(acc.check_in_date);
                            const endPos = getPos(acc.check_out_date);
                            let width = endPos - startPos;
                            if (width < colWidth) {width = colWidth;}
                            const nights = Math.round(
                              (new Date(acc.check_out_date).getTime() -
                                new Date(acc.check_in_date).getTime()) /
                                dayMs,
                            );

                            return (
                              <div
                                key={`stay-${idx}`}
                                className={`${baseItemClass} top-32 z-20 h-20`}
                                style={{
                                  ...itemStyle,
                                  left: `${startPos + 2}px`,
                                  width: `${width - 4}px`,
                                }}
                              >
                                <div className="mb-0.5 flex w-full flex-col items-center">
                                  <div className="relative mb-1 h-4 w-4 shrink-0">
                                    <Image
                                      src="/travel/verblijf.png"
                                      alt="verblijf"
                                      fill
                                      className="object-contain brightness-0 invert"
                                    />
                                  </div>
                                  <span className="line-clamp-2 text-[9px] font-bold">
                                    {acc.hotel_name || acc.city}
                                  </span>
                                </div>
                                <div className="mt-auto text-[8px] opacity-80">
                                  {nights} nachten
                                </div>
                              </div>
                            );
                          })}

                          {/* RIJ 3: TRANSPORT */}
                          {days.map((day, dayIndex) => {
                            const dayStr = toYMD(day);

                            // Filter alle intercity transport items op deze dag
                            const dailyTransports =
                              transport?.filter((t: any) => {
                                if (!t.transport_date) {return false;}
                                if (!isIntercityTransport(t)) {return false;}
                                return toYMD(t.transport_date) === dayStr;
                              }) || [];

                            if (dailyTransports.length === 0) {return null;}

                            const pos = getPos(dayStr);
                            let topOffset = 224; // Start positie voor transport rij (top-56 = 224px)

                            return (
                              <div key={`transport-day-${dayIndex}`}>
                                {dailyTransports.map((t: any, idx: number) => {
                                  const currentTop = topOffset;
                                  topOffset += 24; // Stapel verticaal met 24px tussenruimte

                                  const transDateStr = toYMD(t.transport_date);
                                  const originAcc = accommodations?.find(
                                    (acc: any) => toYMD(acc.check_out_date) === transDateStr,
                                  );
                                  const destAcc = accommodations?.find(
                                    (acc: any) => toYMD(acc.check_in_date) === transDateStr,
                                  );

                                  const fromCity =
                                    originAcc?.city && originAcc.city.trim() !== ''
                                      ? originAcc.city
                                      : originAcc?.hotel_name
                                        ? 'Stad onbekend'
                                        : null;
                                  const toCity =
                                    destAcc?.city && destAcc.city.trim() !== ''
                                      ? destAcc.city
                                      : destAcc?.hotel_name
                                        ? 'Stad onbekend'
                                        : null;

                                  let label = '';
                                  if (fromCity && toCity) {
                                    label = `${fromCity} → ${toCity}`;
                                  } else {
                                    // Verwijder "Station " uit de naam voor nettere weergave en gebruik → in plaats van >
                                    const cleanedRoute = t.route_name
                                      .replace(/Station\s+/gi, '')
                                      .replace(/\s*>\s*/g, ' → ')
                                      .replace(/Hotel\s+/gi, '');
                                    const parts = cleanedRoute.split(/→/);
                                    label = `${fromCity || parts[0]?.trim() || '?'} → ${toCity || parts[1]?.trim() || '?'}`;
                                  }

                                  return (
                                    <div
                                      key={`trans-${dayIndex}-${idx}`}
                                      className={`${baseItemClass} h-20`}
                                      style={{
                                        ...itemStyle,
                                        left: `${pos + 2}px`,
                                        width: `${colWidth - 4}px`,
                                        top: `${currentTop}px`,
                                        zIndex: 30,
                                      }}
                                    >
                                      <div className="relative mb-1 h-5 w-5 shrink-0">
                                        <Image
                                          src={
                                            t.transport_type === 'trein' ? '/travel/trein.png' : '/travel/bus.png'
                                          }
                                          alt="transport"
                                          fill
                                          className="object-contain brightness-0 invert"
                                        />
                                      </div>
                                      <span className="line-clamp-3 text-[8px] leading-tight font-bold">
                                        {label}
                                      </span>
                                    </div>
                                  );
                                })}
                              </div>
                            );
                          })}

                          {/* RIJ 4: ACTIVITEITEN */}
                          {activities
                            ?.filter((a: any) =>
                              (a.naam || a.activiteit_naam || '').toLowerCase().includes('umrah'),
                            )
                            .map((act: any, idx: number) => {
                              if (!act.datum) {return null;}
                              const pos = getPos(act.datum);
                              return (
                                <div
                                  key={`act-${idx}`}
                                  className={`${baseItemClass} top-80 h-20`}
                                  style={{
                                    ...itemStyle,
                                    left: `${pos + 2}px`,
                                    width: `${colWidth - 4}px`,
                                  }}
                                >
                                  <div className="relative mb-1 h-5 w-5 shrink-0">
                                    <Image
                                      src="/travel/umrah.png"
                                      alt="umrah"
                                      fill
                                      className="object-contain brightness-0 invert"
                                    />
                                  </div>
                                  <span className="line-clamp-3 text-[9px] leading-tight font-bold">
                                    Verrichten van de Umrah
                                  </span>
                                </div>
                              );
                            })}
                        </>
                      );
                    })()}
                  </div>
                </div>
              </div>

              {/* Personen Sectie */}
              <div className="mb-6">
                <h2 className="mb-3 px-4 text-lg font-bold">1. Aantal personen</h2>
                <div className="space-y-3">
                  {personsList.map((person: any, index: number) => {
                    const currentValue = travelers[person.name] || 0;

                    return (
                      <div
                        key={index}
                        className="mx-4 mb-3 flex items-center justify-between rounded-xl border border-gray-100 bg-white p-4 shadow-sm"
                      >
                        <div>
                          <div className="font-bold text-gray-900">{person.name}</div>
                          {person.description && (
                            <div className="text-xs text-gray-500">{person.description}</div>
                          )}
                        </div>

                        {/* Verticale Teller (Design Match) */}
                        <div
                          className={`flex h-24 w-12 flex-col items-center justify-between rounded-xl border border-gray-100/50 shadow-sm ${isSoldOut ? 'opacity-50' : ''}`}
                          style={{ backgroundColor: backgroundColor || '#f3f4f6' }}
                        >
                          {/* Increment Button (Top) */}
                          <button
                            onClick={() => updateTraveler(person.name, 1)}
                            className={`flex h-9 w-full items-center justify-center text-gray-600 transition-colors hover:text-gray-900 ${isSoldOut ? 'cursor-not-allowed opacity-50' : ''}`}
                            type="button"
                            disabled={isSoldOut}
                            aria-label="Meer"
                          >
                            <svg
                              xmlns="http://www.w3.org/2000/svg"
                              width="16"
                              height="16"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2.5"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <path d="m18 15-6-6-6 6" />
                            </svg>
                          </button>

                          {/* Count (Middle) */}
                          <div className="flex flex-1 items-center justify-center text-base font-bold text-gray-900">
                            {currentValue}
                          </div>

                          {/* Decrement Button (Bottom) */}
                          <button
                            onClick={() => updateTraveler(person.name, -1)}
                            className="flex h-9 w-full items-center justify-center text-gray-600 transition-colors hover:text-gray-900 disabled:opacity-30"
                            type="button"
                            disabled={isSoldOut || currentValue <= 0}
                            aria-label="Minder"
                          >
                            <svg
                              xmlns="http://www.w3.org/2000/svg"
                              width="16"
                              height="16"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2.5"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <path d="m6 9 6 6 6-6" />
                            </svg>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Kamerkeuze Sectie */}
              {roomtypes &&
                roomtypes.filter((room: any) => room.is_bookable !== false).length > 0 && (
                  <div className="mb-6">
                    <h2 className="mt-6 mb-3 px-4 text-lg font-bold">2. Kamerkeuze</h2>
                    <div className="space-y-4">
                      {roomtypes
                        .filter((room: any) => room.is_bookable !== false)
                        .map((room: any) => {
                          const roomTypeCountId = room.id;
                          const currentCount = selectedRooms[roomTypeCountId] || 0;
                          const price = room.price_per_person || 0;

                          return (
                            <div
                              key={roomTypeCountId}
                              className="mx-4 mb-4 flex min-h-[112px] overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm"
                            >
                              {/* LINKS: Foto (Gefikst) */}
                              <div className="relative w-24 shrink-0 bg-gray-50">
                                {room.image_url ? (
                                  <Image
                                    src={room.image_url}
                                    alt={room.room_type || 'Kamerfoto'}
                                    fill
                                    className="object-cover"
                                    sizes="96px"
                                  />
                                ) : (
                                  <div className="flex h-full w-full items-center justify-center text-gray-300">
                                    {/* Placeholder icon of tekst */}
                                    <svg
                                      xmlns="http://www.w3.org/2000/svg"
                                      width="24"
                                      height="24"
                                      viewBox="0 0 24 24"
                                      fill="none"
                                      stroke="currentColor"
                                      strokeWidth="2"
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                    >
                                      <rect width="18" height="18" x="3" y="3" rx="2" ry="2" />
                                      <circle cx="9" cy="9" r="2" />
                                      <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
                                    </svg>
                                  </div>
                                )}
                              </div>

                              {/* MIDDEN: Info (Onder elkaar met vinkjes) */}
                              <div className="flex min-w-0 flex-1 flex-col justify-center p-3">
                                <div className="mb-1.5 truncate text-sm font-bold">
                                  {room.room_type}
                                </div>

                                {/* Features Lijst */}
                                <div className="mb-2 flex flex-col gap-1">
                                  {[room.description_1, room.description_2, room.description_3]
                                    .filter(Boolean)
                                    .map((desc: string, i: number) => (
                                      <div key={i} className="flex items-start gap-1.5">
                                        {/* Vinkje Icon */}
                                        <div className="mt-[3px] shrink-0">
                                          <svg
                                            xmlns="http://www.w3.org/2000/svg"
                                            viewBox="0 0 24 24"
                                            fill="none"
                                            stroke="currentColor"
                                            strokeWidth="3"
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                            className="h-2.5 w-2.5"
                                            style={{ color: buttonColor || '#b8860b' }}
                                          >
                                            <polyline points="20 6 9 17 4 12" />
                                          </svg>
                                        </div>
                                        <span className="text-[10px] leading-tight text-gray-500">
                                          {desc}
                                        </span>
                                      </div>
                                    ))}
                                </div>

                                <div className="mt-auto pt-1 text-sm font-bold">
                                  €{' '}
                                  {new Intl.NumberFormat('nl-NL', {
                                    minimumFractionDigits: 0,
                                    maximumFractionDigits: 0,
                                  }).format(price)}{' '}
                                  <span className="text-[10px] font-normal text-gray-400">
                                    p.p.
                                  </span>
                                </div>
                              </div>

                              {/* RECHTS: Verticale Teller */}
                              <div className="flex w-16 shrink-0 items-center justify-center bg-white py-2 pr-2">
                                <div
                                  className={`flex h-full min-h-[90px] w-12 flex-col items-center justify-between overflow-hidden rounded-xl border border-gray-100/50 shadow-sm ${isSoldOut ? 'opacity-50' : ''}`}
                                  style={{ backgroundColor: backgroundColor || '#f3f4f6' }}
                                >
                                  {/* Increment Button */}
                                  <button
                                    onClick={() => {
                                      updateRoom(roomTypeCountId, 1);
                                      // FIX: Track interaction_rooms event ook in mobiele weergave
                                      trackEvent('interaction_rooms', {
                                        roomTypeCountId,
                                        roomType: room.room_type,
                                        delta: 1,
                                      }).catch(console.error);
                                    }}
                                    className={`flex h-1/3 min-h-[30px] w-full items-center justify-center text-gray-600 transition-colors hover:text-gray-900 active:bg-black/5 ${isSoldOut ? 'cursor-not-allowed opacity-50' : ''}`}
                                    type="button"
                                    disabled={isSoldOut}
                                    aria-label="Meer"
                                  >
                                    <svg
                                      xmlns="http://www.w3.org/2000/svg"
                                      width="16"
                                      height="16"
                                      viewBox="0 0 24 24"
                                      fill="none"
                                      stroke="currentColor"
                                      strokeWidth="2.5"
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                    >
                                      <path d="m18 15-6-6-6 6" />
                                    </svg>
                                  </button>

                                  {/* Count */}
                                  <div className="flex flex-1 items-center justify-center text-base font-bold text-gray-900">
                                    {currentCount}
                                  </div>

                                  {/* Decrement Button */}
                                  <button
                                    onClick={() => updateRoom(roomTypeCountId, -1)}
                                    className="flex h-1/3 min-h-[30px] w-full items-center justify-center text-gray-600 transition-colors hover:text-gray-900 active:bg-black/5 disabled:opacity-30"
                                    type="button"
                                    disabled={isSoldOut || currentCount <= 0}
                                    aria-label="Minder"
                                  >
                                    <svg
                                      xmlns="http://www.w3.org/2000/svg"
                                      width="16"
                                      height="16"
                                      viewBox="0 0 24 24"
                                      fill="none"
                                      stroke="currentColor"
                                      strokeWidth="2.5"
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                    >
                                      <path d="m6 9 6 6 6-6" />
                                    </svg>
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                    </div>
                  </div>
                )}

              {/* Extra's Sectie */}
              {extras && extras.filter((extra: any) => extra.is_active !== false).length > 0 && (
                <div className="mb-6">
                  <h2 className="mt-6 mb-3 px-4 text-lg font-bold">3. Extra's</h2>
                  <div className="space-y-4">
                    {(() => {
                      const activeExtras = extras.filter((extra: any) => extra.is_active !== false);
                      const seen = new Map<string, { extra: any; originalIndex: number }>();
                      activeExtras.forEach((extra, index) => {
                        const identifier =
                          extra.code || extra.id || extra.name || `unnamed-${index}`;
                        if (!seen.has(identifier)) {
                          seen.set(identifier, { extra, originalIndex: index });
                        }
                      });
                      const uniqueExtras = Array.from(seen.values());

                      return uniqueExtras.map(({ extra, originalIndex }) => {
                        const extraKey = `extra-${originalIndex}-${extra.code || extra.id || extra.name || 'unnamed'}`;
                        const currentCount = selectedExtras[extraKey] || 0;
                        const price = extra.price_per_person || extra.unit_price || 0;
                        const priceType = extra.price_type || 'per_person';

                        return (
                          <div
                            key={extraKey}
                            className="mx-4 mb-4 flex min-h-[112px] overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm"
                          >
                            {/* LINKS: Foto */}
                            <div className="relative w-24 shrink-0 bg-gray-50">
                              {extra.image_url ? (
                                <Image
                                  src={extra.image_url}
                                  alt={extra.name || 'Extra foto'}
                                  fill
                                  className="object-cover"
                                  sizes="96px"
                                />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center text-gray-300">
                                  {/* Placeholder Icon (Sparkles) */}
                                  <svg
                                    xmlns="http://www.w3.org/2000/svg"
                                    width="24"
                                    height="24"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="2"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                  >
                                    <path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z" />
                                    <path d="M5 3v4" />
                                    <path d="M9 3v4" />
                                    <path d="M3 5h4" />
                                    <path d="M3 9h4" />
                                  </svg>
                                </div>
                              )}
                            </div>

                            {/* MIDDEN: Info */}
                            <div className="flex min-w-0 flex-1 flex-col justify-center p-3">
                              <div className="mb-1.5 truncate text-sm font-bold">{extra.name}</div>

                              {/* Features Lijst (Onder elkaar met vinkjes) */}
                              <div className="mb-2 flex flex-col gap-1">
                                {[extra.text_field_1, extra.text_field_2, extra.text_field_3]
                                  .filter(Boolean)
                                  .map((text: string, i: number) => (
                                    <div key={i} className="flex items-start gap-1.5">
                                      {/* Vinkje Icon */}
                                      <div className="mt-[3px] shrink-0">
                                        <svg
                                          xmlns="http://www.w3.org/2000/svg"
                                          viewBox="0 0 24 24"
                                          fill="none"
                                          stroke="currentColor"
                                          strokeWidth="3"
                                          strokeLinecap="round"
                                          strokeLinejoin="round"
                                          className="h-2.5 w-2.5"
                                          style={{ color: buttonColor || '#b8860b' }}
                                        >
                                          <polyline points="20 6 9 17 4 12" />
                                        </svg>
                                      </div>
                                      <span className="text-[10px] leading-tight text-gray-500">
                                        {text}
                                      </span>
                                    </div>
                                  ))}
                              </div>

                              <div className="mt-auto pt-1 text-sm font-bold">
                                €{' '}
                                {new Intl.NumberFormat('nl-NL', {
                                  minimumFractionDigits: 0,
                                  maximumFractionDigits: 0,
                                }).format(price)}{' '}
                                <span className="text-[10px] font-normal text-gray-400">
                                  {priceType === 'per_booking' ? 'per boeking' : 'p.p.'}
                                </span>
                              </div>
                            </div>

                            {/* RECHTS: Verticale Teller */}
                            <div className="flex w-16 shrink-0 items-center justify-center bg-white py-2 pr-2">
                              <div
                                className={`flex h-full min-h-[90px] w-12 flex-col items-center justify-between overflow-hidden rounded-xl border border-gray-100/50 shadow-sm ${isSoldOut ? 'opacity-50' : ''}`}
                                style={{ backgroundColor: backgroundColor || '#f3f4f6' }}
                              >
                                {/* Increment Button */}
                                <button
                                  onClick={() => updateExtra(extraKey, 1)}
                                  className={`flex h-1/3 min-h-[30px] w-full items-center justify-center text-gray-600 transition-colors hover:text-gray-900 active:bg-black/5 ${isSoldOut ? 'cursor-not-allowed opacity-50' : ''}`}
                                  type="button"
                                  disabled={isSoldOut}
                                  aria-label="Meer"
                                >
                                  <svg
                                    xmlns="http://www.w3.org/2000/svg"
                                    width="16"
                                    height="16"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="2.5"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                  >
                                    <path d="m18 15-6-6-6 6" />
                                  </svg>
                                </button>

                                {/* Count */}
                                <div className="flex flex-1 items-center justify-center text-base font-bold text-gray-900">
                                  {currentCount}
                                </div>

                                {/* Decrement Button */}
                                <button
                                  onClick={() => updateExtra(extraKey, -1)}
                                  className="flex h-1/3 min-h-[30px] w-full items-center justify-center text-gray-600 transition-colors hover:text-gray-900 active:bg-black/5 disabled:opacity-30"
                                  type="button"
                                  disabled={isSoldOut || currentCount <= 0}
                                  aria-label="Minder"
                                >
                                  <svg
                                    xmlns="http://www.w3.org/2000/svg"
                                    width="16"
                                    height="16"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="2.5"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                  >
                                    <path d="m6 9 6 6 6-6" />
                                  </svg>
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      });
                    })()}
                  </div>
                </div>
              )}

              {/* 4. BOEKINGSSAMENVATTING (Desktop Component) */}
              <div className="mt-8 mb-8 px-4">
                <BookingSummary
                  tripName={trip.reisnaam}
                  startDate={trip.startdatum}
                  endDate={trip.einddatum}
                  durationDays={durationDays}
                  personsConfig={personsConfig}
                  travelers={travelers}
                  roomtypes={roomtypes}
                  selectedRooms={selectedRooms}
                  extras={extras}
                  selectedExtras={selectedExtras}
                  backgroundColor={backgroundColor}
                  buttonColor={buttonColor}
                  textColor={textColor}
                  headerBackgroundColor={headerBackgroundColor}
                  depositEnabled={depositEnabled}
                  depositPercentage={depositPercentage}
                  totalTravelers={totalTravelers}
                  totalSelectedSpots={totalSelectedSpots}
                  bookingStep={bookingStep}
                  setBookingStep={setBookingStep}
                  paymentRegulation={paymentRegulation}
                  setPaymentRegulation={setPaymentRegulation}
                  tripId={tripId}
                  organisationId={organisationId}
                  discountCodeId={discountCodeId}
                  discountAmount={discountAmount}
                  setDiscountCodeId={setDiscountCodeId}
                  setDiscountAmount={setDiscountAmount}
                  isSoldOut={isSoldOut}
                  trackEvent={trackEvent}
                />
              </div>
            </div>
          )}

          {/* STAP 2: GEGEVENS HOOFDBOEKER */}
          {bookingStep === 2 && (
            <div className="min-h-screen bg-[#fcfcfc] pt-4 pb-24">
              {/* 1. Terug knop (Buiten het witte vlak) */}
              <div className="mb-4 px-4">
                <button
                  onClick={() => {
                    setBookingStep(1);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="flex items-center text-sm font-medium text-gray-600 hover:text-gray-900"
                >
                  <ChevronLeft className="mr-1 h-4 w-4" />
                  Terug naar overzicht
                </button>
              </div>

              {/* 2. Witte Kaart Container */}
              <div className="mx-4 rounded-[32px] border border-gray-100 bg-white p-6 shadow-sm">
                {/* Titel */}
                <h2 className="mb-6 text-2xl font-bold text-gray-900">Voer uw gegevens in</h2>

                {/* Waarschuwingsblok (Kleuren matchen TabNavigation.tsx) */}
                <div className="mb-8 flex items-start gap-3 rounded-xl bg-[#F9F4E8] p-4">
                  <TriangleAlert className="mt-0.5 h-6 w-6 shrink-0 text-[#B89B5F]" />
                  <div>
                    <p className="mb-0.5 text-sm font-bold text-gray-900">Let op!</p>
                    <p className="text-xs leading-relaxed text-gray-700">
                      De gegevens moeten overeenkomen met de gegevens op uw paspoort!
                    </p>
                  </div>
                </div>

                <h3 className="mb-6 font-bold text-gray-900">Gegevens hoofdboeker</h3>

                {/* Formulier (Grid Layout: Label Links, Input Rechts) */}
                <form onSubmit={handleSubmit} className="space-y-4">
                  {/* Aanhef */}
                  <div className="grid grid-cols-[30%_70%] items-center gap-4">
                    <label className="text-sm font-bold text-gray-700">Aanhef</label>
                    <div className="flex gap-4">
                      {['heer', 'mevrouw'].map((type) => (
                        <label key={type} className="flex cursor-pointer items-center">
                          <input
                            type="radio"
                            name="aanhef"
                            value={type}
                            checked={aanhef === type}
                            onChange={() => {
                              setAanhef(type as any);
                              // FIX: Tracking toevoegen
                              if (!hasTrackedFormInteraction.current && trackEvent) {
                                hasTrackedFormInteraction.current = true;
                                trackEvent('interaction_details_form', { field: 'aanhef' }).catch(
                                  console.error,
                                );
                              }
                            }}
                            className="sr-only"
                          />
                          <div
                            className={`mr-2 flex h-4 w-4 items-center justify-center rounded-full border-2 transition-colors ${aanhef === type ? '' : 'border-gray-300'}`}
                            style={aanhef === type ? { borderColor: buttonColor || '#C5A065' } : {}}
                          >
                            {aanhef === type && (
                              <div
                                className="h-2.5 w-2.5 rounded-full"
                                style={{ backgroundColor: buttonColor || '#C5A065' }}
                              />
                            )}
                          </div>
                          <span className="text-sm text-gray-700 capitalize">
                            {type === 'heer' ? 'De heer' : 'Mevrouw'}
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>

                  {/* Voornaam */}
                  <div className="grid grid-cols-[30%_70%] items-center gap-4">
                    <label className="text-sm font-bold text-gray-700">Voornaam</label>
                    <div className="w-full">
                      <input
                        type="text"
                        value={voornaam}
                        onChange={(e) => {
                          setVoornaam(e.target.value);
                          if (validationErrors.voornaam)
                            {setValidationErrors((prev) => ({ ...prev, voornaam: '' }));}
                          // FIX: Tracking toevoegen
                          if (!hasTrackedFormInteraction.current && trackEvent) {
                            hasTrackedFormInteraction.current = true;
                            trackEvent('interaction_details_form', { field: 'voornaam' }).catch(
                              console.error,
                            );
                          }
                        }}
                        placeholder="Voer uw voornaam in"
                        className={`w-full rounded-lg border-none p-3 text-sm focus:ring-1 ${validationErrors.voornaam ? 'ring-2 ring-red-500' : ''}`}
                        style={{
                          backgroundColor: headerBackgroundColor || '#F3F1EC',
                          outlineColor: buttonColor || '#C5A065',
                        }}
                      />
                      {validationErrors.voornaam && (
                        <p className="mt-1 text-xs text-red-500">{validationErrors.voornaam}</p>
                      )}
                    </div>
                  </div>

                  {/* Achternaam */}
                  <div className="grid grid-cols-[30%_70%] items-center gap-4">
                    <label className="text-sm font-bold text-gray-700">Achternaam</label>
                    <div className="w-full">
                      <input
                        type="text"
                        value={achternaam}
                        onChange={(e) => {
                          setAchternaam(e.target.value);
                          if (validationErrors.achternaam)
                            {setValidationErrors((prev) => ({ ...prev, achternaam: '' }));}
                          // FIX: Tracking toevoegen
                          if (!hasTrackedFormInteraction.current && trackEvent) {
                            hasTrackedFormInteraction.current = true;
                            trackEvent('interaction_details_form', { field: 'achternaam' }).catch(
                              console.error,
                            );
                          }
                        }}
                        placeholder="Voer uw achternaam in"
                        className={`w-full rounded-lg border-none p-3 text-sm focus:ring-1 ${validationErrors.achternaam ? 'ring-2 ring-red-500' : ''}`}
                        style={{ backgroundColor: headerBackgroundColor || '#F3F1EC' }}
                      />
                      {validationErrors.achternaam && (
                        <p className="mt-1 text-xs text-red-500">{validationErrors.achternaam}</p>
                      )}
                    </div>
                  </div>

                  {/* Adres */}
                  <div className="grid grid-cols-[30%_70%] items-center gap-4">
                    <label className="text-sm font-bold text-gray-700">Adres</label>
                    <div className="w-full">
                      <input
                        type="text"
                        value={adres}
                        onChange={(e) => {
                          setAdres(e.target.value);
                          if (validationErrors.adres)
                            {setValidationErrors((prev) => ({ ...prev, adres: '' }));}
                          // FIX: Tracking toevoegen
                          if (!hasTrackedFormInteraction.current && trackEvent) {
                            hasTrackedFormInteraction.current = true;
                            trackEvent('interaction_details_form', { field: 'adres' }).catch(
                              console.error,
                            );
                          }
                        }}
                        placeholder="Voer uw adres in"
                        className={`w-full rounded-lg border-none p-3 text-sm focus:ring-1 ${validationErrors.adres ? 'ring-2 ring-red-500' : ''}`}
                        style={{ backgroundColor: headerBackgroundColor || '#F3F1EC' }}
                      />
                      {validationErrors.adres && (
                        <p className="mt-1 text-xs text-red-500">{validationErrors.adres}</p>
                      )}
                    </div>
                  </div>

                  {/* Postcode */}
                  <div className="grid grid-cols-[30%_70%] items-center gap-4">
                    <label className="text-sm font-bold text-gray-700">Postcode</label>
                    <div className="w-full">
                      <input
                        type="text"
                        value={postcode}
                        onChange={handlePostcodeChange}
                        placeholder="Voer uw postcode in"
                        className={`w-full rounded-lg border-none p-3 text-sm focus:ring-1 ${validationErrors.postcode ? 'ring-2 ring-red-500' : ''}`}
                        style={{ backgroundColor: headerBackgroundColor || '#F3F1EC' }}
                      />
                      {validationErrors.postcode && (
                        <p className="mt-1 text-xs text-red-500">{validationErrors.postcode}</p>
                      )}
                    </div>
                  </div>

                  {/* Plaats */}
                  <div className="grid grid-cols-[30%_70%] items-center gap-4">
                    <label className="text-sm font-bold text-gray-700">Plaats</label>
                    <div className="w-full">
                      <input
                        type="text"
                        value={plaats}
                        onChange={(e) => {
                          setPlaats(e.target.value);
                          if (validationErrors.plaats)
                            {setValidationErrors((prev) => ({ ...prev, plaats: '' }));}
                        }}
                        placeholder="Voer uw plaats in"
                        className={`w-full rounded-lg border-none p-3 text-sm focus:ring-1 ${validationErrors.plaats ? 'ring-2 ring-red-500' : ''}`}
                        style={{ backgroundColor: headerBackgroundColor || '#F3F1EC' }}
                      />
                      {validationErrors.plaats && (
                        <p className="mt-1 text-xs text-red-500">{validationErrors.plaats}</p>
                      )}
                    </div>
                  </div>

                  {/* Land */}
                  <div className="grid grid-cols-[30%_70%] items-center gap-4">
                    <label className="text-sm font-bold text-gray-700">Land</label>
                    <div
                      className={`relative w-full rounded-lg ${validationErrors.land ? 'ring-2 ring-red-500' : ''}`}
                      style={{ backgroundColor: headerBackgroundColor || '#F3F1EC' }}
                    >
                      <SearchableSelect
                        options={COUNTRIES}
                        value={land}
                        onChange={(val) => {
                          setLand(typeof val === 'string' ? val : '');
                          if (validationErrors.land)
                            {setValidationErrors((prev) => ({ ...prev, land: '' }));}
                        }}
                        placeholder="Selecteer uw land"
                        className="w-full border-none bg-transparent p-3 text-sm shadow-none outline-none placeholder:text-gray-400"
                        style={{ minHeight: '44px' }} // Zorgt voor minimale hoogte consistentie
                      />
                    </div>
                  </div>
                  {validationErrors.land && (
                    <div className="col-start-2">
                      <p className="mt-1 text-xs text-red-500">{validationErrors.land}</p>
                    </div>
                  )}

                  {/* Geboortedatum */}
                  <div className="grid grid-cols-[30%_70%] items-center gap-4">
                    <label className="text-sm font-bold text-gray-700">Geboortedatum</label>
                    <div className="w-full">
                      <input
                        type="text"
                        value={geboortedatum}
                        onChange={handleBirthdateChange}
                        placeholder="dd-mm-jjjj"
                        maxLength={10}
                        className={`w-full rounded-lg border-none p-3 text-sm focus:ring-1 ${validationErrors.geboortedatum ? 'ring-2 ring-red-500' : ''}`}
                        style={{ backgroundColor: headerBackgroundColor || '#F3F1EC' }}
                      />
                      {validationErrors.geboortedatum && (
                        <p className="mt-1 text-xs text-red-500">
                          {validationErrors.geboortedatum}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Telefoon */}
                  <div className="grid grid-cols-[30%_70%] items-center gap-4">
                    <label className="text-sm font-bold text-gray-700">Telefoon</label>
                    <div className="w-full">
                      <input
                        type="tel"
                        value={telefoon}
                        onChange={(e) => {
                          setTelefoon(e.target.value);
                          if (validationErrors.telefoon)
                            {setValidationErrors((prev) => ({ ...prev, telefoon: '' }));}
                        }}
                        placeholder="Voer uw telefoonnummer in"
                        className={`w-full rounded-lg border-none p-3 text-sm focus:ring-1 ${validationErrors.telefoon ? 'ring-2 ring-red-500' : ''}`}
                        style={{ backgroundColor: headerBackgroundColor || '#F3F1EC' }}
                      />
                      {validationErrors.telefoon && (
                        <p className="mt-1 text-xs text-red-500">{validationErrors.telefoon}</p>
                      )}
                    </div>
                  </div>

                  {/* E-mailadres */}
                  <div className="grid grid-cols-[30%_70%] items-center gap-4">
                    <label className="text-sm font-bold text-gray-700">E-mailadres</label>
                    <div className="w-full">
                      <input
                        type="email"
                        value={emailadres}
                        onChange={(e) => {
                          setEmailadres(e.target.value);
                          if (validationErrors.emailadres)
                            {setValidationErrors((prev) => ({ ...prev, emailadres: '' }));}
                          // FIX: Tracking toevoegen
                          if (!hasTrackedFormInteraction.current && trackEvent) {
                            hasTrackedFormInteraction.current = true;
                            trackEvent('interaction_details_form', { field: 'emailadres' }).catch(
                              console.error,
                            );
                          }
                        }}
                        placeholder="Voer uw e-mailadres in"
                        className={`w-full rounded-lg border-none p-3 text-sm focus:ring-1 ${validationErrors.emailadres ? 'ring-2 ring-red-500' : ''}`}
                        style={{ backgroundColor: headerBackgroundColor || '#F3F1EC' }}
                      />
                      {validationErrors.emailadres && (
                        <p className="mt-1 text-xs text-red-500">{validationErrors.emailadres}</p>
                      )}
                    </div>
                  </div>
                </form>
              </div>

              {/* 3. Uw Boeking Samenvatting (Stap 2) */}
              <div className="mx-4 mt-8">
                <BookingSummary
                  tripName={trip.reisnaam}
                  startDate={trip.startdatum}
                  endDate={trip.einddatum}
                  durationDays={durationDays}
                  personsConfig={personsConfig}
                  travelers={travelers}
                  roomtypes={roomtypes}
                  selectedRooms={selectedRooms}
                  extras={extras}
                  selectedExtras={selectedExtras}
                  backgroundColor={backgroundColor}
                  buttonColor={buttonColor}
                  textColor={textColor}
                  headerBackgroundColor={headerBackgroundColor}
                  depositEnabled={depositEnabled}
                  depositPercentage={depositPercentage}
                  totalTravelers={totalTravelers}
                  totalSelectedSpots={totalSelectedSpots}
                  bookingStep={bookingStep}
                  setBookingStep={setBookingStep}
                  paymentRegulation={paymentRegulation}
                  setPaymentRegulation={setPaymentRegulation}
                  tripId={tripId}
                  organisationId={organisationId}
                  discountCodeId={discountCodeId}
                  discountAmount={discountAmount}
                  setDiscountCodeId={setDiscountCodeId}
                  setDiscountAmount={setDiscountAmount}
                  isSoldOut={isSoldOut}
                  trackEvent={trackEvent}
                />
              </div>

              {/* Betaalmethoden Sectie (Onder de kaart) */}
              <div className="mx-4 mt-8 rounded-[32px] border border-gray-100 bg-white p-6 shadow-sm">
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
                          if (validationErrors.paymentProvider)
                            {setValidationErrors((prev) => ({ ...prev, paymentProvider: '' }));}
                          // FIX: Tracking toevoegen
                          if (trackEvent) {
                            trackEvent('interaction_payment_method', { method: 'ideal' }).catch(
                              console.error,
                            );
                          }
                        }}
                        className="sr-only"
                      />
                      <div
                        className={`mr-3 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${paymentProvider === 'ideal' ? '' : 'border-gray-300'}`}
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
                        className={`flex-1 ${paymentProvider === 'ideal' ? 'font-bold text-black' : 'text-gray-500'}`}
                      >
                        iDEAL
                      </span>
                      <img
                        src="/logos/ideal_icon.png"
                        alt="iDEAL"
                        className="h-6 w-auto object-contain"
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
                          if (validationErrors.paymentProvider)
                            {setValidationErrors((prev) => ({ ...prev, paymentProvider: '' }));}
                          // FIX: Tracking toevoegen
                          if (trackEvent) {
                            trackEvent('interaction_payment_method', {
                              method: 'bancontact',
                            }).catch(console.error);
                          }
                        }}
                        className="sr-only"
                      />
                      <div
                        className={`mr-3 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${paymentProvider === 'bancontact' ? '' : 'border-gray-300'}`}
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
                        className={`flex-1 ${paymentProvider === 'bancontact' ? 'font-bold text-black' : 'text-gray-500'}`}
                      >
                        Bancontact
                      </span>
                      <img
                        src="/logos/bancontact_logo.png"
                        alt="Bancontact"
                        className="h-6 w-auto object-contain"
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
                          if (validationErrors.paymentProvider)
                            {setValidationErrors((prev) => ({ ...prev, paymentProvider: '' }));}
                          // FIX: Tracking toevoegen
                          if (trackEvent) {
                            trackEvent('interaction_payment_method', {
                              method: 'creditcard',
                            }).catch(console.error);
                          }
                        }}
                        className="sr-only"
                      />
                      <div
                        className={`mr-3 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${paymentProvider === 'creditcard' ? '' : 'border-gray-300'}`}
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
                        className={`flex-1 ${paymentProvider === 'creditcard' ? 'font-bold text-black' : 'text-gray-500'}`}
                      >
                        Credit-/Debetkaarten
                      </span>
                      <div className="flex items-center gap-2">
                        <img
                          src="/logos/mastercard_icon.png"
                          alt="Mastercard"
                          className="h-6 w-auto object-contain"
                        />
                        <img
                          src="/logos/visa_icon.png"
                          alt="Visa"
                          className="h-[14px] w-auto object-contain"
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
                          if (validationErrors.paymentProvider)
                            {setValidationErrors((prev) => ({ ...prev, paymentProvider: '' }));}
                          // FIX: Tracking toevoegen
                          if (trackEvent) {
                            trackEvent('interaction_payment_method', { method: 'cash' }).catch(
                              console.error,
                            );
                          }
                        }}
                        className="sr-only"
                      />
                      <div
                        className={`mr-3 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${paymentProvider === 'cash' ? '' : 'border-gray-300'}`}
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
                        className={`flex-1 ${paymentProvider === 'cash' ? 'font-bold text-black' : 'text-gray-500'}`}
                      >
                        Contant betalen
                      </span>
                    </label>
                  )}
                </div>
                {validationErrors.paymentProvider && (
                  <p className="mt-2 text-xs text-red-500">{validationErrors.paymentProvider}</p>
                )}
              </div>

              {/* Voorwaarden & Submit Button */}
              <div className="mx-4 mt-8 rounded-[32px] border border-gray-100 bg-white p-6 shadow-sm">
                {/* Voorwaarden */}
                <label
                  className={`flex cursor-pointer items-start gap-3 transition-colors ${validationErrors.termsAccepted ? 'rounded-xl border border-red-100 bg-red-50 p-4' : ''}`}
                >
                  <div className="relative flex items-center">
                    <input
                      type="checkbox"
                      checked={termsAccepted}
                      onChange={(e) => {
                        setTermsAccepted(e.target.checked);
                        if (validationErrors.termsAccepted)
                          {setValidationErrors((prev) => ({ ...prev, termsAccepted: '' }));}
                      }}
                      className="peer h-5 w-5 cursor-pointer appearance-none rounded border border-gray-300 transition-all"
                      style={
                        termsAccepted
                          ? {
                              borderColor: buttonColor || '#C5A065',
                              backgroundColor: buttonColor || '#C5A065',
                            }
                          : {}
                      }
                    />
                    <svg
                      className="pointer-events-none absolute top-1/2 left-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 text-white opacity-0 transition-opacity peer-checked:opacity-100"
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <polyline points="20 6 9 17 4 12"></polyline>
                    </svg>
                  </div>
                  <span className="text-sm leading-snug text-gray-600">
                    Ik ga akkoord met de{' '}
                    <a href="#" className="font-medium text-gray-900 underline">
                      algemene voorwaarden
                    </a>{' '}
                    en het{' '}
                    <a href="#" className="font-medium text-gray-900 underline">
                      privacybeleid
                    </a>
                    .
                  </span>
                </label>
                {validationErrors.termsAccepted && (
                  <p className="mt-2 px-1 text-xs font-medium text-red-500">
                    {validationErrors.termsAccepted}
                  </p>
                )}

                {/* Submit Button */}
                <div className="pt-6">
                  <button
                    type="button"
                    onClick={handleSubmit}
                    disabled={isSubmitting || !isFormValid}
                    className={`flex w-full items-center justify-center rounded-xl py-4 text-lg font-bold text-white shadow-lg transition-all ${
                      isSubmitting || !isFormValid
                        ? 'cursor-not-allowed opacity-50 shadow-none'
                        : 'hover:shadow-xl active:scale-[0.98]'
                    }`}
                    style={{ backgroundColor: buttonColor || '#bf9b30' }}
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                        Bezig met verwerken...
                      </>
                    ) : (
                      'Boeken'
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {activeTab === 'info' && (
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
      )}

      {activeTab === 'faq' && (
        <div className="px-4 py-6">
          {faq && Array.isArray(faq) && faq.length > 0 ? (
            <div className="space-y-4">
              {faq.map((item: any, index: number) => (
                <div key={index} className="border-b border-gray-200 pb-4">
                  {/* Check op question OF vraag */}
                  <h3 className="mb-2 font-bold text-gray-900">
                    {item.question || item.vraag || `Vraag ${index + 1}`}
                  </h3>
                  {/* Check op answer OF antwoord */}
                  <div
                    className="prose prose-sm max-w-none text-sm text-gray-600"
                    dangerouslySetInnerHTML={{
                      __html: DOMPurify.sanitize(item.answer || item.antwoord || 'Geen antwoord beschikbaar.'),
                    }}
                  />
                </div>
              ))}
            </div>
          ) : (
            <p className="text-gray-500">Geen veelgestelde vragen beschikbaar.</p>
          )}
        </div>
      )}
    </div>
  );
}
