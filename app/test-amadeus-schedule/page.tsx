'use client';

import { useState } from 'react';

interface FlightData {
  airline: string;
  flightCode: string;
  departureAirport: string;
  departureTime: string;
  arrivalAirport: string;
  arrivalTime: string;
  flightStatus: string;
}

interface FlightPoint {
  iataCode?: string;
  departure?: { timings?: Array<{ value: string }> };
  arrival?: { timings?: Array<{ value: string }> };
}

interface AmadeusFlightResponse {
  flightDesignator?: { carrierCode?: string; flightNumber?: string };
  flightPoints?: FlightPoint[];
}

const AIRLINE_NAMES: Record<string, string> = {
  KL: 'KLM Royal Dutch Airlines',
  SV: 'Saudia',
  QR: 'Qatar Airways',
  EK: 'Emirates',
  XY: 'flynas',
  HV: 'Transavia',
  TK: 'Turkish Airlines',
  LH: 'Lufthansa',
  BA: 'British Airways',
  AF: 'Air France',
};

function parseFlightNumber(raw: string): { carrierCode: string; flightNum: string } | null {
  const match = raw
    .trim()
    .toUpperCase()
    .match(/^([A-Z]{2})(\d{1,4}[A-Z]?)$/);
  if (!match) {
    return null;
  }
  return { carrierCode: match[1], flightNum: match[2] };
}

function formatFlightTime(timeString: string): string {
  if (!timeString) {
    return 'Onbekend';
  }
  const timeMatch = timeString.match(/T(\d{2}:\d{2})/);
  return timeMatch ? timeMatch[1] : 'Onbekend';
}

async function fetchAmadeusToken(id: string, secret: string): Promise<string> {
  const response = await fetch('https://test.api.amadeus.com/v1/security/oauth2/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: id,
      client_secret: secret,
    }),
  });

  if (!response.ok) {
    throw new Error(`Token request failed: ${response.status} ${response.statusText}`);
  }

  const data = await response.json();
  return data.access_token;
}

interface FlightScheduleRequest {
  token: string;
  carrierCode: string;
  flightNum: string;
  date: string;
}

async function fetchFlightSchedule(request: FlightScheduleRequest): Promise<AmadeusFlightResponse> {
  const { token, carrierCode, flightNum, date } = request;
  const url = `https://test.api.amadeus.com/v2/schedule/flights?carrierCode=${carrierCode}&flightNumber=${flightNum}&scheduledDepartureDate=${date}`;

  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  });

  if (!response.ok) {
    throw new Error(`Amadeus API request failed: ${response.status} ${response.statusText}`);
  }

  const data = await response.json();
  const flight = data?.data?.[0] as AmadeusFlightResponse | undefined;
  if (!flight) {
    throw new Error('Geen vlucht gevonden voor de opgegeven gegevens');
  }
  return flight;
}

function findDeparturePoint(points: FlightPoint[]): FlightPoint | undefined {
  return points.find((point) => point.departure?.timings);
}

function findArrivalPoint(points: FlightPoint[]): FlightPoint | undefined {
  return points.find((point) => point.arrival?.timings);
}

function extractDepartureTime(point?: FlightPoint): string {
  return formatFlightTime(point?.departure?.timings?.[0]?.value ?? '');
}

function extractArrivalTime(point?: FlightPoint): string {
  return formatFlightTime(point?.arrival?.timings?.[0]?.value ?? '');
}

function mapFlightToDisplayData(
  flight: AmadeusFlightResponse,
  carrierCode: string,
  flightNum: string,
): FlightData {
  const points = flight.flightPoints ?? [];
  const departure = findDeparturePoint(points);
  const arrival = findArrivalPoint(points);

  return {
    airline: AIRLINE_NAMES[carrierCode] ?? carrierCode,
    flightCode: `${carrierCode}${flightNum}`,
    departureAirport: departure?.iataCode ?? 'Onbekend',
    departureTime: extractDepartureTime(departure),
    arrivalAirport: arrival?.iataCode ?? 'Onbekend',
    arrivalTime: extractArrivalTime(arrival),
    flightStatus: 'scheduled',
  };
}

