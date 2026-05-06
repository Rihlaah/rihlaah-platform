import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { BookingNotFoundError, BookingRpcError, BookingValidationError } from './booking-errors';

import type {
  BookingCreateResult,
  CreateBookingParams,
  EnrichedExtraSelection,
  EnrichedRoomSelection,
  ExtraConfig,
  RoomTypeCount,
  TransformedMainBooker,
} from './booking-types';

export async function createBooking(params: CreateBookingParams): Promise<BookingCreateResult> {
  const tripTripCode = await fetchTripTripCode({
    tripId: params.trip_id,
    organizationId: params.organization_id,
  });

  const mainBooker = transformMainBooker(params.main_booker);
  validateMainBooker(mainBooker);

  const normalizedPaymentMethod = normalizePaymentMethod(params.payment_method);
  const pilgrimsCount = calculatePilgrimsCount({
    provided: params.pilgrims_count,
    travelers: params.travelers,
  });

  validatePilgrimsCount(pilgrimsCount);

  const roomTypeCountsMap = await fetchRoomTypeCounts(params.room_selection);
  const extrasConfigMap = await fetchExtrasConfig({
    organizationId: params.organization_id,
    tripId: params.trip_id,
  });

  const enrichedRooms = enrichRoomSelection({
    roomSelection: params.room_selection,
    roomTypeCountsMap,
  });
  const enrichedExtras = enrichExtrasSelection({
    extrasSelection: params.extras_selection,
    extrasConfigMap,
  });

  validateEnrichedData({ rooms: enrichedRooms, extras: enrichedExtras });

  const booking = await callCreateBookingRpc({
    params,
    tripTripCode,
    mainBooker,
    enrichedRooms,
    enrichedExtras,
    normalizedPaymentMethod,
    pilgrimsCount,
  });

  await createCashPaymentAlertIfNeeded({
    paymentProvider: params.payment_provider,
    organizationId: params.organization_id,
    tripId: params.trip_id,
    bookingId: booking.booking_id,
    bookingNumber: booking.booking_number,
  });

  return buildCreateResult(booking);
}

async function fetchTripTripCode(input: {
  tripId: string;
  organizationId: string;
}): Promise<string> {
  const supabase = getSupabaseAdmin();
  const { data: trip, error } = await supabase
    .from('trips')
    .select('trip_code')
    .eq('id', input.tripId)
    .eq('organization_id', input.organizationId)
    .single();

  if (error || !trip) {
    throw new BookingNotFoundError('Trip not found or does not belong to organization');
  }
  return trip.trip_code || '';
}

function transformMainBooker(input: CreateBookingParams['main_booker']): TransformedMainBooker {
  return {
    ...resolveMainBookerIdentity(input),
    ...resolveMainBookerContact(input),
    ...resolveMainBookerAddress(input),
  };
}

function resolveMainBookerIdentity(input: CreateBookingParams['main_booker']) {
  return {
    first_name: input.first_name || input.first_name || '',
    last_name: input.last_name || input.last_name || '',
    birthdate: input.date_of_birth || input.birthdate || null,
    gender: resolveGender(input),
  };
}

function resolveMainBookerContact(input: CreateBookingParams['main_booker']) {
  return {
    email: input.emailadres || input.email || '',
    phone: input.phone || input.phone || null,
  };
}

function resolveMainBookerAddress(input: CreateBookingParams['main_booker']) {
  return {
    address: input.address || input.address || null,
    postal_code: input.postal_code || null,
    city: input.city || input.city || null,
    country: input.land || input.country || null,
  };
}

function resolveGender(input: CreateBookingParams['main_booker']): string {
  if (input.gender) {
    return input.gender;
  }
  if (input.aanhef === 'heer') {
    return 'male';
  }
  if (input.aanhef === 'mevrouw') {
    return 'female';
  }
  return 'unknown';
}

function validateMainBooker(booker: TransformedMainBooker): void {
  const hasRequired = booker.first_name && booker.last_name && booker.email && booker.gender;
  if (!hasRequired) {
    throw new BookingValidationError(
      'Missing required main booker fields (first_name, last_name, email, gender)',
    );
  }
}

