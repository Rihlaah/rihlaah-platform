'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

import { Bus, Clock, Edit2, Hotel, MapPin, Plane, Train } from 'lucide-react';

import { airlines, airports, cities, getHotelsForCity } from '@/lib/constants/airports';
import { guideService, tripService, userService } from '@/lib/database';
import { supabase } from '@/lib/supabase/client';
import OrganisatorHeader from '@/components/ui/OrganisatorHeader';
import PageTitle from '@/components/ui/PageTitle';
import SectionTitle from '@/components/ui/SectionTitle';

import type { Guide, TripFormData, User } from '@/lib/types';

// Definieer eerst een losse type voor de form data van een vlucht segment
export interface FlightSegmentData {
  flight_type: string;
  flight_number: string;
  departure_airport: string;
  airline: string;
  departure_time: string;
  arrival_airport: string;
  arrival_time: string;
  flight_date?: string; // Optioneel, vaak gekoppeld aan startdatum
}

interface TripCreationData {
  // Step 1: Basic trip info
  reisnaam: string;
  startdatum: string;
  einddatum: string;
  begeleider_id: string;
  aantal_steden: number;

  // Step 2: Cities and hotels (now part of timeline)
  cities: Array<{
    city: string;
    hotel_name: string;
    check_in_date: string;
    check_out_date: string;
    check_in_time: string;
    check_out_time: string;
    nights: number; // Aantal nachten
    check_in_time_override?: boolean; // Of gebruiker tijd heeft aangepast
    check_out_time_override?: boolean;
  }>;

  // Step 3: Outbound flight - Nu arrays van segmenten!
  heenvlucht: FlightSegmentData[];

  // Step 4: Return flight - Nu arrays van segmenten!
  terugvlucht: FlightSegmentData[];

  // Step 5: Transport (now part of timeline)
  transport: Array<{
    route_name: string;
    transport_type: string;
    transport_date: string;
    transport_time: string;
  }>;

  // Transport modes tussen steden (voor trein generator)
  transportModes: Array<{
    mode: 'bus' | 'train' | '';
    trainDepartureTime?: string; // Alleen voor trein
    busDepartureTime?: string; // Alleen voor bus
  }>;

  // Airport transfer tijden (aanpasbaar)
  arrivalTransferTime: string;
  arrivalTransferOverride: boolean;
  departureTransferTime: string;
  departureTransferOverride: boolean;
}

const STEP_NAMES: Record<number, string> = {
  1: 'Reisgegevens',
  2: 'Heenvlucht',
  3: 'Terugvlucht',
  4: 'Verblijf & Route',
  5: 'Logistieke Tijdlijn',
};

