import 'dayjs/locale/nl';

import dayjs from 'dayjs';

import { getSupabaseAdmin } from '@/lib/supabase/admin';

dayjs.locale('nl');

export interface ActivityData {
  reis_id: string;
  datum: string;
  tijd: string;
  naam: string;
  omschrijving: string;
  opmerkingen: string | null;
  activity_type?: string | null;
  deadline_tijd?: string | null;
  verzend_notificatie?: boolean;
  toon_in_schema?: boolean;
  type_reactie?: string | null;
  doelgroep?: string | null;
  is_manual?: boolean;
}

export interface CreateSingleActivityInput {
  datum: string;
  tijd: string;
  naam: string;
  omschrijving?: string;
  opmerkingen?: string | null;
  activity_type?: string | null;
  deadline_tijd?: string | null;
  verzend_notificatie?: boolean;
  toon_in_schema?: boolean;
  type_reactie?: string | null;
  doelgroep?: string | null;
  is_manual?: boolean;
}

interface TripWithDetails {
  id: string;
  startdatum: string;
  einddatum: string;
  flights: FlightSegment[];
  accommodations: AccommodationRecord[];
  transport: TransportRecord[];
}

interface FlightSegment {
  flight_type: 'heen' | 'terug';
  leg_order: number | null;
  flight_number: string | null;
  airline: string | null;
  departure_time: string;
  departure_airport: string | null;
  arrival_airport: string | null;
}

interface AccommodationRecord {
  city: string;
  hotel_name: string;
  check_in_date: string;
  check_out_date: string;
  check_in_time: string | null;
  check_out_time: string | null;
}

interface TransportRecord {
  route_name: string | null;
  transport_type: string;
  transport_date: string;
  transport_time: string;
}

function determineActivityType(naam: string, omschrijving: string): string {
  const combinedText = (naam + ' ' + omschrijving).toLowerCase();

  if (combinedText.includes('vlucht')) {
    return 'Vlucht';
  }

  if (
    combinedText.includes('busreis') ||
    combinedText.includes('treinreis') ||
    combinedText.includes('transfer') ||
    combinedText.includes('vervoer')
  ) {
    return 'Transport';
  }

  if (
    combinedText.includes('inchecken') ||
    combinedText.includes('uitchecken') ||
    combinedText.includes('hotel')
  ) {
    return 'Verblijf';
  }

  return 'Actie';
}

function buildActivityWithType(
  activityData: Omit<ActivityData, 'activity_type' | 'is_manual'>,
): ActivityData {
  return {
    ...activityData,
    activity_type: determineActivityType(activityData.naam, activityData.omschrijving),
    is_manual: false,
  };
}

function buildFlightDescription(segment: FlightSegment): string {
  const flightNum = segment.flight_number ?? 'N/A';
  const airline = segment.airline ?? 'N/A';
  const departure = segment.departure_airport ?? 'N/A';
  const arrival = segment.arrival_airport ?? 'N/A';
  return `Vlucht ${flightNum} met ${airline} van ${departure} naar ${arrival}. Houd de app in de gaten voor verdere instructies van je begeleider.`;
}

function buildHeenvluchtName(segment: FlightSegment, index: number, totalSegments: number): string {
  if (totalSegments <= 1 || index === 0) {
    return 'Heenvlucht';
  }
  const arrivalCity =
    segment.arrival_airport?.split(' - ')[0] ?? segment.arrival_airport ?? 'Tussenstop';
  return `Vlucht naar ${arrivalCity}`;
}

function buildTerugvluchtName(
  segment: FlightSegment,
  index: number,
  totalSegments: number,
): string {
  if (totalSegments <= 1 || index === 0) {
    return 'Terugvlucht';
  }
  const arrivalCity =
    segment.arrival_airport?.split(' - ')[0] ?? segment.arrival_airport ?? 'Tussenstop';
  return `Vlucht naar ${arrivalCity}`;
}

function generateHeenvluchtActivities(
  tripId: string,
  segments: FlightSegment[],
  startDate: dayjs.Dayjs,
): ActivityData[] {
  return segments.map((segment, index) =>
    buildActivityWithType({
      reis_id: tripId,
      datum: startDate.format('YYYY-MM-DD'),
      tijd: segment.departure_time,
      naam: buildHeenvluchtName(segment, index, segments.length),
      omschrijving: buildFlightDescription(segment),
      opmerkingen: null,
    }),
  );
}

