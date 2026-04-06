import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { CreateBookingInput, MainBookerInput } from '@/lib/validations/booking.schema';

// ── Types ───────────────────────────────────────────────────────────────

interface TransformedMainBooker {
  first_name: string;
  last_name: string;
  birthdate: string | null;
  gender: string;
  email: string;
  phone: string | null;
  address: string | null;
  postcode: string | null;
  city: string | null;
  country: string | null;
}

interface RoomTypeCount {
  id: string;
  room_type: string;
  price_per_person: number | null;
  is_bookable: boolean;
  count: number;
  price_label: string | null;
}

interface EnrichedRoomSelection {
  room_type_count_id: string;
  room_type: string;
  room_type_label?: string;
  quantity: number;
  occupancy: number;
  unit_price_per_person: number;
}

interface ExtrasConfigItem {
  code: string;
  name: string;
  description?: string;
  price_type: string;
  unit_price: number;
  max_quantity?: number;
  is_default_selected?: boolean;
  is_active: boolean;
}

interface EnrichedExtraSelection {
  extra_code?: string;
  name: string;
  unit_price: number;
  price_type: string;
  quantity: number;
  total_price: number;
}

interface BookingResult {
  booking_id: string;
  booking_number: string;
  created_at: string;
  payment_status: string;
  booking_status: string;
  version: number;
}

interface CreateBookingParams {
  input: CreateBookingInput;
}

// ── Helper Functions ────────────────────────────────────────────────────

function extractPersonalFields(booker: MainBookerInput) {
  return {
    first_name: booker.voornaam || booker.first_name || '',
    last_name: booker.achternaam || booker.last_name || '',
    birthdate: booker.geboortedatum || booker.birthdate || null,
    gender: resolveGender(booker),
    email: booker.emailadres || booker.email || '',
  };
}

function extractContactFields(booker: MainBookerInput) {
  return {
    phone: booker.telefoon || booker.phone || null,
    address: booker.adres || booker.address || null,
    postcode: booker.postcode || null,
    city: booker.plaats || booker.city || null,
    country: booker.land || booker.country || null,
  };
}

function transformMainBooker(booker: MainBookerInput): TransformedMainBooker {
  return {
    ...extractPersonalFields(booker),
    ...extractContactFields(booker),
  };
}

function resolveGender(booker: MainBookerInput): string {
  if (booker.gender) {
    return booker.gender;
  }
  if (booker.aanhef === 'heer') {
    return 'man';
  }
  if (booker.aanhef === 'mevrouw') {
    return 'vrouw';
  }
  return 'unknown';
}

function validateMainBookerFields(booker: TransformedMainBooker): void {
  if (!booker.first_name || !booker.last_name || !booker.email || !booker.gender) {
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

function calculatePilgrimsCount(
  providedCount: number | undefined,
  travelers: Record<string, number> | undefined,
): number {
  if (providedCount) {
    return providedCount;
  }
  if (!travelers) {
    return 0;
  }
  return Object.entries(travelers).reduce((sum, [name, count]) => {
    if (name.toLowerCase().includes('baby')) {
      return sum;
    }
    return sum + (typeof count === 'number' ? count : 0);
  }, 0);
}

// ── Error Classes ───────────────────────────────────────────────────────

export class BookingValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BookingValidationError';
  }
}

export class BookingNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BookingNotFoundError';
  }
}

// ── Data Access ─────────────────────────────────────────────────────────

async function fetchTripReiscode(tripId: string, organisationId: string): Promise<string> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('trips')
    .select('reiscode')
    .eq('id', tripId)
    .eq('organisatie_id', organisationId)
    .single();

  if (error || !data) {
    throw new BookingNotFoundError('Trip not found or does not belong to organisation');
  }
  return data.reiscode || '';
}

async function fetchRoomTypeCounts(
  roomTypeCountIds: string[],
): Promise<Map<string, RoomTypeCount>> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('room_type_counts')
    .select('id, room_type, price_per_person, is_bookable, count, price_label')
    .in('id', roomTypeCountIds);

  if (error) {
    throw new Error(`Failed to fetch room type counts: ${error.message}`);
  }
  if (!data?.length) {
    throw new BookingNotFoundError('No room type counts found for the selected rooms');
  }
  const roomMap = new Map<string, RoomTypeCount>();
  for (const roomTypeCount of data) {
    roomMap.set(roomTypeCount.id, roomTypeCount);
  }
  return roomMap;
}

interface ExtrasConfigParams {
  organisationId: string;
  tripId: string;
}

async function fetchExtrasConfig(
  params: ExtrasConfigParams,
): Promise<Map<string, ExtrasConfigItem>> {
  const supabase = getSupabaseAdmin();
  const orgConfig = await fetchOrgExtrasConfig(supabase, params.organisationId);
  const tripOverride = await fetchTripExtrasOverride(supabase, params.tripId);

  const rawConfig = tripOverride ?? orgConfig ?? [];
  return buildExtrasConfigMap(rawConfig);
}