function normalizePaymentMethod(paymentMethod: string): string {
  if (paymentMethod === 'deposit') {
    return 'deposit';
  }
  return 'full';
}

function calculatePilgrimsCount(input: {
  provided: number | undefined;
  travelers: Record<string, number> | undefined;
}): number {
  if (input.provided) {
    return input.provided;
  }
  return sumNonBabyTravelers(input.travelers);
}

function sumNonBabyTravelers(travelers: Record<string, number> | undefined): number {
  if (!travelers) {
    return 0;
  }
  return Object.entries(travelers).reduce((sum, [name, count]) => {
    if (isBabyCategory(name)) {
      return sum;
    }
    return sum + (typeof count === 'number' ? count : 0);
  }, 0);
}

function isBabyCategory(name: string): boolean {
  const lower = name.toLowerCase();
  return lower.includes('baby') || lower.includes("baby's");
}

function validatePilgrimsCount(count: number): void {
  if (!count || count <= 0) {
    throw new BookingValidationError('Pilgrims count must be greater than 0');
  }
}

async function fetchRoomTypeCounts(
  roomSelection: CreateBookingParams['room_selection'],
): Promise<Map<string, RoomTypeCount>> {
  const ids = roomSelection.map((room) => room.room_type_count_id).filter(Boolean);
  if (ids.length === 0) {
    throw new BookingValidationError('No valid room_type_count_id found in room_selection');
  }

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('room_type_counts')
    .select('id, room_type, price_per_person, is_bookable, count, price_label')
    .in('id', ids);

  if (error) {
    throw new BookingRpcError(`Failed to fetch room type counts: ${error.message}`);
  }
  if (!data || data.length === 0) {
    throw new BookingNotFoundError('No room type counts found for the selected rooms');
  }

  return buildRoomTypeCountsMap(data as RoomTypeCount[]);
}

function buildRoomTypeCountsMap(data: RoomTypeCount[]): Map<string, RoomTypeCount> {
  const map = new Map<string, RoomTypeCount>();
  for (const item of data) {
    map.set(item.id, item);
  }
  return map;
}

async function fetchExtrasConfig(input: {
  organizationId: string;
  tripId: string;
}): Promise<Map<string, ExtraConfig>> {
  const supabase = getSupabaseAdmin();

  const tripOverride = await fetchTripExtrasOverride(supabase, input.tripId);
  if (tripOverride) {
    return buildExtrasConfigMap(tripOverride);
  }

  const orgConfig = await fetchOrgExtrasConfig(supabase, input.organizationId);
  return buildExtrasConfigMap(orgConfig);
}

async function fetchTripExtrasOverride(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  tripId: string,
): Promise<unknown[] | null> {
  const { data } = await supabase
    .from('trip_booking_settings')
    .select('extras_config_override')
    .eq('trip_id', tripId)
    .single();

  if (!data?.extras_config_override) {
    return null;
  }
  return Array.isArray(data.extras_config_override) ? data.extras_config_override : null;
}

async function fetchOrgExtrasConfig(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  organizationId: string,
): Promise<unknown[]> {
  const { data } = await supabase
    .from('organization_booking_settings')
    .select('extras_config')
    .eq('organization_id', organizationId)
    .single();

  if (!data?.extras_config) {
    return [];
  }
  return Array.isArray(data.extras_config) ? data.extras_config : [];
}

interface RawExtraConfig {
  code?: string;
  name?: string;
  description?: string;
  price_type?: string;
  unit_price?: number;
  price_per_person?: number;
  max_quantity?: number;
  is_default_selected?: boolean;
  is_active?: boolean;
}

function buildExtrasConfigMap(rawExtras: unknown[]): Map<string, ExtraConfig> {
  const map = new Map<string, ExtraConfig>();
  for (const raw of rawExtras) {
    const parsed = parseRawExtraConfig(raw as RawExtraConfig);
    if (parsed) {
      map.set(parsed.code, parsed);
    }
  }
  return map;
}