function generateTerugvluchtActivities(
  tripId: string,
  segments: FlightSegment[],
  endDate: dayjs.Dayjs,
): ActivityData[] {
  return segments.map((segment, index) =>
    buildActivityWithType({
      reis_id: tripId,
      datum: endDate.format('YYYY-MM-DD'),
      tijd: segment.departure_time,
      naam: buildTerugvluchtName(segment, index, segments.length),
      omschrijving: buildFlightDescription(segment),
      opmerkingen: null,
    }),
  );
}

function buildTransportDescription(transport: TransportRecord): string {
  const routeInfo = transport.route_name ? `Route: ${transport.route_name}. ` : '';
  return `${transport.transport_type}reis. ${routeInfo}Houd de app in de gaten voor verdere instructies van je begeleider.`;
}

function generateTransportActivities(
  tripId: string,
  transports: TransportRecord[],
): ActivityData[] {
  const sorted = [...transports].sort((first, second) =>
    first.transport_time.localeCompare(second.transport_time),
  );

  return sorted.map((transport) =>
    buildActivityWithType({
      reis_id: tripId,
      datum: transport.transport_date,
      tijd: transport.transport_time,
      naam: transport.route_name ?? 'Transport',
      omschrijving: buildTransportDescription(transport),
      opmerkingen: null,
    }),
  );
}

function findTransportsOnDate(
  transports: TransportRecord[],
  targetDate: string,
): TransportRecord[] {
  return transports.filter((transport) =>
    dayjs(transport.transport_date).isSame(dayjs(targetDate), 'day'),
  );
}

function generateFirstAccommodationActivities(
  tripId: string,
  accommodation: AccommodationRecord,
  transportsFromAirport: TransportRecord[],
): ActivityData[] {
  const activities: ActivityData[] = [];

  activities.push(...generateTransportActivities(tripId, transportsFromAirport));

  activities.push(
    buildActivityWithType({
      reis_id: tripId,
      datum: accommodation.check_in_date,
      tijd: accommodation.check_in_time ?? '14:00',
      naam: `Inchecken hotel ${accommodation.city}`,
      omschrijving: `Inchecken in ${accommodation.hotel_name}. Houd de app in de gaten voor verdere instructies van je begeleider.`,
      opmerkingen: null,
    }),
  );

  return activities;
}

function generateCheckoutWithTransport(
  tripId: string,
  accommodation: AccommodationRecord,
  transportsOnDay: TransportRecord[],
): ActivityData[] {
  const activities: ActivityData[] = [];

  activities.push(
    buildActivityWithType({
      reis_id: tripId,
      datum: accommodation.check_out_date,
      tijd: accommodation.check_out_time ?? '13:00',
      naam: `Uitchecken hotel ${accommodation.city}`,
      omschrijving: `Uitchecken uit ${accommodation.hotel_name}. Houd de app in de gaten voor verdere instructies van je begeleider.`,
      opmerkingen: null,
    }),
  );

  activities.push(...generateTransportActivities(tripId, transportsOnDay));

  return activities;
}

const DEFAULT_SECOND_CHECKIN_TIME = '18:30';

interface TwoAccommodationParams {
  tripId: string;
  firstAccommodation: AccommodationRecord;
  secondAccommodation: AccommodationRecord;
  sortedTransport: TransportRecord[];
}

function generateSecondAccommodationActivities(params: TwoAccommodationParams): ActivityData[] {
  const { tripId, firstAccommodation, secondAccommodation, sortedTransport } = params;
  const activities: ActivityData[] = [];
  const checkoutTransports = findTransportsOnDate(
    sortedTransport,
    firstAccommodation.check_out_date,
  );
  activities.push(...generateCheckoutWithTransport(tripId, firstAccommodation, checkoutTransports));

  activities.push(
    buildActivityWithType({
      reis_id: tripId,
      datum: secondAccommodation.check_in_date,
      tijd: secondAccommodation.check_in_time ?? DEFAULT_SECOND_CHECKIN_TIME,
      naam: `Inchecken hotel ${secondAccommodation.city}`,
      omschrijving: `Inchecken in ${secondAccommodation.hotel_name}. Houd de app in de gaten voor verdere instructies van je begeleider.`,
      opmerkingen: null,
    }),
  );

  const airportTransports = findTransportsOnDate(
    sortedTransport,
    secondAccommodation.check_out_date,
  );
  activities.push(...generateCheckoutWithTransport(tripId, secondAccommodation, airportTransports));
  return activities;
}