async function fetchOrgExtrasConfig(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  organisationId: string,
): Promise<Record<string, unknown>[] | null> {
  const { data, error } = await supabase
    .from('organization_booking_settings')
    .select('extras_config')
    .eq('organisatie_id', organisationId)
    .single();

  if (error && error.code !== 'PGRST116') {
    console.error('[booking/create] Error fetching org settings:', error);
  }
  return Array.isArray(data?.extras_config) ? data.extras_config : null;
}

async function fetchTripExtrasOverride(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  tripId: string,
): Promise<Record<string, unknown>[] | null> {
  const { data, error } = await supabase
    .from('trip_booking_settings')
    .select('extras_config_override')
    .eq('trip_id', tripId)
    .single();

  if (error && error.code !== 'PGRST116') {
    console.error('[booking/create] Error fetching trip settings:', error);
  }
  return Array.isArray(data?.extras_config_override) ? data.extras_config_override : null;
}

function buildExtrasConfigMap(rawConfig: Record<string, unknown>[]): Map<string, ExtrasConfigItem> {
  const configMap = new Map<string, ExtrasConfigItem>();
  for (const extra of rawConfig) {
    const code = (extra.code as string) || (extra.name as string);
    const unitPrice = (extra.unit_price as number) ?? (extra.price_per_person as number) ?? 0;
    if (code && extra.is_active !== false) {
      configMap.set(code, {
        code,
        name: extra.name as string,
        description: extra.description as string,
        price_type: (extra.price_type as string) || 'per_person',
        unit_price: unitPrice,
        max_quantity: extra.max_quantity as number,
        is_default_selected: extra.is_default_selected as boolean,
        is_active: extra.is_active !== false,
      });
    }
  }
  return configMap;
}

// ── Enrichment ──────────────────────────────────────────────────────────

interface RoomSelectionItem {
  room_type_count_id: string;
  room_type_label?: string;
  quantity: number;
  occupancy?: number;
}

function enrichRoomSelection(
  roomSelection: RoomSelectionItem[],
  roomMap: Map<string, RoomTypeCount>,
): EnrichedRoomSelection[] {
  return roomSelection.map((room) => {
    const roomTypeCount = roomMap.get(room.room_type_count_id);
    if (!roomTypeCount) {
      throw new Error(`Room type count not found: ${room.room_type_count_id}`);
    }
    return {
      room_type_count_id: room.room_type_count_id,
      room_type: roomTypeCount.room_type,
      room_type_label: room.room_type_label,
      quantity: room.quantity,
      occupancy: room.occupancy || room.quantity,
      unit_price_per_person: roomTypeCount.price_per_person || 0,
    };
  });
}

interface ExtraSelectionItem {
  extra_code?: string;
  name?: string;
  code?: string;
  quantity: number;
}

function enrichExtraSelection(
  extrasSelection: ExtraSelectionItem[],
  configMap: Map<string, ExtrasConfigItem>,
): EnrichedExtraSelection[] {
  return extrasSelection.map((extra) => {
    const config = findExtraConfig(extra, configMap);
    validateExtraUnitPrice(config);
    return buildEnrichedExtra(extra, config);
  });
}

function findExtraConfig(
  extra: ExtraSelectionItem,
  configMap: Map<string, ExtrasConfigItem>,
): ExtrasConfigItem {
  const lookupKey = extra.extra_code || extra.name || extra.code || '';
  const config = configMap.get(lookupKey) || (extra.name ? configMap.get(extra.name) : undefined);
  if (!config) {
    const availableKeys = Array.from(configMap.keys()).join(', ');
    throw new Error(`Extra config not found for code: ${lookupKey}. Available: ${availableKeys}`);
  }
  return config;
}

function validateExtraUnitPrice(config: ExtrasConfigItem): void {
  if (config.unit_price === null || config.unit_price === undefined) {
    throw new Error(`Unit price is missing for extra: ${config.code}`);
  }
}

function buildEnrichedExtra(
  extra: ExtraSelectionItem,
  config: ExtrasConfigItem,
): EnrichedExtraSelection {
  const totalPrice =
    config.price_type === 'per_person' ? config.unit_price * extra.quantity : config.unit_price;
  return {
    extra_code: extra.extra_code,
    name: config.name,
    unit_price: config.unit_price,
    price_type: config.price_type,
    quantity: extra.quantity,
    total_price: Math.round(totalPrice * 100) / 100,
  };
}

// ── RPC Call ─────────────────────────────────────────────────────────────

interface CreateBookingRpcParams {
  organisationId: string;
  tripId: string;
  tripReiscode: string;
  mainBooker: TransformedMainBooker;
  roomSelection: EnrichedRoomSelection[];
  pilgrimsCount: number;
  paymentMethod: string;
  calculatedAmounts: Record<string, unknown>;
  extrasSelection: EnrichedExtraSelection[] | null;
  paymentProvider: string | null;
  travelers: Record<string, number> | null;
  discountCodeId: string | null;
  discountAmount: number;
}