export default function TestAmadeusSchedulePage() {
  const [flightNumber, setFlightNumber] = useState('');
  const [date, setDate] = useState('');
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [loading, setLoading] = useState(false);
  const [flightData, setFlightData] = useState<FlightData | null>(null);
  const [error, setError] = useState('');

  const handleFetchFlight = async () => {
    const parsed = parseFlightNumber(flightNumber);
    if (!parsed) {
      setError('Ongeldig vluchtnummer formaat. Gebruik formaat zoals SV216 of KL601');
      return;
    }
    if (!clientId || !clientSecret) {
      setError('Vul Amadeus Client ID en Client Secret in');
      return;
    }

    setLoading(true);
    setError('');
    setFlightData(null);

    try {
      const token = await fetchAmadeusToken(clientId, clientSecret);
      const flight = await fetchFlightSchedule({
        token,
        carrierCode: parsed.carrierCode,
        flightNum: parsed.flightNum,
        date,
      });
      setFlightData(mapFlightToDisplayData(flight, parsed.carrierCode, parsed.flightNum));
    } catch (err) {
      console.error('[test-amadeus] Error fetching flight data:', err);
      setError(err instanceof Error ? err.message : 'Er is een fout opgetreden');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="mx-auto max-w-2xl px-4">
        <div className="rounded-lg bg-white p-6 shadow-md">
          <h1 className="mb-6 text-2xl font-bold text-gray-900">
            Amadeus Flight Schedule API Test
          </h1>

          <CredentialsSection
            clientId={clientId}
            clientSecret={clientSecret}
            onClientIdChange={setClientId}
            onClientSecretChange={setClientSecret}
          />

          <FlightInputForm
            flightNumber={flightNumber}
            date={date}
            loading={loading}
            canSubmit={!loading && !!flightNumber && !!date && !!clientId && !!clientSecret}
            onFlightNumberChange={(value) => setFlightNumber(value.toUpperCase())}
            onDateChange={setDate}
            onSubmit={handleFetchFlight}
          />

          {loading && <LoadingIndicator />}
          {error && <ErrorMessage message={error} />}
          {flightData && <FlightDataDisplay data={flightData} />}
          <InstructionsPanel />
        </div>
      </div>
    </div>
  );
}

function CredentialsSection({
  clientId,
  clientSecret,
  onClientIdChange,
  onClientSecretChange,
}: {
  clientId: string;
  clientSecret: string;
  onClientIdChange: (value: string) => void;
  onClientSecretChange: (value: string) => void;
}) {
  return (
    <div className="mb-6 rounded-lg border border-yellow-200 bg-yellow-50 p-4">
      <h3 className="mb-3 text-sm font-semibold text-yellow-900">Amadeus API Credentials</h3>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div>
          <label className="mb-2 block text-sm font-medium text-gray-700">Client ID</label>
          <input
            type="text"
            value={clientId}
            onChange={(e) => onClientIdChange(e.target.value)}
            placeholder="Amadeus Client ID"
            className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div>
          <label className="mb-2 block text-sm font-medium text-gray-700">Client Secret</label>
          <input
            type="password"
            value={clientSecret}
            onChange={(e) => onClientSecretChange(e.target.value)}
            placeholder="Amadeus Client Secret"
            className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-blue-500"
          />
        </div>
      </div>
    </div>
  );
}

function FlightInputForm({
  flightNumber,
  date,
  loading,
  canSubmit,
  onFlightNumberChange,
  onDateChange,
  onSubmit,
}: {
  flightNumber: string;
  date: string;
  loading: boolean;
  canSubmit: boolean;
  onFlightNumberChange: (value: string) => void;
  onDateChange: (value: string) => void;
  onSubmit: () => void;
}) {
  return (
    <div className="mb-6 space-y-4">
      <div>
        <label className="mb-2 block text-sm font-medium text-gray-700">Vluchtnummer</label>
        <input
          type="text"
          value={flightNumber}
          onChange={(e) => onFlightNumberChange(e.target.value)}
          placeholder="Bijv. KL601"
          className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-blue-500"
        />
      </div>
      <div>
        <label className="mb-2 block text-sm font-medium text-gray-700">Datum</label>
        <input
          type="date"
          value={date}
          onChange={(e) => onDateChange(e.target.value)}
          title="Selecteer een datum"
          className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-blue-500"
        />
      </div>
      <button
        type="button"
        onClick={onSubmit}
        disabled={!canSubmit}
        className="w-full rounded-lg bg-blue-600 px-4 py-2 text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-gray-400"
      >
        {loading ? 'Ophalen...' : 'Ophalen'}
      </button>
    </div>
  );
}

function LoadingIndicator() {
  return (
    <div className="py-4 text-center">
      <div className="inline-block h-8 w-8 animate-spin rounded-full border-b-2 border-blue-600"></div>
      <p className="mt-2 text-gray-600">Vluchtgegevens ophalen...</p>
    </div>
  );
}

function ErrorMessage({ message }: { message: string }) {
  return (
    <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4">
      <p className="text-red-800">{message}</p>
    </div>
  );
}

function FlightDataDisplay({ data }: { data: FlightData }) {
  const fields = [
    { label: 'Airline', value: data.airline },
    { label: 'Vluchtcode', value: data.flightCode },
    { label: 'Vertrek luchthaven', value: data.departureAirport },
    { label: 'Vertrektijd', value: data.departureTime },
    { label: 'Aankomst luchthaven', value: data.arrivalAirport },
    { label: 'Aankomsttijd', value: data.arrivalTime },
    { label: 'Vluchtstatus', value: data.flightStatus },
  ];

  return (
    <div className="rounded-lg bg-gray-50 p-4">
      <h2 className="mb-4 text-lg font-semibold text-gray-900">Vluchtgegevens</h2>
      <div className="space-y-3">
        {fields.map((field) => (
          <div key={field.label} className="flex justify-between">
            <span className="font-medium text-gray-700">{field.label}:</span>
            <span className="text-gray-900">{field.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function InstructionsPanel() {
  return (
    <div className="mt-8 rounded-lg border border-blue-200 bg-blue-50 p-4">
      <h3 className="mb-2 text-sm font-semibold text-blue-900">Instructies:</h3>
      <ul className="space-y-1 text-sm text-blue-800">
        <li>
          <strong>Alleen Amadeus API:</strong> Deze pagina gebruikt uitsluitend de Amadeus Flight
          Schedule API
        </li>
        <li>Vul een vluchtnummer in (bijv. SV216, KL601)</li>
        <li>Selecteer een datum</li>
        <li>Vul Amadeus Client ID en Client Secret in</li>
        <li>
          Credentials worden alleen via het formulier ingevoerd (niet via env vars, om lekken naar
          de client te voorkomen)
        </li>
        <li>
          <strong>Let op:</strong> Je Amadeus account moet toegang hebben tot de Flight Schedule API
        </li>
      </ul>
    </div>
  );
}
