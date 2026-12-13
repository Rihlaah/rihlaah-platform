import 'dayjs/locale/nl';

import dayjs from 'dayjs';

import { getSupabaseAdmin } from '@/lib/supabase/admin';

import {
  INVALID_TIME_ZONE,
  isInvalidTimeZoneFailure,
  resolveActivityTimeZone,
} from './activity-time-zone';

dayjs.locale('nl');

export interface ActivityData {
  trip_id: string;
  date: string;
  time: string;
  name: string;
  description: string;
  remarks: string | null;
  activity_type?: string | null;
  deadline_time?: string | null;
  /** IANA zone of the place where the activity happens (activities.time_zone). */
  time_zone?: string | null;
  send_notification?: boolean;
  show_in_schedule?: boolean;
  response_type?: string | null;
  target_group?: string | null;
  is_manual?: boolean;
}

export interface CreateSingleActivityInput {
  date: string;
  time: string;
  name: string;
  description?: string;
  remarks?: string | null;
  activity_type?: string | null;
  deadline_time?: string | null;
  /** IANA zone; omitted = the server fills the stay zone of that date, else Europe/Amsterdam. */
  time_zone?: string | null;
  send_notification?: boolean;
  show_in_schedule?: boolean;
  response_type?: string | null;
  target_group?: string | null;
  is_manual?: boolean;
}

interface TripWithDetails {
  id: string;
  start_date: string;
  end_date: string;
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
  /** Own departure date (YYYY-MM-DD); missing only on rows from before #542. */
  departure_date?: string | null;
  departure_airport: string | null;
  arrival_airport: string | null;
  /** IANA zone of the departure airport (card #681); null when unknown. */
  departure_time_zone?: string | null;
}

interface AccommodationRecord {
  city: string;
  hotel_name: string;
  check_in_date: string;
  check_out_date: string;
  check_in_time: string | null;
  check_out_time: string | null;
  /** IANA zone of the stay's place (card #681); null when unknown. */
  time_zone?: string | null;
}

interface TransportRecord {
  route_name: string | null;
  transport_type: string;
  transport_date: string;
  transport_time: string;
  /** IANA zone of the place of the transfer (card #681); null when unknown. */
  time_zone?: string | null;
}

// A generated item keeps the zone of its source; without one the key is left
// out and the server fills its default (stay zone of that date, else Amsterdam).
function zoneOf(source: { time_zone?: string | null }): { time_zone?: string } {
  return source.time_zone ? { time_zone: source.time_zone } : {};
}