function generateAccommodationActivities(
  tripId: string,
  sortedAccommodations: AccommodationRecord[],
  sortedTransport: TransportRecord[],
): ActivityData[] {
  if (sortedAccommodations.length === 0) {
    return [];
  }

  const firstAccommodation = sortedAccommodations[0];
  const transportsFromAirport = findTransportsOnDate(
    sortedTransport,
    firstAccommodation.check_in_date,
  );
  const activities = generateFirstAccommodationActivities(
    tripId,
    firstAccommodation,
    transportsFromAirport,
  );

  if (sortedAccommodations.length > 1) {
    activities.push(
      ...generateSecondAccommodationActivities({
        tripId,
        firstAccommodation,
        secondAccommodation: sortedAccommodations[1],
        sortedTransport,
      }),
    );
  } else {
    const airportTransports = findTransportsOnDate(
      sortedTransport,
      firstAccommodation.check_out_date,
    );
    activities.push(
      ...generateCheckoutWithTransport(tripId, firstAccommodation, airportTransports),
    );
  }

  return activities;
}

function sortTripData(trip: TripWithDetails): {
  sortedAccommodations: AccommodationRecord[];
  heenvluchtSegments: FlightSegment[];
  terugvluchtSegments: FlightSegment[];
  sortedTransport: TransportRecord[];
} {
  const sortedAccommodations = [...(trip.accommodations ?? [])].sort(
    (first, second) =>
      new Date(first.check_in_date).getTime() - new Date(second.check_in_date).getTime(),
  );
  const heenvluchtSegments = [...(trip.flights ?? [])]
    .filter((flight) => flight.flight_type === 'heen')
    .sort((first, second) => (first.leg_order ?? 1) - (second.leg_order ?? 1));
  const terugvluchtSegments = [...(trip.flights ?? [])]
    .filter((flight) => flight.flight_type === 'terug')
    .sort((first, second) => (first.leg_order ?? 1) - (second.leg_order ?? 1));
  const sortedTransport = [...(trip.transport ?? [])].sort(
    (first, second) =>
      new Date(first.transport_date).getTime() - new Date(second.transport_date).getTime(),
  );
  return { sortedAccommodations, heenvluchtSegments, terugvluchtSegments, sortedTransport };
}

function generateActivitiesFromTripData(trip: TripWithDetails): ActivityData[] {
  const { sortedAccommodations, heenvluchtSegments, terugvluchtSegments, sortedTransport } =
    sortTripData(trip);

  const startDate = dayjs(trip.startdatum);
  const endDate = dayjs(trip.einddatum);

  return [
    ...generateHeenvluchtActivities(trip.id, heenvluchtSegments, startDate),
    ...generateAccommodationActivities(trip.id, sortedAccommodations, sortedTransport),
    ...generateTerugvluchtActivities(trip.id, terugvluchtSegments, endDate),
  ];
}

async function fetchTripWithDetails(tripId: string): Promise<TripWithDetails> {
  const { data: trip, error } = await getSupabaseAdmin()
    .from('trips')
    .select(
      `
      *,
      flights:trip_flights(*),
      accommodations:trip_accommodations(*),
      transport:trip_transport(*)
    `,
    )
    .eq('id', tripId)
    .single();

  if (error || !trip) {
    throw new Error(`Trip not found: ${error?.message ?? 'No data'}`);
  }

  return trip as TripWithDetails;
}

async function fetchExistingSystemActivities(tripId: string): Promise<ActivityData[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('activiteiten')
    .select('*')
    .eq('reis_id', tripId)
    .eq('is_manual', false);

  if (error) {
    const { data: fallbackData } = await getSupabaseAdmin()
      .from('activiteiten')
      .select('*')
      .eq('reis_id', tripId);
    return (fallbackData ?? []) as ActivityData[];
  }

  return (data ?? []) as ActivityData[];
}