function parseRawExtraConfig(extra: RawExtraConfig): ExtraConfig | null {
  const code = extra.code || extra.name;
  if (!code || extra.is_active === false) {
    return null;
  }

  return {
    code,
    name: extra.name || '',
    description: extra.description || '',
    price_type: extra.price_type || 'per_person',
    unit_price: resolveExtraUnitPrice(extra),
    max_quantity: extra.max_quantity || 0,
    is_default_selected: extra.is_default_selected || false,
    is_active: true,
  };
}

function resolveExtraUnitPrice(extra: RawExtraConfig): number {
  if (extra.unit_price !== undefined) {
    return extra.unit_price;
  }
  return extra.price_per_person || 0;
}

function enrichRoomSelection(input: {
  roomSelection: CreateBookingParams['room_selection'];
  roomTypeCountsMap: Map<string, RoomTypeCount>;
}): EnrichedRoomSelection[] {
  return input.roomSelection.map((room) => {
    const roomTypeCount = input.roomTypeCountsMap.get(room.room_type_count_id);
    if (!roomTypeCount) {
      throw new BookingNotFoundError(`Room type count not found: ${room.room_type_count_id}`);
    }
    return buildEnrichedRoom(room, roomTypeCount);
  });
}

function buildEnrichedRoom(
  room: CreateBookingParams['room_selection'][number],
  roomTypeCount: RoomTypeCount,
): EnrichedRoomSelection {
  return {
    room_type_count_id: room.room_type_count_id,
    room_type: roomTypeCount.room_type,
    room_type_label: room.room_type_label,
    quantity: room.quantity,
    occupancy: room.occupancy || room.quantity,
    unit_price_per_person: roomTypeCount.price_per_person || 0,
  };
}

interface RawExtraSelection {
  extra_code?: string;
  name?: string;
  code?: string;
  quantity: number;
}

function enrichExtrasSelection(input: {
  extrasSelection: CreateBookingParams['extras_selection'];
  extrasConfigMap: Map<string, ExtraConfig>;
}): EnrichedExtraSelection[] | null {
  if (!input.extrasSelection?.length) {
    return null;
  }
  return input.extrasSelection.map((extra) => enrichSingleExtra(extra, input.extrasConfigMap));
}

function enrichSingleExtra(
  extra: RawExtraSelection,
  configMap: Map<string, ExtraConfig>,
): EnrichedExtraSelection {
  const config = findExtraConfig(extra, configMap);
  validateExtraUnitPrice(config);
  return buildEnrichedExtra(extra, config);
}

function findExtraConfig(
  extra: RawExtraSelection,
  configMap: Map<string, ExtraConfig>,
): ExtraConfig {
  const lookupKey = extra.extra_code || extra.name || extra.code || '';
  const config = configMap.get(lookupKey) || (extra.name ? configMap.get(extra.name) : undefined);

  if (!config) {
    const availableKeys = Array.from(configMap.keys()).join(', ');
    throw new BookingValidationError(
      `Extra config not found for code: ${lookupKey}. Available codes: ${availableKeys}`,
    );
  }
  return config;
}

function validateExtraUnitPrice(config: ExtraConfig): void {
  if (config.unit_price === null || config.unit_price === undefined) {
    throw new BookingValidationError(`Unit price is missing for extra: ${config.code}`);
  }
}

function buildEnrichedExtra(extra: RawExtraSelection, config: ExtraConfig): EnrichedExtraSelection {
  const totalPrice = calculateExtraTotalPrice({
    unitPrice: config.unit_price,
    priceType: config.price_type,
    quantity: extra.quantity,
  });

  return {
    extra_code: extra.extra_code,
    name: config.name,
    unit_price: config.unit_price,
    price_type: config.price_type,
    quantity: extra.quantity,
    total_price: totalPrice,
  };
}

function calculateExtraTotalPrice(input: {
  unitPrice: number;
  priceType: string;
  quantity: number;
}): number {
  const raw = input.priceType === 'per_person' ? input.unitPrice * input.quantity : input.unitPrice;
  return Math.round(raw * 100) / 100;
}

function validateEnrichedData(input: {
  rooms: EnrichedRoomSelection[];
  extras: EnrichedExtraSelection[] | null;
}): void {
  validateEnrichedRooms(input.rooms);
  validateEnrichedExtras(input.extras);
}