export default function NieuweReisPage() {
  const [user, setUser] = useState<User | null>(null);
  const [guides, setGuides] = useState<Guide[]>([]);
  const [currentStep, setCurrentStep] = useState(1);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  const [formData, setFormData] = useState<TripCreationData>({
    reisnaam: '',
    startdatum: '',
    einddatum: '',
    begeleider_id: '',
    aantal_steden: 2,
    cities: [
      {
        city: '',
        hotel_name: '',
        check_in_date: '',
        check_out_date: '',
        check_in_time: '',
        check_out_time: '',
        nights: 0,
      },
      {
        city: '',
        hotel_name: '',
        check_in_date: '',
        check_out_date: '',
        check_in_time: '',
        check_out_time: '',
        nights: 0,
      },
    ],
    // Nu arrays met één initieel segment
    heenvlucht: [
      {
        flight_type: 'Direct',
        flight_number: '',
        departure_airport: '',
        airline: '',
        departure_time: '',
        arrival_airport: '',
        arrival_time: '',
        flight_date: '',
      },
    ],
    terugvlucht: [
      {
        flight_type: 'Direct',
        flight_number: '',
        departure_airport: '',
        airline: '',
        departure_time: '',
        arrival_airport: '',
        arrival_time: '',
        flight_date: '',
      },
    ],
    transport: [],
    transportModes: [{ mode: '' }, { mode: '' }],
    arrivalTransferTime: '',
    arrivalTransferOverride: false,
    departureTransferTime: '',
    departureTransferOverride: false,
  });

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

        // Load guides for this organization
        if (userData.organisatie_id) {
          const guidesData = await guideService.getByOrganisatieId(userData.organisatie_id);
          setGuides(guidesData);
        }
      } catch (err: unknown) {
        console.error('Error getting user:', err);
        router.push('/login');
      } finally {
        setLoading(false);
      }
    };

    getUser();
  }, [router]);

  const handleInputChange = (field: string, value: unknown) => {
    setFormData((prev) => {
      const newData = {
        ...prev,
        [field]: value,
      };

      // If aantal_steden changes, adjust the cities array
      if (field === 'aantal_steden') {
        const newAantalSteden = value as number;
        const currentCities = prev.cities;

        if (newAantalSteden > currentCities.length) {
          // Add new empty city objects
          const newCities = [...currentCities];
          for (let i = currentCities.length; i < newAantalSteden; i++) {
            newCities.push({
              city: '',
              hotel_name: '',
              check_in_date: '',
              check_out_date: '',
              check_in_time: '',
              check_out_time: '',
              nights: 0,
            });
          }
          newData.cities = newCities;

          // Also update transportModes array
          const newTransportModes = [...prev.transportModes];
          for (let i = prev.transportModes.length; i < newAantalSteden - 1; i++) {
            newTransportModes.push({ mode: '' });
          }
          newData.transportModes = newTransportModes;
        } else if (newAantalSteden < currentCities.length) {
          // Remove excess city objects
          newData.cities = currentCities.slice(0, newAantalSteden);
          newData.transportModes = prev.transportModes.slice(0, newAantalSteden - 1);
        }
      }

      return newData;
    });
  };

  const handleCityChange = (index: number, field: string, value: string | number) => {
    setFormData((prev) => ({
      ...prev,
      cities: prev.cities.map((city, i) => (i === index ? { ...city, [field]: value } : city)),
    }));
  };

  const handleTransportModeChange = (index: number, mode: 'bus' | 'train' | '', time?: string) => {
    setFormData((prev) => {
      // 1. Update de transport modus en tijd
      const newTransportModes = prev.transportModes.map((tm, i) =>
        i === index
          ? {
              ...tm,
              mode,
              ...(mode === 'bus' ? { busDepartureTime: time || '' } : {}),
              ...(mode === 'train' ? { trainDepartureTime: time || '' } : {}),
            }
          : tm,
      );

      // 2. CRUCIAAL: Reset de check-out override van de vertrekstad.
      // Als de gebruiker de transporttijd aanpast, moet de check-out tijd van het hotel
      // daarvoor weer automatisch berekend worden (override opheffen).
      const newCities = prev.cities.map((city, i) =>
        i === index
          ? { ...city, check_out_time_override: false } // Reset de blokkade zodat calculator zijn werk kan doen
          : city,
      );

      return {
        ...prev,
        transportModes: newTransportModes,
        cities: newCities,
      };
    });
  };

  const handleTimeOverride = (
    cityIndex: number,
    field: 'check_in_time' | 'check_out_time',
    value: string,
  ) => {
    setFormData((prev) => ({
      ...prev,
      cities: prev.cities.map((city, i) =>
        i === cityIndex
          ? {
              ...city,
              [field]: value,
              [`${field}_override`]: true,
            }
          : city,
      ),
    }));
  };

  const handleTransferOverride = (type: 'arrival' | 'departure', time: string) => {
    setFormData((prev) => {
      // Basis update voor de transfer tijd
      const updates: Partial<TripCreationData> = {
        [type === 'arrival' ? 'arrivalTransferTime' : 'departureTransferTime']: time,
        [type === 'arrival' ? 'arrivalTransferOverride' : 'departureTransferOverride']:
          time !== '' && time !== null,
      };

      // CRUCIAAL: Als we de 'arrival' transfer aanpassen, resetten we de override van Stad 1.
      // Hierdoor forceert de calculateLogistics (useEffect) direct hierna de nieuwe berekende tijd.
      if (type === 'arrival' && prev.cities.length > 0) {
        updates.cities = prev.cities.map((city, index) =>
          index === 0
            ? { ...city, check_in_time_override: false } // Reset de blokkade
            : city,
        );
      }

      // NIEUWE LOGICA: Voor vertrek (Laatste Hotel Check-out reset)
      else if (type === 'departure' && prev.cities.length > 0) {
        const lastCityIndex = prev.aantal_steden - 1;
        updates.cities = prev.cities.map((city, index) =>
          index === lastCityIndex
            ? { ...city, check_out_time_override: false } // Reset de blokkade
            : city,
        );
      }

      return {
        ...prev,
        ...updates,
      };
    });
  };

  interface FlightChangeParams {
    type: 'heen' | 'terug';
    index: number;
    field: string;
    value: string;
  }

  const handleFlightChange = ({ type, index, field, value }: FlightChangeParams) => {
    const flightKey = type === 'heen' ? 'heenvlucht' : 'terugvlucht';
    setFormData((prev) => {
      const newFlights = prev[flightKey].map((flight, segmentIndex) =>
        segmentIndex === index ? { ...flight, [field]: value } : flight,
      );
      return { ...prev, [flightKey]: newFlights };
    });
  };

  const addFlightSegment = (type: 'heen' | 'terug') => {
    setFormData((prev) => {
      const flights = prev[type === 'heen' ? 'heenvlucht' : 'terugvlucht'];
      const lastFlight = flights[flights.length - 1];

      // Slimme default: departure_airport van nieuw segment = arrival_airport van vorige
      const newSegment: FlightSegmentData = {
        flight_type: '',
        flight_number: '',
        departure_airport: lastFlight?.arrival_airport || '',
        airline: '',
        departure_time: '',
        arrival_airport: '',
        arrival_time: '',
        flight_date:
          lastFlight?.flight_date || (type === 'heen' ? prev.startdatum : prev.einddatum),
      };

      return {
        ...prev,
        [type === 'heen' ? 'heenvlucht' : 'terugvlucht']: [...flights, newSegment],
      };
    });
  };

  const removeFlightSegment = (type: 'heen' | 'terug', index: number) => {
    setFormData((prev) => {
      const flights = prev[type === 'heen' ? 'heenvlucht' : 'terugvlucht'];

      // Zorg dat er altijd minimaal 1 segment overblijft
      if (flights.length <= 1) {
        return prev;
      }

      return {
        ...prev,
        [type === 'heen' ? 'heenvlucht' : 'terugvlucht']: flights.filter((_, i) => i !== index),
      };
    });
  };

  // Helper function to convert DD-MM-YYYY to YYYY-MM-DD
  const convertDateToYYYYMMDD = (dateString: string) => {
    if (!dateString) {
      return '';
    }
    // Check if it's already YYYY-MM-DD
    if (dateString.match(/^\d{4}-\d{2}-\d{2}$/)) {
      return dateString;
    }
    // Assume DD-MM-YYYY and convert
    const parts = dateString.split('-');
    if (parts.length === 3) {
      return `${parts[2]}-${parts[1]}-${parts[0]}`;
    }
    return dateString; // Return as is if not a recognized format
  };

  const fetchFlightData = async (type: 'heen' | 'terug', index: number) => {
    const flights = formData[type === 'heen' ? 'heenvlucht' : 'terugvlucht'];
    const flightData = flights[index];

    if (!flightData) {
      alert('Vlucht segment niet gevonden');
      return;
    }

    // Get the actual date value (either from flight_date or fallback to startdatum/einddatum)
    const rawDate =
      flightData.flight_date || (type === 'heen' ? formData.startdatum : formData.einddatum);
    const actualDate = convertDateToYYYYMMDD(rawDate);

    if (!flightData.flight_number || !actualDate) {
      alert('Vul eerst het vluchtnummer en de datum in');
      return;
    }

    try {
      const response = await fetch(
        `/api/flights/${flightData.flight_number}?direction=${type}&date=${actualDate}`,
      );
      if (response.ok) {
        const data = await response.json();

        if (data.error) {
          alert(data.error);
          return;
        }

        setFormData((prev) => {
          const currentFlights = prev[type === 'heen' ? 'heenvlucht' : 'terugvlucht'];
          const newFlights = currentFlights.map((flight, i) =>
            i === index
              ? {
                  ...flight,
                  airline: data.airline || '',
                  departure_airport: data.departure_airport || '',
                  arrival_airport: data.arrival_airport || '',
                  departure_time: data.departure_time || '',
                  arrival_time: data.arrival_time || '',
                  flight_type: data.flight_type === 'direct' ? 'Direct' : 'Met overstap',
                }
              : flight,
          );

          return {
            ...prev,
            [type === 'heen' ? 'heenvlucht' : 'terugvlucht']: newFlights,
          };
        });
      } else {
        const errorData = await response.json();
        alert(`Fout bij ophalen vluchtgegevens: ${errorData.error || response.statusText}`);
      }
    } catch (err: unknown) {
      console.error('Error fetching flight data:', err);
      alert('Er is een fout opgetreden bij het ophalen van de vluchtgegevens.');
    }
  };

  // Helper: Add hours to time string (HH:mm format) - kept for backward compatibility
  const addHoursToTime = (timeStr: string, hours: number): string => {
    if (!timeStr) {
      return '';
    }
    const [hoursStr, minutesStr] = timeStr.split(':').map(Number);
    const date = new Date();
    date.setHours(hoursStr + hours, minutesStr, 0, 0);
    return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  };

  // Helper: Add days to date string (YYYY-MM-DD format)
  const addDaysToDate = (dateStr: string, days: number): string => {
    if (!dateStr) {
      return '';
    }
    const date = new Date(dateStr);
    date.setDate(date.getDate() + days);
    return date.toISOString().split('T')[0];
  };

  // New helper: Calculate date and time with rollover support
  const calculateDateTime = (
    baseDate: string,
    baseTime: string,
    hoursToAdd: number,
  ): { date: string; time: string } => {
    if (!baseDate || !baseTime) {
      return { date: baseDate, time: baseTime };
    }

    // Create a date object from the base date and time
    // Use UTC to avoid timezone issues
    const [year, month, day] = baseDate.split('-').map(Number);
    const [hours, minutes] = baseTime.split(':').map(Number);

    // Create date object in local timezone
    const dateObj = new Date(year, month - 1, day, hours, minutes, 0, 0);

    // Add hours (can be negative)
    dateObj.setHours(dateObj.getHours() + hoursToAdd);

    // Extract the new date and time
    const newYear = dateObj.getFullYear();
    const newMonth = String(dateObj.getMonth() + 1).padStart(2, '0');
    const newDay = String(dateObj.getDate()).padStart(2, '0');
    const newHours = String(dateObj.getHours()).padStart(2, '0');
    const newMinutes = String(dateObj.getMinutes()).padStart(2, '0');

    return {
      date: `${newYear}-${newMonth}-${newDay}`,
      time: `${newHours}:${newMinutes}`,
    };
  };

  // Helper: Format time for display
  const formatTime = (timeStr: string): string => {
    if (!timeStr) {
      return '';
    }
    return timeStr;
  };

  // Helper: Generate route string from flight segments
  const generateRouteString = (segments: FlightSegmentData[]): string => {
    if (!segments || segments.length === 0) {
      return '';
    }
    if (segments.length === 1) {
      return `${segments[0].departure_airport} → ${segments[0].arrival_airport}`;
    }
    // Multi-leg: show all airports
    const allAirports = [
      segments[0].departure_airport,
      ...segments.map((seg) => seg.arrival_airport),
    ];
    return allAirports.join(' → ');
  };

  // Helper: Generate flight details string (compact format)
  const generateFlightDetails = (segments: FlightSegmentData[]): string => {
    if (!segments || segments.length === 0) {
      return '';
    }
    if (segments.length === 1) {
      const seg = segments[0];
      return `${seg.flight_number || 'N/A'} (${seg.departure_airport?.split(' - ')[0] || ''}-${seg.arrival_airport?.split(' - ')[0] || ''})`;
    }
    // Multi-leg: show all segments
    return segments
      .map((seg) => {
        const dep = seg.departure_airport?.split(' - ')[0] || '';
        const arr = seg.arrival_airport?.split(' - ')[0] || '';
        return `${seg.flight_number || 'N/A'} (${dep}-${arr})`;
      })
      .join(' • ');
  };

  // Main logistics calculator
  const calculateLogistics = useCallback(() => {
    // Veiligheid: Check of er vluchten zijn
    if (!formData.heenvlucht || formData.heenvlucht.length === 0) {
      return; // Not enough data yet
    }
    if (!formData.terugvlucht || formData.terugvlucht.length === 0) {
      return; // Not enough data yet
    }
    if (!formData.startdatum) {
      return; // Not enough data yet
    }

    // Selecteer laatste segment voor aankomst (heenvlucht)
    const lastHeenvlucht = formData.heenvlucht[formData.heenvlucht.length - 1];
    if (!lastHeenvlucht?.arrival_time) {
      return; // Not enough data yet
    }

    // Selecteer eerste segment voor vertrek (terugvlucht)
    const firstTerugvlucht = formData.terugvlucht[0];
    if (!firstTerugvlucht?.departure_time) {
      return; // Not enough data yet
    }

    setFormData((prev) => {
      const newData = { ...prev };
      const aantalSteden = prev.aantal_steden;
      const transportRecords: Array<{
        route_name: string;
        transport_type: string;
        transport_date: string;
        transport_time: string;
      }> = [];

      // STEP A: START - Airport > Hotel 1
      // Gebruik laatste segment voor aankomst (definitieve multi-leg logic)
      const lastHeenvluchtSegment = prev.heenvlucht[prev.heenvlucht.length - 1];
      const arrivalTime = lastHeenvluchtSegment.arrival_time;
      const arrivalDate = lastHeenvluchtSegment.flight_date || prev.startdatum;

      // 1. Calculate automatic default (+1u) - Dit werkt al goed
      const transferResult = calculateDateTime(arrivalDate, arrivalTime, 1);
      const calculatedArrivalTime = transferResult.time;
      const calculatedArrivalDate = transferResult.date;

      // 2. Determine FINAL time & date based on override
      let finalArrivalTime = calculatedArrivalTime;
      let finalArrivalDate = calculatedArrivalDate;

      if (prev.arrivalTransferOverride && prev.arrivalTransferTime) {
        finalArrivalTime = prev.arrivalTransferTime;

        // SMART DATE ROLLOVER LOGIC:
        // Convert both times to minutes to compare them strictly
        const [flightH, flightM] = arrivalTime.split(':').map(Number);
        const [transH, transM] = finalArrivalTime.split(':').map(Number);
        const flightMinutes = flightH * 60 + flightM;
        const transMinutes = transH * 60 + transM;

        // LOGICA: Als de handmatige tijd (01:05) kleiner is dan aankomsttijd (23:05),
        // dan gaan we er vanuit dat dit de volgende ochtend is.
        if (transMinutes < flightMinutes) {
          finalArrivalDate = addDaysToDate(arrivalDate, 1);
        } else {
          finalArrivalDate = arrivalDate;
        }
      } else {
        // No override? Sync state with calculated values
        newData.arrivalTransferTime = calculatedArrivalTime;
      }

      // 3. Push Transport Record with CORRECT Date
      transportRecords.push({
        route_name: `${lastHeenvluchtSegment.arrival_airport} > ${prev.cities[0]?.hotel_name || prev.cities[0]?.city || 'Hotel Stad 1'}`,
        transport_type: 'Bus',
        transport_date: finalArrivalDate, // <--- Cruciaal: Gebruik de slimme datum
        transport_time: finalArrivalTime,
      });

      // 4. Hotel 1 Check-in: Dependent on Bus Transfer Time (+2h)
      if (newData.cities[0]) {
        // Gebruik de (eventueel aangepaste) bustijd als basis voor hotel check-in
        const hotel1CheckInResult = calculateDateTime(finalArrivalDate, finalArrivalTime, 2);
        const hotel1CheckInTime = hotel1CheckInResult.time;
        const hotel1CheckInDate = hotel1CheckInResult.date;

        // Calculate check-out based on nights
        const nights = newData.cities[0].nights > 0 ? newData.cities[0].nights : 3;
        const hotel1CheckOutDate = addDaysToDate(hotel1CheckInDate, nights);

        newData.cities[0] = {
          ...newData.cities[0],
          check_in_date: hotel1CheckInDate,
          check_in_time: newData.cities[0].check_in_time_override
            ? newData.cities[0].check_in_time
            : hotel1CheckInTime,
          check_out_date: hotel1CheckOutDate,
          check_out_time: newData.cities[0].check_out_time_override
            ? newData.cities[0].check_out_time
            : '',
        };
      }

      // STEP B: TUSSENREIS - Between cities
      for (let i = 0; i < aantalSteden - 1; i++) {
        const transportMode = prev.transportModes[i] || { mode: '' };
        const fromCity = prev.cities[i];
        const toCity = prev.cities[i + 1];

        if (!fromCity || !toCity) {
          continue;
        }

        // Get the check-out date from the previous city
        const busDate = fromCity.check_out_date || addDaysToDate(prev.startdatum, (i + 1) * 3);

        if (transportMode.mode === 'bus') {
          // Bus: Simple transport
          const busDepartureTime = transportMode.busDepartureTime || '';

          // Only create records and calculate times if departure time is set
          if (busDepartureTime) {
            transportRecords.push({
              route_name: `${fromCity.hotel_name || fromCity.city || `Hotel Stad ${i + 1}`} > ${toCity.hotel_name || toCity.city || `Hotel Stad ${i + 2}`}`,
              transport_type: 'Bus',
              transport_date: busDate,
              transport_time: busDepartureTime,
            });

            // Hotel 1 Check-out = Bus departure time
            if (newData.cities[i] && !newData.cities[i].check_out_time_override) {
              newData.cities[i].check_out_time = busDepartureTime;
            }

            // Hotel 2 Check-in = Bus departure + 8u (with date rollover)
            const hotel2CheckInResult = calculateDateTime(busDate, busDepartureTime, 8);
            const hotel2CheckInTime = hotel2CheckInResult.time;
            const hotel2CheckInDate = hotel2CheckInResult.date;
            const nights = newData.cities[i + 1].nights > 0 ? newData.cities[i + 1].nights : 3;
            const hotel2CheckOutDate = addDaysToDate(hotel2CheckInDate, nights);

            if (newData.cities[i + 1]) {
              newData.cities[i + 1] = {
                ...newData.cities[i + 1],
                check_in_date: hotel2CheckInDate,
                check_in_time: newData.cities[i + 1].check_in_time_override
                  ? newData.cities[i + 1].check_in_time
                  : hotel2CheckInTime,
                check_out_date: hotel2CheckOutDate,
                check_out_time: newData.cities[i + 1].check_out_time_override
                  ? newData.cities[i + 1].check_out_time
                  : '',
              };
            }
          }
        } else if (transportMode.mode === 'train') {
          // Trein: 3 records (Bus-Trein-Bus)
          const trainDepartureTime = transportMode.trainDepartureTime || '';

          // Only create records and calculate times if departure time is set
          if (trainDepartureTime) {
            // Bus 1: Hotel A > Station A (Treintijd - 3u) with date rollover
            const bus1Result = calculateDateTime(busDate, trainDepartureTime, -3);
            const bus1Time = bus1Result.time;
            const bus1Date = bus1Result.date;

            transportRecords.push({
              route_name: `${fromCity.hotel_name || fromCity.city || `Hotel Stad ${i + 1}`} > Station ${fromCity.city || `Stad ${i + 1}`}`,
              transport_type: 'Bus',
              transport_date: bus1Date,
              transport_time: bus1Time,
            });

            // Hotel 1 Check-out = Bus 1 time
            if (newData.cities[i] && !newData.cities[i].check_out_time_override) {
              newData.cities[i].check_out_time = bus1Time;
            }

            // Trein: Station A > Station B
            transportRecords.push({
              route_name: `Station ${fromCity.city} > Station ${toCity.city}`,
              transport_type: 'Trein',
              transport_date: busDate, // Train uses the original date
              transport_time: trainDepartureTime,
            });

            // Bus 2: Station B > Hotel B (Treintijd + 3u) with date rollover
            const bus2Result = calculateDateTime(busDate, trainDepartureTime, 3);
            const bus2Time = bus2Result.time;
            const bus2Date = bus2Result.date;

            transportRecords.push({
              route_name: `Station ${toCity.city || `Stad ${i + 2}`} > ${toCity.hotel_name || toCity.city || `Hotel Stad ${i + 2}`}`,
              transport_type: 'Bus',
              transport_date: bus2Date,
              transport_time: bus2Time,
            });

            // Hotel 2 Check-in = Bus 2 arrival + 1u (Treintijd + 4u) with date rollover
            const hotel2CheckInResult = calculateDateTime(busDate, trainDepartureTime, 4);
            const hotel2CheckInTime = hotel2CheckInResult.time;
            const hotel2CheckInDate = hotel2CheckInResult.date;
            const nights = newData.cities[i + 1].nights > 0 ? newData.cities[i + 1].nights : 3;
            const hotel2CheckOutDate = addDaysToDate(hotel2CheckInDate, nights);

            if (newData.cities[i + 1]) {
              newData.cities[i + 1] = {
                ...newData.cities[i + 1],
                check_in_date: hotel2CheckInDate,
                check_in_time: newData.cities[i + 1].check_in_time_override
                  ? newData.cities[i + 1].check_in_time
                  : hotel2CheckInTime,
                check_out_date: hotel2CheckOutDate,
                check_out_time: newData.cities[i + 1].check_out_time_override
                  ? newData.cities[i + 1].check_out_time
                  : '',
              };
            }
          }
        }
      }

      // STEP C: EINDE - Hotel Last > Airport (Backward Calculation)
      // Gebruik eerste segment voor vertrek (definitieve multi-leg logic)
      const lastCityIndex = aantalSteden - 1;
      const lastCity = prev.cities[lastCityIndex];
      if (lastCity) {
        const firstTerugvluchtSegment = prev.terugvlucht[0];
        const departureTime = firstTerugvluchtSegment.departure_time;
        const departureDate = firstTerugvluchtSegment.flight_date || prev.einddatum;

        // Calculate pickup time (-7u) with date rollover support
        const pickupResult = calculateDateTime(departureDate, departureTime, -7);
        const calculatedDepartureTime = pickupResult.time;
        const calculatedDepartureDate = pickupResult.date;
        const finalDepartureTime = prev.departureTransferOverride
          ? prev.departureTransferTime
          : calculatedDepartureTime;
        const finalDepartureDate = prev.departureTransferOverride
          ? departureDate
          : calculatedDepartureDate;

        // Update departureTransferTime if no override
        if (!prev.departureTransferOverride) {
          newData.departureTransferTime = calculatedDepartureTime;
        }

        transportRecords.push({
          route_name: `${lastCity.hotel_name || lastCity.city || `Hotel Stad ${lastCityIndex + 1}`} > ${firstTerugvluchtSegment.departure_airport}`,
          transport_type: 'Bus',
          transport_date: finalDepartureDate,
          transport_time: finalDepartureTime,
        });

        // Hotel Last Check-out = Transport time and date
        if (
          newData.cities[lastCityIndex] &&
          !newData.cities[lastCityIndex].check_out_time_override
        ) {
          newData.cities[lastCityIndex].check_out_time = finalDepartureTime;
          // Also update check-out date if it's different
          if (newData.cities[lastCityIndex].check_out_date !== finalDepartureDate) {
            newData.cities[lastCityIndex].check_out_date = finalDepartureDate;
          }
        }
      }

      newData.transport = transportRecords;
      return newData;
    });
  }, [formData]);

  // Auto-calculate logistics when relevant data changes (only in Step 5)
  const lastHeenvluchtSegment = formData.heenvlucht[formData.heenvlucht.length - 1];
  const firstTerugvluchtSegment = formData.terugvlucht[0];
  const heenvluchtLength = formData.heenvlucht.length;
  const terugvluchtLength = formData.terugvlucht.length;
  const cityNightsKey = formData.cities.map((city) => city.nights).join(',');

  useEffect(() => {
    const hasValidFlightData =
      currentStep === 5 &&
      heenvluchtLength > 0 &&
      lastHeenvluchtSegment?.arrival_time &&
      terugvluchtLength > 0 &&
      firstTerugvluchtSegment?.departure_time &&
      formData.startdatum;

    if (hasValidFlightData) {
      calculateLogistics();
    }
  }, [
    lastHeenvluchtSegment?.arrival_time,
    lastHeenvluchtSegment?.arrival_airport,
    heenvluchtLength,
    firstTerugvluchtSegment?.departure_time,
    firstTerugvluchtSegment?.departure_airport,
    terugvluchtLength,
    formData.startdatum,
    formData.einddatum,
    formData.aantal_steden,
    formData.transportModes,
    cityNightsKey,
    formData.arrivalTransferTime,
    formData.arrivalTransferOverride,
    formData.departureTransferTime,
    formData.departureTransferOverride,
    currentStep,
    calculateLogistics,
  ]);

  const nextStep = () => {
    if (currentStep < 5) {
      // Changed to 5 steps
      const newStep = currentStep + 1;
      setCurrentStep(newStep);

      // Trigger logistics calculation when entering step 5
      if (newStep === 5) {
        setTimeout(() => {
          calculateLogistics();
        }, 100); // Small delay to ensure state is updated
      }
    }
  };

  const prevStep = () => {
    if (currentStep > 1) {
      setCurrentStep(currentStep - 1);
    }
  };

  const handleSubmit = async () => {
    if (!user?.organisatie_id) {
      return;
    }

    try {
      setSaving(true);
      setError(null);

      // Calculate number of days
      const startDate = new Date(formData.startdatum);
      const endDate = new Date(formData.einddatum);
      const aantalDagen =
        Math.ceil((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)) + 1;

      // Generate unique trip code
      const now = new Date();
      const timestamp = now.getTime().toString().slice(-6); // Last 6 digits of timestamp
      const reiscode = `UMR${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}${timestamp}`;

      // Find selected guide name
      const selectedGuide = guides.find((guide) => guide.id === formData.begeleider_id);
      const begeleiderNaam = selectedGuide
        ? `${selectedGuide.voornaam} ${selectedGuide.achternaam}`
        : null;

      // Create basic trip
      const tripData: TripFormData = {
        reisnaam: formData.reisnaam,
        reiscode: reiscode,
        aantal_dagen: aantalDagen,
        status: 'gepland',
        startdatum: formData.startdatum,
        einddatum: formData.einddatum ?? undefined,
        begeleider_id: formData.begeleider_id ?? undefined,
        begeleiders_info: begeleiderNaam ?? undefined,
        aantal_steden: formData.aantal_steden,
        groups_count: 0,
        pelgrims_count: 0,
      };

      // Get access token for API call
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        throw new Error('No session found');
      }

      // Create trip via secure API route
      const response = await fetch('/api/trips', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          organisatieId: user.organisatie_id,
          formData: tripData,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to create trip');
      }

      const result = await response.json();
      const newTrip = result.trip;

      // Create flights - Loop through all segments
      for (let i = 0; i < formData.heenvlucht.length; i++) {
        const segment = formData.heenvlucht[i];
        await tripService.createFlight(newTrip.id, {
          flight_type: 'heen',
          leg_order: i + 1, // 1-based index
          connection_type: segment.flight_type === 'Direct' ? 'direct' : 'met_overstap',
          airline: segment.airline,
          flight_number: segment.flight_number,
          departure_time: segment.departure_time,
          departure_airport: segment.departure_airport,
          arrival_airport: segment.arrival_airport,
          arrival_time: segment.arrival_time,
        });
      }

      for (let i = 0; i < formData.terugvlucht.length; i++) {
        const segment = formData.terugvlucht[i];
        await tripService.createFlight(newTrip.id, {
          flight_type: 'terug',
          leg_order: i + 1, // 1-based index
          connection_type: segment.flight_type === 'Direct' ? 'direct' : 'met_overstap',
          airline: segment.airline,
          flight_number: segment.flight_number,
          departure_time: segment.departure_time,
          departure_airport: segment.departure_airport,
          arrival_airport: segment.arrival_airport,
          arrival_time: segment.arrival_time,
        });
      }

      // Create accommodations
      for (const city of formData.cities) {
        if (city.city && city.hotel_name) {
          await tripService.createAccommodation(newTrip.id, {
            city: city.city,
            hotel_name: city.hotel_name,
            check_in_date: city.check_in_date,
            check_out_date: city.check_out_date,
            check_in_time: city.check_in_time,
            check_out_time: city.check_out_time,
          });
        }
      }

      // Create transport
      for (const transport of formData.transport) {
        if (transport.transport_type) {
          await tripService.createTransport(newTrip.id, {
            route_name: transport.route_name,
            transport_type: transport.transport_type,
            transport_date: transport.transport_date,
            transport_time: transport.transport_time,
          });
        }
      }

      // Redirect to trip details page
      router.push(`/dashboard/organisator/reizen/${newTrip.id}`);
    } catch (err: unknown) {
      console.error('Error creating trip:', err);
      const message = err instanceof Error ? err.message : '';
      if (message.includes('duplicate key value violates unique constraint')) {
        setError('Er bestaat al een reis met deze reiscode. Probeer het opnieuw.');
      } else if (message.includes('Database error')) {
        setError(`Database fout: ${message}`);
      } else {
        setError('Er is een fout opgetreden bij het aanmaken van de reis. Probeer het opnieuw.');
      }
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader currentPage="reizen" />
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          <div className="animate-pulse">
            <div className="mb-6 h-8 w-1/4 rounded bg-gray-200"></div>
            <div className="rounded-lg bg-white p-8 shadow">
              <div className="h-64 rounded bg-gray-200"></div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganisatorHeader currentPage="reizen" />

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Page Header */}
        <div className="mb-8">
          <PageTitle
            title="Nieuwe reis aanmaken"
            subtitle={`Stap ${currentStep} van 5 - ${STEP_NAMES[currentStep] ?? ''}`}
          />
        </div>

        {/* Form Card */}
        <div className="rounded-lg bg-white p-8 shadow">
          {error && (
            <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4">
              <p className="text-red-800">{error}</p>
            </div>
          )}

          {/* Step 1: Basic Trip Info */}
          {currentStep === 1 && (
            <div className="space-y-6">
              <div>
                <label className="mb-2 block text-lg text-gray-700">Reisnaam</label>
                <input
                  type="text"
                  value={formData.reisnaam}
                  onChange={(e) => handleInputChange('reisnaam', e.target.value)}
                  className="w-full border-b-2 border-yellow-400 px-3 py-3 text-lg focus:border-yellow-500 focus:outline-none"
                  placeholder="Bijv. Umrah december 2025"
                />
              </div>

              <div className="grid grid-cols-2 gap-6">
                <div>
                  <label className="mb-2 block text-lg text-gray-700">Startdatum</label>
                  <input
                    type="date"
                    value={formData.startdatum}
                    onChange={(e) => handleInputChange('startdatum', e.target.value)}
                    className="w-full border-b-2 border-yellow-400 px-3 py-3 text-lg focus:border-yellow-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-2 block text-lg text-gray-700">Einddatum</label>
                  <input
                    type="date"
                    value={formData.einddatum}
                    onChange={(e) => handleInputChange('einddatum', e.target.value)}
                    className="w-full border-b-2 border-yellow-400 px-3 py-3 text-lg focus:border-yellow-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-6">
                <div>
                  <label className="mb-2 block text-lg text-gray-700">Begeleider</label>
                  <select
                    value={formData.begeleider_id}
                    onChange={(e) => handleInputChange('begeleider_id', e.target.value)}
                    className="w-full rounded-lg border border-yellow-400 px-3 py-3 text-lg focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                  >
                    <option value="">Selecteer begeleider</option>
                    {guides.map((guide) => (
                      <option key={guide.id} value={guide.id}>
                        {guide.voornaam} {guide.achternaam}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-2 block text-lg text-gray-700">Aantal steden</label>
                  <select
                    value={formData.aantal_steden || 2}
                    onChange={(e) => handleInputChange('aantal_steden', parseInt(e.target.value))}
                    className="w-full rounded-lg border border-yellow-400 px-3 py-3 text-lg focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                  >
                    <option value={1}>1</option>
                    <option value={2}>2</option>
                    <option value={3}>3</option>
                    <option value={4}>4</option>
                    <option value={5}>5</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* Step 2: Outbound Flight */}
          {currentStep === 2 && (
            <div className="space-y-6">
              {formData.heenvlucht.map((segment, index) => (
                <div key={index} className="mb-4 rounded-lg border border-gray-200 p-4">
                  <div className="mb-4 flex items-center justify-between">
                    <h3 className="text-xl font-semibold text-gray-900">
                      {formData.heenvlucht.length > 1 ? `Vlucht ${index + 1}` : 'Heenvlucht'}
                    </h3>
                    {formData.heenvlucht.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeFlightSegment('heen', index)}
                        className="rounded-lg border border-red-300 px-3 py-2 text-sm text-red-600 transition-colors hover:bg-red-50"
                      >
                        Verwijder
                      </button>
                    )}
                  </div>

                  <div className="mb-4 grid grid-cols-3 gap-6">
                    <div>
                      <label className="mb-2 block text-lg text-gray-700">Vluchtnummer</label>
                      <input
                        type="text"
                        value={segment.flight_number}
                        onChange={(e) =>
                          handleFlightChange({
                            type: 'heen',
                            index,
                            field: 'flight_number',
                            value: e.target.value,
                          })
                        }
                        className="w-full border-b-2 border-yellow-400 px-3 py-3 text-lg focus:border-yellow-500 focus:outline-none"
                        placeholder="Vluchtnummer"
                      />
                    </div>
                    <div>
                      <label className="mb-2 block text-lg text-gray-700">Datum</label>
                      <input
                        type="date"
                        value={segment.flight_date || formData.startdatum}
                        onChange={(e) =>
                          handleFlightChange({
                            type: 'heen',
                            index,
                            field: 'flight_date',
                            value: e.target.value,
                          })
                        }
                        className="w-full border-b-2 border-yellow-400 px-3 py-3 text-lg focus:border-yellow-500 focus:outline-none"
                      />
                    </div>
                    <div className="flex items-end">
                      <button
                        type="button"
                        onClick={() => fetchFlightData('heen', index)}
                        className="rounded-lg border-2 border-yellow-400 bg-white px-4 py-3 text-lg text-yellow-400 transition-colors hover:bg-yellow-50"
                      >
                        Haal op
                      </button>
                    </div>
                  </div>

                  <div className="mb-4 grid grid-cols-2 gap-6">
                    <div>
                      <label className="mb-2 block text-lg text-gray-700">Vluchttype</label>
                      <select
                        value={segment.flight_type}
                        onChange={(e) =>
                          handleFlightChange({
                            type: 'heen',
                            index,
                            field: 'flight_type',
                            value: e.target.value,
                          })
                        }
                        className="w-full rounded-lg border border-yellow-400 px-3 py-3 text-lg focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                      >
                        <option value="">Selecteer vluchttype</option>
                        <option value="Direct">Direct</option>
                        <option value="Met overstap">Met overstap</option>
                      </select>
                    </div>
                  </div>

                  <div className="mb-4 grid grid-cols-2 gap-6">
                    <div>
                      <label className="mb-2 block text-lg text-gray-700">Vertrek luchthaven</label>
                      <select
                        value={segment.departure_airport}
                        onChange={(e) =>
                          handleFlightChange({
                            type: 'heen',
                            index,
                            field: 'departure_airport',
                            value: e.target.value,
                          })
                        }
                        className="w-full rounded-lg border border-yellow-400 px-3 py-3 text-lg focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                      >
                        <option value="">Selecteer luchthaven</option>
                        {airports.map((airport) => (
                          <option key={airport.value} value={airport.value}>
                            {airport.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-2 block text-lg text-gray-700">
                        Aankomst luchthaven
                      </label>
                      <select
                        value={segment.arrival_airport}
                        onChange={(e) =>
                          handleFlightChange({
                            type: 'heen',
                            index,
                            field: 'arrival_airport',
                            value: e.target.value,
                          })
                        }
                        className="w-full rounded-lg border border-yellow-400 px-3 py-3 text-lg focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                      >
                        <option value="">Selecteer luchthaven</option>
                        {airports.map((airport) => (
                          <option key={airport.value} value={airport.value}>
                            {airport.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="mb-4 grid grid-cols-2 gap-6">
                    <div>
                      <label className="mb-2 block text-lg text-gray-700">Vertrektijd</label>
                      <input
                        type="time"
                        value={segment.departure_time}
                        onChange={(e) =>
                          handleFlightChange({
                            type: 'heen',
                            index,
                            field: 'departure_time',
                            value: e.target.value,
                          })
                        }
                        className="w-full border-b-2 border-yellow-400 px-3 py-3 text-lg focus:border-yellow-500 focus:outline-none"
                        placeholder="uu:mm"
                      />
                    </div>
                    <div>
                      <label className="mb-2 block text-lg text-gray-700">Aankomsttijd</label>
                      <input
                        type="time"
                        value={segment.arrival_time}
                        onChange={(e) =>
                          handleFlightChange({
                            type: 'heen',
                            index,
                            field: 'arrival_time',
                            value: e.target.value,
                          })
                        }
                        className="w-full border-b-2 border-yellow-400 px-3 py-3 text-lg focus:border-yellow-500 focus:outline-none"
                        placeholder="uu:mm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-6">
                    <div>
                      <label className="mb-2 block text-lg text-gray-700">Airline</label>
                      <select
                        value={segment.airline}
                        onChange={(e) =>
                          handleFlightChange({
                            type: 'heen',
                            index,
                            field: 'airline',
                            value: e.target.value,
                          })
                        }
                        className="w-full rounded-lg border border-yellow-400 px-3 py-3 text-lg focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                      >
                        <option value="">Selecteer airline</option>
                        {airlines.map((airline) => (
                          <option key={airline.value} value={airline.value}>
                            {airline.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              ))}

              {formData.heenvlucht.length > 0 &&
                formData.heenvlucht[formData.heenvlucht.length - 1].flight_type ===
                  'Met overstap' && (
                  <button
                    type="button"
                    onClick={() => addFlightSegment('heen')}
                    className="w-full rounded-lg bg-yellow-400 px-4 py-3 text-lg font-medium text-white transition-colors hover:bg-yellow-500"
                  >
                    + Vlucht toevoegen
                  </button>
                )}
            </div>
          )}

          {/* Step 3: Return Flight */}
          {currentStep === 3 && (
            <div className="space-y-6">
              {formData.terugvlucht.map((segment, index) => (
                <div key={index} className="mb-4 rounded-lg border border-gray-200 p-4">
                  <div className="mb-4 flex items-center justify-between">
                    <h3 className="text-xl font-semibold text-gray-900">
                      {formData.terugvlucht.length > 1 ? `Vlucht ${index + 1}` : 'Terugvlucht'}
                    </h3>
                    {formData.terugvlucht.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeFlightSegment('terug', index)}
                        className="rounded-lg border border-red-300 px-3 py-2 text-sm text-red-600 transition-colors hover:bg-red-50"
                      >
                        Verwijder
                      </button>
                    )}
                  </div>

                  <div className="mb-4 grid grid-cols-3 gap-6">
                    <div>
                      <label className="mb-2 block text-lg text-gray-700">Vluchtnummer</label>
                      <input
                        type="text"
                        value={segment.flight_number}
                        onChange={(e) =>
                          handleFlightChange({
                            type: 'terug',
                            index,
                            field: 'flight_number',
                            value: e.target.value,
                          })
                        }
                        className="w-full border-b-2 border-yellow-400 px-3 py-3 text-lg focus:border-yellow-500 focus:outline-none"
                        placeholder="Vluchtnummer"
                      />
                    </div>
                    <div>
                      <label className="mb-2 block text-lg text-gray-700">Datum</label>
                      <input
                        type="date"
                        value={segment.flight_date || formData.einddatum}
                        onChange={(e) =>
                          handleFlightChange({
                            type: 'terug',
                            index,
                            field: 'flight_date',
                            value: e.target.value,
                          })
                        }
                        className="w-full border-b-2 border-yellow-400 px-3 py-3 text-lg focus:border-yellow-500 focus:outline-none"
                      />
                    </div>
                    <div className="flex items-end">
                      <button
                        type="button"
                        onClick={() => fetchFlightData('terug', index)}
                        className="rounded-lg border-2 border-yellow-400 bg-white px-4 py-3 text-lg text-yellow-400 transition-colors hover:bg-yellow-50"
                      >
                        Haal op
                      </button>
                    </div>
                  </div>

                  <div className="mb-4 grid grid-cols-2 gap-6">
                    <div>
                      <label className="mb-2 block text-lg text-gray-700">Vluchttype</label>
                      <select
                        value={segment.flight_type}
                        onChange={(e) =>
                          handleFlightChange({
                            type: 'terug',
                            index,
                            field: 'flight_type',
                            value: e.target.value,
                          })
                        }
                        className="w-full rounded-lg border border-yellow-400 px-3 py-3 text-lg focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                      >
                        <option value="">Selecteer vluchttype</option>
                        <option value="Direct">Direct</option>
                        <option value="Met overstap">Met overstap</option>
                      </select>
                    </div>
                  </div>

                  <div className="mb-4 grid grid-cols-2 gap-6">
                    <div>
                      <label className="mb-2 block text-lg text-gray-700">Vertrek luchthaven</label>
                      <select
                        value={segment.departure_airport}
                        onChange={(e) =>
                          handleFlightChange({
                            type: 'terug',
                            index,
                            field: 'departure_airport',
                            value: e.target.value,
                          })
                        }
                        className="w-full rounded-lg border border-yellow-400 px-3 py-3 text-lg focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                      >
                        <option value="">Selecteer luchthaven</option>
                        {airports.map((airport) => (
                          <option key={airport.value} value={airport.value}>
                            {airport.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-2 block text-lg text-gray-700">
                        Aankomst luchthaven
                      </label>
                      <select
                        value={segment.arrival_airport}
                        onChange={(e) =>
                          handleFlightChange({
                            type: 'terug',
                            index,
                            field: 'arrival_airport',
                            value: e.target.value,
                          })
                        }
                        className="w-full rounded-lg border border-yellow-400 px-3 py-3 text-lg focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                      >
                        <option value="">Selecteer luchthaven</option>
                        {airports.map((airport) => (
                          <option key={airport.value} value={airport.value}>
                            {airport.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="mb-4 grid grid-cols-2 gap-6">
                    <div>
                      <label className="mb-2 block text-lg text-gray-700">Vertrektijd</label>
                      <input
                        type="time"
                        value={segment.departure_time}
                        onChange={(e) =>
                          handleFlightChange({
                            type: 'terug',
                            index,
                            field: 'departure_time',
                            value: e.target.value,
                          })
                        }
                        className="w-full border-b-2 border-yellow-400 px-3 py-3 text-lg focus:border-yellow-500 focus:outline-none"
                        placeholder="uu:mm"
                      />
                    </div>
                    <div>
                      <label className="mb-2 block text-lg text-gray-700">Aankomsttijd</label>
                      <input
                        type="time"
                        value={segment.arrival_time}
                        onChange={(e) =>
                          handleFlightChange({
                            type: 'terug',
                            index,
                            field: 'arrival_time',
                            value: e.target.value,
                          })
                        }
                        className="w-full border-b-2 border-yellow-400 px-3 py-3 text-lg focus:border-yellow-500 focus:outline-none"
                        placeholder="uu:mm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-6">
                    <div>
                      <label className="mb-2 block text-lg text-gray-700">Airline</label>
                      <select
                        value={segment.airline}
                        onChange={(e) =>
                          handleFlightChange({
                            type: 'terug',
                            index,
                            field: 'airline',
                            value: e.target.value,
                          })
                        }
                        className="w-full rounded-lg border border-yellow-400 px-3 py-3 text-lg focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                      >
                        <option value="">Selecteer airline</option>
                        {airlines.map((airline) => (
                          <option key={airline.value} value={airline.value}>
                            {airline.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              ))}

              {formData.terugvlucht.length > 0 &&
                formData.terugvlucht[formData.terugvlucht.length - 1].flight_type ===
                  'Met overstap' && (
                  <button
                    type="button"
                    onClick={() => addFlightSegment('terug')}
                    className="w-full rounded-lg bg-yellow-400 px-4 py-3 text-lg font-medium text-white transition-colors hover:bg-yellow-500"
                  >
                    + Vlucht toevoegen
                  </button>
                )}
            </div>
          )}

          {/* Step 4: Verblijf & Route (Configuratie) */}
          {currentStep === 4 && (
            <div className="space-y-8">
              <p className="mb-6 text-base text-gray-600">
                Bepaal de structuur van uw reis. Selecteer voor elke stad het hotel en het aantal
                nachten.
              </p>

              {formData.cities.slice(0, formData.aantal_steden).map((city, index) => (
                <div key={index} className="rounded-lg border border-gray-200 bg-white p-6">
                  <SectionTitle title={`Verblijf Stad ${index + 1}`} />

                  <div className="mt-4 grid grid-cols-3 gap-6">
                    <div>
                      <label className="mb-2 block text-lg text-gray-700">Stad</label>
                      <select
                        value={city.city}
                        onChange={(e) => handleCityChange(index, 'city', e.target.value)}
                        className="w-full rounded-lg border border-yellow-400 px-3 py-3 text-lg focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                      >
                        <option value="">Selecteer stad</option>
                        {cities.map((cityOption) => (
                          <option key={cityOption.value} value={cityOption.value}>
                            {cityOption.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-2 block text-lg text-gray-700">Hotel</label>
                      <select
                        value={city.hotel_name}
                        onChange={(e) => handleCityChange(index, 'hotel_name', e.target.value)}
                        className="w-full rounded-lg border border-yellow-400 px-3 py-3 text-lg focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                        disabled={!city.city}
                      >
                        <option value="">Selecteer hotel</option>
                        {getHotelsForCity(city.city).map((hotel) => (
                          <option key={hotel.value} value={hotel.value}>
                            {hotel.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-2 block text-lg text-gray-700">Aantal nachten</label>
                      <input
                        type="number"
                        min="0"
                        value={city.nights || ''}
                        onChange={(e) =>
                          handleCityChange(
                            index,
                            'nights',
                            e.target.value === '' ? 0 : parseInt(e.target.value) || 0,
                          )
                        }
                        className="w-full rounded-lg border border-yellow-400 px-3 py-3 text-lg focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                        placeholder="Aantal nachten"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Step 5: Logistieke Tijdlijn */}
          {currentStep === 5 && (
            <div className="space-y-6">
              {/* Timeline Container */}
              <div className="relative">
                {/* Vertical Timeline Line */}
                <div className="absolute top-0 bottom-0 left-8 w-0.5 bg-yellow-400"></div>

                {/* Timeline Items */}
                <div className="space-y-8">
                  {/* Start: Airport Arrival */}
                  {formData.heenvlucht.length > 0 &&
                    formData.heenvlucht[formData.heenvlucht.length - 1]?.arrival_time && (
                      <div className="relative flex items-start gap-6">
                        <div className="relative z-10 flex h-16 w-16 items-center justify-center rounded-full border-4 border-white bg-yellow-400 shadow-lg">
                          <Plane className="h-6 w-6 text-white" />
                        </div>
                        <div className="flex-1 pt-2">
                          <div className="rounded-lg border border-gray-200 bg-gray-50 p-4">
                            <div className="mb-3">
                              <h3 className="mb-2 text-lg font-semibold text-gray-900">
                                Heenvlucht
                              </h3>
                              <div className="mb-2 flex items-center gap-2">
                                <MapPin className="h-5 w-5 text-gray-500" />
                                <span className="text-lg text-gray-900">
                                  {generateRouteString(formData.heenvlucht)}
                                </span>
                              </div>
                              {formData.heenvlucht.length > 1 && (
                                <div className="mb-2 text-base text-gray-600">
                                  {generateFlightDetails(formData.heenvlucht)}
                                </div>
                              )}
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                              <div className="flex items-center gap-2 text-lg text-gray-700">
                                <Clock className="h-5 w-5" />
                                <span>
                                  Vertrek:{' '}
                                  {formatTime(formData.heenvlucht[0]?.departure_time || '')}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 text-lg text-gray-700">
                                <Clock className="h-5 w-5" />
                                <span>
                                  Aankomst:{' '}
                                  {formatTime(
                                    formData.heenvlucht[formData.heenvlucht.length - 1]
                                      ?.arrival_time || '',
                                  )}
                                </span>
                              </div>
                            </div>
                            <div className="mt-2 text-base text-gray-600">
                              <span className="font-medium">Aankomst luchthaven:</span>{' '}
                              {formData.heenvlucht[formData.heenvlucht.length - 1]
                                ?.arrival_airport || ''}
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                  {/* Transfer: Airport -> Hotel Stad 1 */}
                  {formData.heenvlucht.length > 0 &&
                    formData.heenvlucht[formData.heenvlucht.length - 1]?.arrival_time && (
                      <div className="relative flex items-start gap-6">
                        <div className="relative z-10 flex h-16 w-16 items-center justify-center rounded-full border-4 border-white bg-gray-200">
                          <Bus className="h-6 w-6 text-gray-600" />
                        </div>
                        <div className="flex-1 pt-2">
                          <div className="rounded-lg border border-gray-200 bg-gray-50 p-4">
                            <label className="mb-3 block text-lg text-gray-900">
                              Transport naar {formData.cities[0]?.hotel_name || 'Hotel Stad 1'}
                            </label>

                            <div className="mb-4 flex gap-4">
                              <div className="flex flex-1 items-center justify-center rounded-lg border-2 border-yellow-400 bg-yellow-50 px-4 py-3 text-lg text-yellow-700">
                                <Bus className="mr-2 h-6 w-6" />
                                Bus Transfer
                              </div>
                              <div className="flex-1"></div>{' '}
                              {/* Spacer om layout gelijk te houden */}
                            </div>

                            <div>
                              <label className="mb-2 block text-lg text-gray-700">
                                Vertrektijd (Na douane & bagage)
                              </label>
                              <div className="flex items-center gap-2">
                                <input
                                  type="time"
                                  value={formData.arrivalTransferTime}
                                  onChange={(e) =>
                                    handleTransferOverride('arrival', e.target.value)
                                  }
                                  className="flex-1 rounded-lg border border-yellow-400 px-3 py-3 text-lg focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                                />
                                {formData.arrivalTransferOverride && (
                                  <button
                                    type="button"
                                    onClick={() => handleTransferOverride('arrival', '')}
                                    className="rounded-lg border border-yellow-400 px-3 py-3 text-gray-400 transition-colors hover:bg-yellow-50 hover:text-gray-600"
                                    title="Reset naar automatische berekening (+1u)"
                                  >
                                    <Edit2 className="h-5 w-5" />
                                  </button>
                                )}
                              </div>
                              <p className="mt-2 text-base text-gray-500">
                                {formData.arrivalTransferOverride
                                  ? 'Handmatig aangepast'
                                  : 'Automatisch berekend (+1u na landing)'}
                              </p>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                  {/* Cities Loop */}
                  {formData.cities.slice(0, formData.aantal_steden).map((city, index) => (
                    <div key={index} className="space-y-6">
                      {/* Accommodation Card */}
                      <div className="relative flex items-start gap-6">
                        <div className="relative z-10 flex h-16 w-16 items-center justify-center rounded-full border-4 border-white bg-yellow-400 shadow-lg">
                          <Hotel className="h-6 w-6 text-white" />
                        </div>
                        <div className="flex-1 pt-2">
                          <div className="rounded-lg border-2 border-yellow-400 bg-white p-6 shadow-sm">
                            <div className="mb-4 flex items-center justify-between">
                              <h2 className="text-xl font-semibold text-gray-900">
                                Stad {index + 1}
                                {city.city ? ` - ${city.city}` : ''}
                              </h2>
                              <button
                                type="button"
                                onClick={() => setCurrentStep(4)}
                                className="flex items-center gap-1 text-base text-yellow-600 hover:text-yellow-700"
                              >
                                <Edit2 className="h-5 w-5" />
                                Wijzig
                              </button>
                            </div>

                            {/* Read-only configuratie info */}
                            <div className="mt-4 mb-4 grid grid-cols-3 gap-4 rounded-lg border border-gray-200 bg-gray-50 p-4">
                              <div>
                                <label className="mb-1 block text-sm tracking-wide text-gray-500 uppercase">
                                  Stad
                                </label>
                                <p className="text-lg text-gray-900">
                                  {city.city || 'Niet geselecteerd'}
                                </p>
                              </div>
                              <div>
                                <label className="mb-1 block text-sm tracking-wide text-gray-500 uppercase">
                                  Hotel
                                </label>
                                <p className="text-lg text-gray-900">
                                  {city.hotel_name || 'Niet geselecteerd'}
                                </p>
                              </div>
                              <div>
                                <label className="mb-1 block text-sm tracking-wide text-gray-500 uppercase">
                                  Aantal nachten
                                </label>
                                <p className="text-lg text-gray-900">
                                  {city.nights > 0
                                    ? `${city.nights} ${city.nights === 1 ? 'nacht' : 'nachten'}`
                                    : 'Niet ingevuld'}
                                </p>
                              </div>
                            </div>

                            {/* Check-in/out times (read-only with override) */}
                            <div className="mt-4 grid grid-cols-2 gap-4">
                              <div>
                                <label className="mb-2 block text-lg text-gray-700">Check-in</label>
                                <div className="flex gap-2">
                                  <input
                                    type="date"
                                    value={city.check_in_date}
                                    readOnly
                                    className="flex-1 rounded-lg border border-gray-300 bg-gray-50 px-3 py-3 text-lg text-gray-600"
                                  />
                                  <input
                                    type="time"
                                    value={city.check_in_time}
                                    onChange={(e) =>
                                      handleTimeOverride(index, 'check_in_time', e.target.value)
                                    }
                                    className="flex-1 rounded-lg border border-yellow-400 px-3 py-3 text-lg focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                                  />
                                </div>
                              </div>
                              <div>
                                <label className="mb-2 block text-lg text-gray-700">
                                  Check-out
                                </label>
                                <div className="flex gap-2">
                                  <input
                                    type="date"
                                    value={city.check_out_date}
                                    readOnly
                                    className="flex-1 rounded-lg border border-gray-300 bg-gray-50 px-3 py-3 text-lg text-gray-600"
                                  />
                                  <input
                                    type="time"
                                    value={city.check_out_time}
                                    onChange={(e) =>
                                      handleTimeOverride(index, 'check_out_time', e.target.value)
                                    }
                                    disabled={
                                      !city.check_out_time &&
                                      !city.check_out_time_override &&
                                      index !== formData.aantal_steden - 1
                                    }
                                    title={
                                      !city.check_out_time &&
                                      !city.check_out_time_override &&
                                      index !== formData.aantal_steden - 1
                                        ? 'Selecteer eerst het transport hieronder om de tijd te berekenen'
                                        : 'Pas aan om te overrulen'
                                    }
                                    className="flex-1 rounded-lg border border-yellow-400 px-3 py-3 text-lg focus:border-transparent focus:ring-2 focus:ring-yellow-400 disabled:cursor-not-allowed disabled:border-gray-200 disabled:bg-gray-100 disabled:text-gray-400"
                                  />
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Transport Connector (between cities) */}
                      {index < formData.aantal_steden - 1 && (
                        <div className="relative flex items-start gap-6">
                          <div className="relative z-10 flex h-16 w-16 items-center justify-center rounded-full border-4 border-white bg-gray-200">
                            <Bus className="h-6 w-6 text-gray-600" />
                          </div>
                          <div className="flex-1 pt-2">
                            <div className="rounded-lg border border-gray-200 bg-gray-50 p-4">
                              <label className="mb-3 block text-lg text-gray-900">
                                Transport tussen{' '}
                                {city.hotel_name || city.city || `Stad ${index + 1}`} en{' '}
                                {formData.cities[index + 1]?.hotel_name ||
                                  formData.cities[index + 1]?.city ||
                                  `Stad ${index + 2}`}
                              </label>

                              <div className="mb-4 flex gap-4">
                                <button
                                  type="button"
                                  onClick={() => handleTransportModeChange(index, 'bus', '')}
                                  className={`flex-1 rounded-lg border-2 px-4 py-3 text-lg transition-colors ${
                                    formData.transportModes[index]?.mode === 'bus'
                                      ? 'border-yellow-400 bg-yellow-50 text-yellow-700'
                                      : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50'
                                  }`}
                                >
                                  <Bus className="mx-auto mb-1 h-6 w-6" />
                                  Bus
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleTransportModeChange(index, 'train', '')}
                                  className={`flex-1 rounded-lg border-2 px-4 py-3 text-lg transition-colors ${
                                    formData.transportModes[index]?.mode === 'train'
                                      ? 'border-yellow-400 bg-yellow-50 text-yellow-700'
                                      : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50'
                                  }`}
                                >
                                  <Train className="mx-auto mb-1 h-6 w-6" />
                                  Trein
                                </button>
                              </div>

                              {/* Transport time input */}
                              {formData.transportModes[index]?.mode && (
                                <div>
                                  <label className="mb-2 block text-lg text-gray-700">
                                    {formData.transportModes[index]?.mode === 'train'
                                      ? 'Vertrektijd Trein'
                                      : 'Vertrektijd Bus'}
                                  </label>
                                  <input
                                    type="time"
                                    value={
                                      formData.transportModes[index]?.mode === 'train'
                                        ? formData.transportModes[index]?.trainDepartureTime || ''
                                        : formData.transportModes[index]?.busDepartureTime || ''
                                    }
                                    onChange={(e) =>
                                      handleTransportModeChange(
                                        index,
                                        formData.transportModes[index]?.mode || '',
                                        e.target.value,
                                      )
                                    }
                                    className="w-full rounded-lg border border-yellow-400 px-3 py-3 text-lg focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                                  />
                                </div>
                              )}

                              {/* Train detail view (3 steps) */}
                              {formData.transportModes[index]?.mode === 'train' && (
                                <div className="mt-4 rounded-lg border border-blue-200 bg-blue-50 p-4">
                                  <p className="mb-3 text-lg text-blue-900">
                                    Trein Generator - 3 stappen:
                                  </p>
                                  <div className="space-y-2 text-lg text-blue-800">
                                    {formData.transportModes[index]?.trainDepartureTime ? (
                                      <>
                                        <div className="flex items-center gap-2">
                                          <Bus className="h-5 w-5" />
                                          <span>
                                            1. Bus: Hotel → Station (
                                            {addHoursToTime(
                                              formData.transportModes[index].trainDepartureTime,
                                              -3,
                                            )}
                                            )
                                          </span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                          <Train className="h-5 w-5" />
                                          <span>
                                            2. Trein: Station → Station (
                                            {formData.transportModes[index].trainDepartureTime})
                                          </span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                          <Bus className="h-5 w-5" />
                                          <span>
                                            3. Bus: Station → Hotel (
                                            {addHoursToTime(
                                              formData.transportModes[index].trainDepartureTime,
                                              3,
                                            )}
                                            )
                                          </span>
                                        </div>
                                      </>
                                    ) : (
                                      <p className="text-sm text-blue-600 italic">
                                        Vul eerst de vertrektijd in om de stappen te zien
                                      </p>
                                    )}
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}

                  {/* Transfer: Hotel Laatst -> Airport */}
                  {formData.terugvlucht.length > 0 &&
                    formData.terugvlucht[0]?.departure_time &&
                    formData.cities.length > 0 && (
                      <div className="relative flex items-start gap-6">
                        <div className="relative z-10 flex h-16 w-16 items-center justify-center rounded-full border-4 border-white bg-gray-200">
                          <Bus className="h-6 w-6 text-gray-600" />
                        </div>
                        <div className="flex-1 pt-2">
                          <div className="rounded-lg border border-gray-200 bg-gray-50 p-4">
                            <label className="mb-3 block text-lg text-gray-900">
                              Transport naar{' '}
                              {formData.terugvlucht[0]?.departure_airport || 'Luchthaven'}
                              {formData.cities[formData.aantal_steden - 1]?.hotel_name &&
                                ` (van ${formData.cities[formData.aantal_steden - 1].hotel_name})`}
                            </label>

                            <div className="mb-4 flex gap-4">
                              <div className="flex flex-1 items-center justify-center rounded-lg border-2 border-yellow-400 bg-yellow-50 px-4 py-3 text-lg text-yellow-700">
                                <Bus className="mr-2 h-6 w-6" />
                                Bus Transfer
                              </div>
                              <div className="flex-1"></div>{' '}
                              {/* Spacer om layout gelijk te houden */}
                            </div>

                            <div>
                              <label className="mb-2 block text-lg text-gray-700">
                                Vertrektijd (Voor vlucht)
                              </label>
                              <div className="flex items-center gap-2">
                                <input
                                  type="time"
                                  value={formData.departureTransferTime}
                                  onChange={(e) =>
                                    handleTransferOverride('departure', e.target.value)
                                  }
                                  className="flex-1 rounded-lg border border-yellow-400 px-3 py-3 text-lg focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                                />
                                {formData.departureTransferOverride && (
                                  <button
                                    type="button"
                                    onClick={() => handleTransferOverride('departure', '')}
                                    className="rounded-lg border border-yellow-400 px-3 py-3 text-gray-400 transition-colors hover:bg-yellow-50 hover:text-gray-600"
                                    title="Reset naar automatische berekening (-7u)"
                                  >
                                    <Edit2 className="h-5 w-5" />
                                  </button>
                                )}
                              </div>
                              <p className="mt-2 text-base text-gray-500">
                                {formData.departureTransferOverride
                                  ? 'Handmatig aangepast'
                                  : 'Automatisch berekend (-7u voor vlucht vertrek)'}
                              </p>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                  {/* End: Airport Departure */}
                  {formData.terugvlucht.length > 0 && formData.terugvlucht[0]?.departure_time && (
                    <div className="relative flex items-start gap-6">
                      <div className="relative z-10 flex h-16 w-16 items-center justify-center rounded-full border-4 border-white bg-yellow-400 shadow-lg">
                        <Plane className="h-6 w-6 rotate-180 text-white" />
                      </div>
                      <div className="flex-1 pt-2">
                        <div className="rounded-lg border border-gray-200 bg-gray-50 p-4">
                          <div className="mb-3">
                            <h3 className="mb-2 text-lg font-semibold text-gray-900">
                              Terugvlucht
                            </h3>
                            <div className="mb-2 flex items-center gap-2">
                              <MapPin className="h-5 w-5 text-gray-500" />
                              <span className="text-lg text-gray-900">
                                {generateRouteString(formData.terugvlucht)}
                              </span>
                            </div>
                            {formData.terugvlucht.length > 1 && (
                              <div className="mb-2 text-base text-gray-600">
                                {generateFlightDetails(formData.terugvlucht)}
                              </div>
                            )}
                          </div>
                          <div className="grid grid-cols-2 gap-4">
                            <div className="flex items-center gap-2 text-lg text-gray-700">
                              <Clock className="h-5 w-5" />
                              <span>
                                Vertrek: {formatTime(formData.terugvlucht[0]?.departure_time || '')}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 text-lg text-gray-700">
                              <Clock className="h-5 w-5" />
                              <span>
                                Aankomst:{' '}
                                {formatTime(
                                  formData.terugvlucht[formData.terugvlucht.length - 1]
                                    ?.arrival_time || '',
                                )}
                              </span>
                            </div>
                          </div>
                          <div className="mt-2 text-base text-gray-600">
                            <span className="font-medium">Vertrek luchthaven:</span>{' '}
                            {formData.terugvlucht[0]?.departure_airport || ''}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Navigation Buttons */}
          <div className="mt-8 flex justify-between">
            <div>
              {currentStep > 1 && (
                <button
                  onClick={prevStep}
                  className="rounded-lg border border-gray-300 px-6 py-3 text-lg text-gray-700 transition-colors hover:bg-gray-50"
                >
                  Vorige
                </button>
              )}
            </div>
            <div className="flex space-x-4">
              <button
                onClick={() => router.push('/dashboard/organisator/reizen')}
                className="rounded-lg border border-gray-300 px-6 py-3 text-lg text-gray-700 transition-colors hover:bg-gray-50"
              >
                Annuleer
              </button>
              {currentStep < 5 ? (
                <button
                  onClick={nextStep}
                  className="rounded-lg bg-yellow-400 px-6 py-3 text-lg text-gray-800 transition-colors hover:bg-yellow-500"
                >
                  Verder
                </button>
              ) : (
                <button
                  onClick={handleSubmit}
                  disabled={saving}
                  className="rounded-lg bg-yellow-400 px-6 py-3 text-lg text-gray-800 transition-colors hover:bg-yellow-500 disabled:opacity-50"
                >
                  {saving ? 'Aanmaken...' : 'Aanmaken'}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