function determineActivityType(name: string, description: string): string {
  const combinedText = (name + ' ' + description).toLowerCase();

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

const GENERATED_ACTIVITY_RESPONSE_TYPE = 'confirm_presence';
const GENERATED_ACTIVITY_TARGET_GROUP = 'all';

// Every generated activity (flight, transport, check-in, check-out) is built here.
function buildActivityWithType(
  activityData: Omit<
    ActivityData,
    'activity_type' | 'is_manual' | 'response_type' | 'target_group'
  >,
): ActivityData {
  return {
    ...activityData,
    activity_type: determineActivityType(activityData.name, activityData.description),
    response_type: GENERATED_ACTIVITY_RESPONSE_TYPE,
    target_group: GENERATED_ACTIVITY_TARGET_GROUP,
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

// Each segment departs on its own date, so a connection after midnight lands
// on the next day. The trip start/end date is only a safety net.
function segmentDepartureDate(segment: FlightSegment, fallbackDate: dayjs.Dayjs): string {
  const date = segment.departure_date ? dayjs(segment.departure_date) : fallbackDate;
  return date.format('YYYY-MM-DD');
}

function generateHeenvluchtActivities(
  tripId: string,
  segments: FlightSegment[],
  startDate: dayjs.Dayjs,
): ActivityData[] {
  return segments.map((segment, index) =>
    buildActivityWithType({
      trip_id: tripId,
      date: segmentDepartureDate(segment, startDate),
      time: segment.departure_time,
      name: buildHeenvluchtName(segment, index, segments.length),
      description: buildFlightDescription(segment),
      remarks: null,
      ...zoneOf({ time_zone: segment.departure_time_zone }),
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
      trip_id: tripId,
      date: segmentDepartureDate(segment, endDate),
      time: segment.departure_time,
      name: buildTerugvluchtName(segment, index, segments.length),
      description: buildFlightDescription(segment),
      remarks: null,
      ...zoneOf({ time_zone: segment.departure_time_zone }),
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
      trip_id: tripId,
      date: transport.transport_date,
      time: transport.transport_time,
      name: transport.route_name ?? 'Transport',
      description: buildTransportDescription(transport),
      remarks: null,
      ...zoneOf(transport),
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

function findTransportsNotOnDates(
  transports: TransportRecord[],
  targetDates: string[],
): TransportRecord[] {
  return transports.filter(
    (transport) =>
      !targetDates.some((targetDate) =>
        dayjs(transport.transport_date).isSame(dayjs(targetDate), 'day'),
      ),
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
      trip_id: tripId,
      date: accommodation.check_in_date,
      time: accommodation.check_in_time ?? '14:00',
      name: `Inchecken hotel ${accommodation.city}`,
      description: `Inchecken in ${accommodation.hotel_name}. Houd de app in de gaten voor verdere instructies van je begeleider.`,
      remarks: null,
      ...zoneOf(accommodation),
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
      trip_id: tripId,
      date: accommodation.check_out_date,
      time: accommodation.check_out_time ?? '13:00',
      name: `Uitchecken hotel ${accommodation.city}`,
      description: `Uitchecken uit ${accommodation.hotel_name}. Houd de app in de gaten voor verdere instructies van je begeleider.`,
      remarks: null,
      ...zoneOf(accommodation),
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
      trip_id: tripId,
      date: secondAccommodation.check_in_date,
      time: secondAccommodation.check_in_time ?? DEFAULT_SECOND_CHECKIN_TIME,
      name: `Inchecken hotel ${secondAccommodation.city}`,
      description: `Inchecken in ${secondAccommodation.hotel_name}. Houd de app in de gaten voor verdere instructies van je begeleider.`,
      remarks: null,
      ...zoneOf(secondAccommodation),
    }),
  );

  const airportTransports = findTransportsOnDate(
    sortedTransport,
    secondAccommodation.check_out_date,
  );
  activities.push(...generateCheckoutWithTransport(tripId, secondAccommodation, airportTransports));
  return activities;
}

function buildConsumedTransportDates(sortedAccommodations: AccommodationRecord[]): string[] {
  const firstAccommodation = sortedAccommodations[0];
  const consumedDates = [firstAccommodation.check_in_date];

  if (sortedAccommodations.length > 1) {
    consumedDates.push(firstAccommodation.check_out_date, sortedAccommodations[1].check_out_date);
  } else {
    consumedDates.push(firstAccommodation.check_out_date);
  }

  return consumedDates;
}

function generateAccommodationActivities(
  tripId: string,
  sortedAccommodations: AccommodationRecord[],
  sortedTransport: TransportRecord[],
): ActivityData[] {
  if (sortedAccommodations.length === 0) {
    return generateTransportActivities(tripId, sortedTransport);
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

  const consumedDates = buildConsumedTransportDates(sortedAccommodations);
  const unmatchedTransports = findTransportsNotOnDates(sortedTransport, consumedDates);
  activities.push(...generateTransportActivities(tripId, unmatchedTransports));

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

export function generateActivitiesFromTripData(trip: TripWithDetails): ActivityData[] {
  const { sortedAccommodations, heenvluchtSegments, terugvluchtSegments, sortedTransport } =
    sortTripData(trip);

  const startDate = dayjs(trip.start_date);
  const endDate = dayjs(trip.end_date);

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
    .from('activities')
    .select('*')
    .eq('trip_id', tripId)
    .eq('is_manual', false);

  if (error) {
    const { data: fallbackData } = await getSupabaseAdmin()
      .from('activities')
      .select('*')
      .eq('trip_id', tripId);
    return (fallbackData ?? []) as ActivityData[];
  }

  return (data ?? []) as ActivityData[];
}

const TIME_FORMAT_LENGTH = 5;

function buildActivityKey(date: string, time: string, name: string): string {
  const normalizedTijd = time ? time.substring(0, TIME_FORMAT_LENGTH) : '';
  const normalizedName = name ? name.trim() : '';
  return `${date}_${normalizedTijd}_${normalizedName}`;
}

function buildDatumNaamKey(date: string, name: string): string {
  const normalizedName = name ? name.trim() : '';
  return `${date}_${normalizedName}`;
}

function buildExistingActivityMaps(existingActivities: ActivityData[]): {
  byKey: Map<string, ActivityData>;
  byDatumNaam: Map<string, ActivityData>;
} {
  const byKey = new Map<string, ActivityData>();
  const byDatumNaam = new Map<string, ActivityData>();

  for (const activity of existingActivities) {
    const key = buildActivityKey(activity.date, activity.time, activity.name);
    byKey.set(key, activity);

    const dateNaamKey = buildDatumNaamKey(activity.date, activity.name);
    const existing = byDatumNaam.get(dateNaamKey);
    const hasOpmerkingen = activity.remarks && activity.remarks !== '';
    if (!existing || hasOpmerkingen) {
      byDatumNaam.set(dateNaamKey, activity);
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
    const key = buildActivityKey(activity.date, activity.time, activity.name);
    const dateNaamKey = buildDatumNaamKey(activity.date, activity.name);
    const matched = byKey.get(key) ?? byDatumNaam.get(dateNaamKey);

    if (matched?.remarks && matched.remarks !== '') {
      return { ...activity, remarks: matched.remarks };
    }

    return activity;
  });
}

async function insertActivities(activities: ActivityData[]): Promise<ActivityData[]> {
  const { data, error } = await getSupabaseAdmin().from('activities').insert(activities).select();

  if (error) {
    throw new Error(`Failed to create activities: ${error.message}`);
  }

  return (data ?? []) as ActivityData[];
}

async function deleteActivitiesById(ids: string[]): Promise<void> {
  if (ids.length === 0) {
    return;
  }

  await getSupabaseAdmin().from('activities').delete().in('id', ids);
}

type ActivityWithId = ActivityData & { id: string };

function resolvePreservedOpmerkingen(
  newOpmerkingen: string | null | undefined,
  existingOpmerkingen: string | null | undefined,
): string | null {
  const newIsEmpty = !newOpmerkingen || newOpmerkingen === null;
  return newIsEmpty && existingOpmerkingen ? existingOpmerkingen : (newOpmerkingen ?? null);
}

const FLIGHT_ACTIVITY_NAME = /^(Heenvlucht|Terugvlucht|Vlucht naar )/;

// A flight has no link with its programme item in the database, so a zone an
// organiser changed by hand on the item is kept while the item still matches
// the flight on date, time and name. When the flight moved (another date or
// time) the item follows its source again. Transport and hotel items are not
// treated this way: the database keeps them in line with their source row.
function keepHandSetFlightZone(
  generated: ActivityData,
  sameItem: ActivityData | undefined,
): ActivityData {
  if (!sameItem?.time_zone || !FLIGHT_ACTIVITY_NAME.test(generated.name)) {
    return generated;
  }
  return { ...generated, time_zone: sameItem.time_zone };
}

function classifyActivityForUpsert(
  newActivity: ActivityData,
  byKey: Map<string, ActivityData>,
  byDatumNaam: Map<string, ActivityData>,
): { toUpdate: ActivityWithId | null; toInsert: ActivityData | null } {
  const key = buildActivityKey(newActivity.date, newActivity.time, newActivity.name);
  const dateNaamKey = buildDatumNaamKey(newActivity.date, newActivity.name);
  const sameItem = byKey.get(key);
  const matched = sameItem ?? byDatumNaam.get(dateNaamKey);
  const matchedWithId = matched as (ActivityData & { id?: string }) | undefined;

  if (matchedWithId?.id) {
    const remarks = resolvePreservedOpmerkingen(newActivity.remarks, matched?.remarks);
    const generated = keepHandSetFlightZone(newActivity, sameItem);
    return { toUpdate: { ...generated, id: matchedWithId.id, remarks }, toInsert: null };
  }

  return { toUpdate: null, toInsert: newActivity };
}

async function persistUpdatedActivities(toUpdate: ActivityWithId[]): Promise<void> {
  for (const activity of toUpdate) {
    const { id, ...updateData } = activity;
    await getSupabaseAdmin().from('activities').update(updateData).eq('id', id);
  }
}

async function fetchAllUpsertedActivities(
  tripId: string,
  updatedIds: string[],
): Promise<ActivityData[]> {
  const { data } = await getSupabaseAdmin()
    .from('activities')
    .select('*')
    .eq('trip_id', tripId)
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
    trip_id: tripId,
    date: input.date,
    time: input.time,
    name: input.name,
    description: input.description ?? '',
    remarks: input.remarks ?? null,
    activity_type: input.activity_type ?? null,
    deadline_time: input.deadline_time ?? null,
    send_notification: input.send_notification ?? false,
    show_in_schedule: input.show_in_schedule ?? true,
    response_type: input.response_type ?? null,
    target_group: input.target_group ?? null,
    is_manual: input.is_manual !== undefined ? input.is_manual : true,
    ...zoneColumn(input.time_zone),
  };
}

function zoneColumn(timeZone: unknown): { time_zone?: string } {
  const resolved = resolveActivityTimeZone(timeZone);
  return resolved === undefined ? {} : { time_zone: resolved };
}

async function persistSingleActivity(insertData: ActivityData): Promise<ActivityData> {
  const { data, error } = await getSupabaseAdmin()
    .from('activities')
    .insert(insertData)
    .select()
    .single();

  if (isInvalidTimeZoneFailure(error)) {
    throw new Error(INVALID_TIME_ZONE);
  }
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

async function fetchGuideId(authUserId: string): Promise<string | null> {
  const { data } = await getSupabaseAdmin()
    .from('guides')
    .select('id')
    .eq('auth_user_id', authUserId)
    .maybeSingle();
  return data?.id ?? null;
}

export async function insertActivityNotification(
  tripId: string,
  authUserId: string,
  targetGroup: string,
): Promise<void> {
  const guideId = await fetchGuideId(authUserId);
  await getSupabaseAdmin().from('app_notifications').insert({
    trip_id: tripId,
    sender_id: guideId,
    title: 'Nieuwe activiteit op reisplanner',
    body: 'Bekijk de reisplanner voor meer informatie.',
    target_group: targetGroup,
  });
}

export async function fetchTripActivities(tripId: string): Promise<ActivityData[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('activities')
    .select('*')
    .eq('trip_id', tripId)
    .order('date', { ascending: true })
    .order('time', { ascending: true });

  if (error) {
    throw new Error(`Failed to fetch activities: ${error.message}`);
  }

  return (data ?? []) as ActivityData[];
}