function validateEnrichedRooms(rooms: EnrichedRoomSelection[]): void {
  if (rooms.length > 0 && !Object.hasOwn(rooms[0], 'unit_price_per_person')) {
    throw new BookingValidationError(
      'Room selection enrichment failed: missing unit_price_per_person',
    );
  }
}

function validateEnrichedExtras(extras: EnrichedExtraSelection[] | null): void {
  if (!extras?.length) {
    return;
  }
  const first = extras[0];
  const hasPrice =
    Object.hasOwn(first, 'unit_price') &&
    Object.hasOwn(first, 'price_type') &&
    Object.hasOwn(first, 'total_price');
  if (!hasPrice) {
    throw new BookingValidationError(
      'Extras selection enrichment failed: missing unit_price, price_type, or total_price',
    );
  }
}

interface RpcBookingResult {
  booking_id: string;
  booking_number: string;
  created_at: string;
  payment_status: string;
  booking_status: string;
  version: number;
}

interface CallCreateRpcInput {
  params: CreateBookingParams;
  tripTripCode: string;
  mainBooker: TransformedMainBooker;
  enrichedRooms: EnrichedRoomSelection[];
  enrichedExtras: EnrichedExtraSelection[] | null;
  normalizedPaymentMethod: string;
  pilgrimsCount: number;
}

async function callCreateBookingRpc(input: CallCreateRpcInput): Promise<RpcBookingResult> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.rpc('rpc_create_booking_with_pilgrims', {
    p_organization_id: input.params.organization_id,
    p_trip_id: input.params.trip_id,
    p_trip_trip_code: input.tripTripCode,
    p_main_booker: input.mainBooker,
    p_room_selection: input.enrichedRooms,
    p_pilgrims_count: input.pilgrimsCount,
    p_payment_method: input.normalizedPaymentMethod,
    p_calculated_amounts: input.params.calculated_amounts,
    p_extras_selection: input.enrichedExtras || null,
    p_payment_provider: input.params.payment_provider || null,
    p_travelers: input.params.travelers || null,
    p_discount_code_id: input.params.discount_code_id || null,
    p_discount_amount: input.params.discount_amount || 0,
  });

  if (error) {
    throw new BookingRpcError(translateRpcErrorMessage(error.message));
  }
  if (!data || data.length === 0) {
    throw new BookingRpcError('Booking creation returned no result');
  }
  return data[0] as RpcBookingResult;
}

function translateRpcErrorMessage(message: string): string {
  if (message.includes('DISCOUNT_LIMIT_REACHED')) {
    return 'Het limiet voor deze kortingscode is bereikt.';
  }
  return message || 'Failed to create booking';
}

function buildCreateResult(booking: RpcBookingResult): BookingCreateResult {
  return {
    success: true,
    booking: {
      id: booking.booking_id,
      booking_number: booking.booking_number,
      created_at: booking.created_at,
      payment_status: booking.payment_status,
      booking_status: booking.booking_status,
      version: booking.version,
    },
  };
}

interface CashAlertInput {
  paymentProvider: string | undefined;
  organizationId: string;
  tripId: string;
  bookingId: string;
  bookingNumber: string;
}

async function createCashPaymentAlertIfNeeded(input: CashAlertInput): Promise<void> {
  if (!isCashPayment(input.paymentProvider)) {
    return;
  }

  const supabase = getSupabaseAdmin();
  await supabase.from('org_alerts').insert({
    organization_id: input.organizationId,
    trip_id: input.tripId,
    booking_id: input.bookingId,
    category: 'financial',
    urgency: 'medium',
    title: 'Contante boeking verificatie',
    message: `Nieuwe boeking #${input.bookingNumber} geplaatst met 'Contant betalen'. Verifieer betaling.`,
    action_link: `/dashboard/organisator/boekingen/${input.bookingId}`,
    is_resolved: false,
  });
}

function isCashPayment(provider: string | undefined): boolean {
  if (!provider) {
    return false;
  }
  return (
    provider === 'cash' ||
    provider === 'Contant betalen op kantoor' ||
    provider.toLowerCase().includes('contant')
  );
}