async function callCreateBookingRpc(params: CreateBookingRpcParams): Promise<BookingResult> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.rpc('rpc_create_booking_with_pilgrims', {
    p_organisation_id: params.organisationId,
    p_trip_id: params.tripId,
    p_trip_reiscode: params.tripReiscode,
    p_main_booker: params.mainBooker,
    p_room_selection: params.roomSelection,
    p_pilgrims_count: params.pilgrimsCount,
    p_payment_method: params.paymentMethod,
    p_calculated_amounts: params.calculatedAmounts,
    p_extras_selection: params.extrasSelection,
    p_payment_provider: params.paymentProvider,
    p_travelers: params.travelers,
    p_discount_code_id: params.discountCodeId,
    p_discount_amount: params.discountAmount,
  });

  if (error) {
    throw new BookingRpcError(error.message, error.code, error.hint);
  }
  if (!data?.length) {
    throw new Error('Booking creation returned no result');
  }
  return data[0] as BookingResult;
}

export class BookingRpcError extends Error {
  code: string | undefined;
  hint: string | undefined;

  constructor(message: string, code?: string, hint?: string) {
    super(message);
    this.name = 'BookingRpcError';
    this.code = code;
    this.hint = hint;
  }
}

// ── Alert ───────────────────────────────────────────────────────────────

interface CashAlertParams {
  organisationId: string;
  tripId: string;
  bookingId: string;
  bookingNumber: string;
}

function isCashPayment(paymentProvider: string | undefined): boolean {
  if (!paymentProvider) {
    return false;
  }
  const lower = paymentProvider.toLowerCase();
  return lower === 'cash' || lower.includes('contant');
}

async function createCashBookingAlert(params: CashAlertParams): Promise<void> {
  try {
    const supabase = getSupabaseAdmin();
    await supabase.from('org_alerts').insert({
      organisatie_id: params.organisationId,
      trip_id: params.tripId,
      booking_id: params.bookingId,
      category: 'financieel',
      urgency: 'middel',
      title: 'Contante boeking verificatie',
      message: `Nieuwe boeking #${params.bookingNumber} geplaatst met 'Contant betalen'. Verifieer betaling.`,
      action_link: `/dashboard/organisator/boekingen/${params.bookingId}`,
      is_resolved: false,
    });
  } catch (alertError) {
    console.error('[booking/create] Failed to create cash booking alert:', alertError);
  }
}

// ── Orchestrator ────────────────────────────────────────────────────────

export async function createBooking(params: CreateBookingParams): Promise<BookingResult> {
  const { input } = params;

  const transformedBooker = transformMainBooker(input.main_booker);
  validateMainBookerFields(transformedBooker);

  const paymentMethod = normalizePaymentMethod(input.payment_method);
  const pilgrimsCount = calculatePilgrimsCount(input.pilgrims_count, input.travelers);
  if (pilgrimsCount <= 0) {
    throw new BookingValidationError('Pilgrims count must be greater than 0');
  }

  const tripReiscode = await fetchTripReiscode(input.trip_id, input.organisation_id);
  const roomTypeCountIds = input.room_selection.map((room) => room.room_type_count_id);
  if (!roomTypeCountIds.length) {
    throw new BookingValidationError('No valid room_type_count_id found in room_selection');
  }

  const roomMap = await fetchRoomTypeCounts(roomTypeCountIds);
  const enrichedRooms = enrichRoomSelection(input.room_selection, roomMap);

  const enrichedExtras = await enrichExtrasIfPresent(input);

  const booking = await callCreateBookingRpc({
    organisationId: input.organisation_id,
    tripId: input.trip_id,
    tripReiscode,
    mainBooker: transformedBooker,
    roomSelection: enrichedRooms,
    pilgrimsCount,
    paymentMethod,
    calculatedAmounts: input.calculated_amounts as Record<string, unknown>,
    extrasSelection: enrichedExtras,
    paymentProvider: input.payment_provider || null,
    travelers: input.travelers || null,
    discountCodeId: input.discount_code_id || null,
    discountAmount: input.discount_amount || 0,
  });

  if (isCashPayment(input.payment_provider)) {
    await createCashBookingAlert({
      organisationId: input.organisation_id,
      tripId: input.trip_id,
      bookingId: booking.booking_id,
      bookingNumber: booking.booking_number,
    });
  }

  return booking;
}

async function enrichExtrasIfPresent(
  input: CreateBookingInput,
): Promise<EnrichedExtraSelection[] | null> {
  if (!input.extras_selection?.length) {
    return null;
  }
  const extrasConfig = await fetchExtrasConfig({
    organisationId: input.organisation_id,
    tripId: input.trip_id,
  });
  return enrichExtraSelection(input.extras_selection, extrasConfig);
}