const TIME_FORMAT_LENGTH = 5;

function buildActivityKey(datum: string, tijd: string, naam: string): string {
  const normalizedTijd = tijd ? tijd.substring(0, TIME_FORMAT_LENGTH) : '';
  const normalizedNaam = naam ? naam.trim() : '';
  return `${datum}_${normalizedTijd}_${normalizedNaam}`;
}

function buildDatumNaamKey(datum: string, naam: string): string {
  const normalizedNaam = naam ? naam.trim() : '';
  return `${datum}_${normalizedNaam}`;
}

function buildExistingActivityMaps(existingActivities: ActivityData[]): {
  byKey: Map<string, ActivityData>;
  byDatumNaam: Map<string, ActivityData>;
} {
  const byKey = new Map<string, ActivityData>();
  const byDatumNaam = new Map<string, ActivityData>();

  for (const activity of existingActivities) {
    const key = buildActivityKey(activity.datum, activity.tijd, activity.naam);
    byKey.set(key, activity);

    const datumNaamKey = buildDatumNaamKey(activity.datum, activity.naam);
    const existing = byDatumNaam.get(datumNaamKey);
    const hasOpmerkingen = activity.opmerkingen && activity.opmerkingen !== '';
    if (!existing || hasOpmerkingen) {
      byDatumNaam.set(datumNaamKey, activity);
    }
  }

  return { byKey, byDatumNaam };
}

function preserveOpmerkingen(
  activities: ActivityData[],
  byKey: Map<string, ActivityData>,
  byDatumNaam: Map<string, ActivityData>,
): ActivityData[] {
  return activities.map((activity) => {
    const key = buildActivityKey(activity.datum, activity.tijd, activity.naam);
    const datumNaamKey = buildDatumNaamKey(activity.datum, activity.naam);
    const matched = byKey.get(key) ?? byDatumNaam.get(datumNaamKey);

    if (matched?.opmerkingen && matched.opmerkingen !== '') {
      return { ...activity, opmerkingen: matched.opmerkingen };
    }

    return activity;
  });
}

async function insertActivities(activities: ActivityData[]): Promise<ActivityData[]> {
  const { data, error } = await getSupabaseAdmin().from('activiteiten').insert(activities).select();

  if (error) {
    throw new Error(`Failed to create activities: ${error.message}`);
  }

  return (data ?? []) as ActivityData[];
}

async function deleteActivitiesById(ids: string[]): Promise<void> {
  if (ids.length === 0) {
    return;
  }

  await getSupabaseAdmin().from('activiteiten').delete().in('id', ids);
}

type ActivityWithId = ActivityData & { id: string };

function resolvePreservedOpmerkingen(
  newOpmerkingen: string | null | undefined,
  existingOpmerkingen: string | null | undefined,
): string | null {
  const newIsEmpty = !newOpmerkingen || newOpmerkingen === null;
  return newIsEmpty && existingOpmerkingen ? existingOpmerkingen : (newOpmerkingen ?? null);
}

function classifyActivityForUpsert(
  newActivity: ActivityData,
  byKey: Map<string, ActivityData>,
  byDatumNaam: Map<string, ActivityData>,
): { toUpdate: ActivityWithId | null; toInsert: ActivityData | null } {
  const key = buildActivityKey(newActivity.datum, newActivity.tijd, newActivity.naam);
  const datumNaamKey = buildDatumNaamKey(newActivity.datum, newActivity.naam);
  const matched = byKey.get(key) ?? byDatumNaam.get(datumNaamKey);
  const matchedWithId = matched as (ActivityData & { id?: string }) | undefined;

  if (matchedWithId?.id) {
    const opmerkingen = resolvePreservedOpmerkingen(newActivity.opmerkingen, matched?.opmerkingen);
    return { toUpdate: { ...newActivity, id: matchedWithId.id, opmerkingen }, toInsert: null };
  }

  return { toUpdate: null, toInsert: newActivity };
}

async function persistUpdatedActivities(toUpdate: ActivityWithId[]): Promise<void> {
  for (const activity of toUpdate) {
    const { id, ...updateData } = activity;
    await getSupabaseAdmin().from('activiteiten').update(updateData).eq('id', id);
  }
}

async function fetchAllUpsertedActivities(
  tripId: string,
  updatedIds: string[],
): Promise<ActivityData[]> {
  const { data } = await getSupabaseAdmin()
    .from('activiteiten')
    .select('*')
    .eq('reis_id', tripId)
    .in('id', updatedIds);
  return (data ?? []) as ActivityData[];
}

async function upsertActivities(
  tripId: string,
  newActivities: ActivityData[],
  existingActivities: ActivityData[],
): Promise<ActivityData[]> {
  const { byKey, byDatumNaam } = buildExistingActivityMaps(existingActivities);
  const existingIds = new Set<string>();
  const toUpdate: ActivityWithId[] = [];
  const toInsert: ActivityData[] = [];

  for (const newActivity of newActivities) {
    const classified = classifyActivityForUpsert(newActivity, byKey, byDatumNaam);
    if (classified.toUpdate) {
      toUpdate.push(classified.toUpdate);
      existingIds.add(classified.toUpdate.id);
    } else if (classified.toInsert) {
      toInsert.push(classified.toInsert);
    }
  }

  const toDelete = (existingActivities as Array<ActivityData & { id?: string }>)
    .filter((activity) => activity.id && !existingIds.has(activity.id))
    .map((activity) => activity.id as string);

  await deleteActivitiesById(toDelete);
  await persistUpdatedActivities(toUpdate);

  const insertedActivities = toInsert.length > 0 ? await insertActivities(toInsert) : [];

  const updatedIds = [
    ...toUpdate.map((act) => act.id),
    ...(insertedActivities as Array<ActivityData & { id?: string }>)
      .map((act) => act.id)
      .filter((id): id is string => Boolean(id)),
  ];

  return fetchAllUpsertedActivities(tripId, updatedIds);
}

function buildSingleActivityInsertData(
  tripId: string,
  input: CreateSingleActivityInput,
): ActivityData {
  return {
    reis_id: tripId,
    datum: input.datum,
    tijd: input.tijd,
    naam: input.naam,
    omschrijving: input.omschrijving ?? '',
    opmerkingen: input.opmerkingen ?? null,
    activity_type: input.activity_type ?? null,
    deadline_tijd: input.deadline_tijd ?? null,
    verzend_notificatie: input.verzend_notificatie ?? false,
    toon_in_schema: input.toon_in_schema ?? true,
    type_reactie: input.type_reactie ?? null,
    doelgroep: input.doelgroep ?? null,
    is_manual: input.is_manual !== undefined ? input.is_manual : true,
  };
}

async function persistSingleActivity(insertData: ActivityData): Promise<ActivityData> {
  const { data, error } = await getSupabaseAdmin()
    .from('activiteiten')
    .insert(insertData)
    .select()
    .single();

  if (error || !data) {
    throw new Error(`Failed to create activity: ${error?.message ?? 'No data returned'}`);
  }

  return data as ActivityData;
}

export async function createSingleActivity(
  tripId: string,
  input: CreateSingleActivityInput,
): Promise<ActivityData> {
  const insertData = buildSingleActivityInsertData(tripId, input);
  return persistSingleActivity(insertData);
}

export async function generateBulkActivities(
  tripId: string,
  overwrite: boolean,
): Promise<ActivityData[]> {
  const trip = await fetchTripWithDetails(tripId);
  const existingActivities = await fetchExistingSystemActivities(tripId);

  if (existingActivities.length > 0 && !overwrite) {
    throw new Error('ACTIVITIES_EXIST');
  }

  const generatedActivities = generateActivitiesFromTripData(trip);
  const { byKey, byDatumNaam } = buildExistingActivityMaps(existingActivities);
  const activitiesWithOpmerkingen = preserveOpmerkingen(generatedActivities, byKey, byDatumNaam);

  if (overwrite && existingActivities.length > 0) {
    return upsertActivities(tripId, activitiesWithOpmerkingen, existingActivities);
  }

  return insertActivities(activitiesWithOpmerkingen);
}

export async function fetchTripActivities(tripId: string): Promise<ActivityData[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('activiteiten')
    .select('*')
    .eq('reis_id', tripId)
    .order('datum', { ascending: true })
    .order('tijd', { ascending: true });

  if (error) {
    throw new Error(`Failed to fetch activities: ${error.message}`);
  }

  return (data ?? []) as ActivityData[];
}
