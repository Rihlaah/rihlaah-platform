import {
  isBookableExtra,
  isUpgradeExtra,
  maxExtraQuantity,
  resolveMaxPerPerson,
} from '@/lib/booking-settings/booking-categories';
import { fetchTripHotels } from '@/lib/repositories/hotel-stay-repository';
import { raiseOrgAlert } from '@/lib/services/alerts/raise-org-alert';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { BookingRefusalError, BookingRpcError, BookingValidationError } from './booking-errors';
import {
  assertCurrencyIsEuro,
  assertRoomsBookable,
  assertTripBookable,
  type BookabilityContext,
  buildBookabilityContext,
  fetchOrganizationProcessor,
} from './creation/bookability-guard';
import { refusalFromRpcMessage } from './creation/booking-rpc-refusals';
import {
  type BookingSettings,
  configuredExtrasFromSettings,
  depositFromSettings,
  type DepositSettings,
  fetchBookingSettings,
  personTypesFromSettings,
} from './creation/booking-settings';
import { resolveExtraLine } from './creation/extra-line-resolver';
import { assertPaymentMethodOffered } from './creation/payment-method-guard';
import {
  assertExpectedTotal,
  resolveDiscountOrRefuse,
  serverTotalCents,
} from './creation/server-total-guard';
import { supersedeOpenBookingsForEmail } from './open-booking-guard';
import { calculateBookingPrice, countBookedPlaces, countRoomPersons } from './pricing';

import type { LocalizedMessage } from './booking-errors';
import type {
  BookingCreateResult,
  CreateBookingParams,
  EnrichedExtraSelection,
  EnrichedRoomSelection,
  ExtraConfig,
  RoomTypeCount,
  TransformedMainBooker,
} from './booking-types';
import type { BookingPriceResult } from './pricing';
import type { AppliedBookingDiscount } from '@/lib/services/discount/booking-discount-resolver';
import type { PersonTypeConfig } from '@/lib/types/person-type';

export interface CreateBookingOptions {
  // UC-CHAOS-003: the booking page's key for one set of form values.
  idempotencyKey?: string | null;
}

// Card #297 (#437/#447/#448/#478): the server decides bookability, payment
// method, discount and total. Every refusal happens before anything is
// written — superseding the booker's earlier open booking included.
// UC-CHAOS-003: a request whose key already made a booking gets that booking
// back before anything else runs, so a retry never supersedes it.
export async function createBooking(
  params: CreateBookingParams,
  options: CreateBookingOptions = {},
): Promise<BookingCreateResult> {
  const idempotencyKey = options.idempotencyKey ?? null;
  const replayed = await findReplayedBooking(params, idempotencyKey);
  if (replayed) {
    return buildCreateResult(replayed);
  }
  return createNewBooking(params, idempotencyKey);
}

async function createNewBooking(
  params: CreateBookingParams,
  idempotencyKey: string | null,
): Promise<BookingCreateResult> {
  const context = await loadBookableContext(params);

  const mainBooker = transformMainBooker(params.main_booker);
  validateMainBooker(mainBooker);

  const { pilgrimsCount, priced, ...selections } = await priceBookingSelections(params, context);
  warnOnClientAmountDrift(params.calculated_amounts, priced);

  await supersedeOpenBookingsForEmail({
    organizationId: params.organization_id,
    tripId: params.trip_id,
    email: mainBooker.email,
    // UC-PLAT-879: a twin's booking with this key is this request's answer, not an earlier booking.
    idempotencyKey,
  });
  const discount = await priceDiscountAndCheckTotal(params, priced);

  const booking = await callCreateBookingRpc({
    params,
    tripCode: context.tripCode,
    mainBooker,
    ...selections,
    normalizedPaymentMethod: normalizePaymentMethod(params.payment_method),
    pilgrimsCount,
    priced,
    discount,
    idempotencyKey,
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

export interface BookingContext {
  tripCode: string;
  personTypes: PersonTypeConfig[];
  deposit: DepositSettings;
  /** Every configured extra, inactive ones included: a line is resolved over all of them. */
  extrasConfig: RawExtraConfig[];
  bookability: BookabilityContext;
}

/** What pricing a booking request reads (card #756: shared by create and the site API quote). */
export type BookingPricingParams = Pick<
  CreateBookingParams,
  | 'trip_id'
  | 'organization_id'
  | 'currency'
  | 'travelers'
  | 'room_selection'
  | 'extras_selection'
  | 'payment_provider'
  | 'pilgrims_count'
>;

export interface PricedBookingSelections {
  pilgrimsCount: number;
  enrichedRooms: EnrichedRoomSelection[];
  enrichedExtras: EnrichedExtraSelection[] | null;
  priced: BookingPriceResult;
}

/** The currency, the trip of the organization and its bookability; refuses before any pricing. */
export async function loadBookableContext(params: BookingPricingParams): Promise<BookingContext> {
  assertCurrencyIsEuro(params.currency);
  const context = await loadBookingContext(params);
  assertTripBookable(context.bookability.trip);
  return context;
}

export interface PriceBookingOptions {
  /**
   * Card #756: a site API quote may be asked before a payment method is
   * chosen; the method does not change the price. Booking create always checks it.
   */
  checkPaymentMethod?: boolean;
}

/** Prices the selection from the database prices, after every selection and payment check. */
export async function priceBookingSelections(
  params: BookingPricingParams,
  context: BookingContext,
  options: PriceBookingOptions = {},
): Promise<PricedBookingSelections> {
  const pilgrimsCount = resolveValidPilgrimsCount(params, context.personTypes);
  const selections = await enrichAndValidateSelections(params, context);
  assertExtraLimits(selections.enrichedExtras, {
    persons: countAllTravelers(params, pilgrimsCount),
    personsWithBed: pilgrimsCount,
    stays: await upgradeStaysByName(params.trip_id, context.extrasConfig),
  });
  if (options.checkPaymentMethod !== false) {
    assertPaymentMethodOffered({
      paymentProvider: params.payment_provider,
      configuredProviders: context.bookability.configuredProviders,
      organization: context.bookability.organization,
    });
  }
  const priced = recomputeAmounts({
    rooms: selections.enrichedRooms,
    extras: selections.enrichedExtras,
    travelers: params.travelers ?? {},
    personTypes: context.personTypes,
    deposit: context.deposit,
  });
  return { pilgrimsCount, ...selections, priced };
}

/** The travellers a discount code is priced for (the same count create uses). */
export function discountPaxCount(params: BookingPricingParams): number {
  return countAllTravelers(params, params.pilgrims_count ?? 0);
}

// Load-gate PR 8 (P3.2): the trip is verified against the organization first;
// only then are its settings read, once per request (one organization row,
// one trip row) and passed down.
async function loadBookingContext(params: BookingPricingParams): Promise<BookingContext> {
  const trip = await fetchVerifiedTrip({
    tripId: params.trip_id,
    organizationId: params.organization_id,
  });
  const [settings, organization] = await Promise.all([
    fetchBookingSettings({ organizationId: params.organization_id, tripId: params.trip_id }),
    fetchOrganizationProcessor(params.organization_id),
  ]);
  return {
    tripCode: trip.trip_code || '',
    ...contextFromSettings(settings),
    bookability: buildBookabilityContext({
      settings,
      trip,
      organization,
    }),
  };
}

function contextFromSettings(settings: BookingSettings) {
  return {
    personTypes: personTypesFromSettings(settings),
    deposit: depositFromSettings(settings),
    extrasConfig: configuredExtrasFromSettings(settings) as RawExtraConfig[],
  };
}

async function enrichAndValidateSelections(params: BookingPricingParams, context: BookingContext) {
  const { enrichedRooms, enrichedExtras } = await enrichSelections(params, context.extrasConfig);
  validateEnrichedData({ rooms: enrichedRooms, extras: enrichedExtras });
  validateBookedPlaces({
    travelers: params.travelers,
    personTypes: context.personTypes,
    rooms: enrichedRooms,
  });
  return { enrichedRooms, enrichedExtras };
}

interface ExtraLimitContext {
  persons: number;
  personsWithBed: number;
  stays: Map<string, string>;
}

/** Card #802: the hotel each hotel upgrade books, by the name of the extra. */
function upgradeHotelsByName(extrasConfig: RawExtraConfig[]): Map<string, string> {
  return new Map(
    extrasConfig.flatMap((extra) => {
      const { upgrade_hotel_id: hotelId } = upgradeHotelOf(extra);
      return hotelId && extra.is_active !== false ? [[extra.name || '', hotelId] as const] : [];
    }),
  );
}

/** The stay (its standard hotel) each hotel upgrade belongs to, by the name of the extra. */
async function upgradeStaysByName(
  tripId: string,
  extrasConfig: RawExtraConfig[],
): Promise<Map<string, string>> {
  const hotelsByName = upgradeHotelsByName(extrasConfig);
  if (hotelsByName.size === 0) {
    return hotelsByName;
  }
  const hotels = await fetchTripHotels(tripId);
  const stayOf = (hotelId: string) =>
    hotels.find((hotel) => hotel.id === hotelId)?.upgradeOfId ?? hotelId;
  return new Map([...hotelsByName].map(([name, hotelId]) => [name, stayOf(hotelId)]));
}

// Card #795: at most max x number of persons of an extra, over all its lines. Card #802: the
// upgrades of one stay count together, against the persons with a bed only.
function assertWithinMaximum(
  extras: EnrichedExtraSelection[] | null,
  { persons, personsWithBed, stays }: ExtraLimitContext,
): void {
  const totalKey = (name: string) => stays.get(name) ?? name;
  const totals = new Map<string, number>();
  for (const extra of extras ?? []) {
    totals.set(totalKey(extra.name), (totals.get(totalKey(extra.name)) ?? 0) + extra.quantity);
  }
  const exceeded = (extras ?? []).some((extra) => {
    const limit = maxExtraQuantity(extra, stays.has(extra.name) ? personsWithBed : persons);
    return (totals.get(totalKey(extra.name)) ?? 0) > limit;
  });
  if (exceeded) {
    throw new BookingRefusalError('EXTRA_QUANTITY_EXCEEDED');
  }
}

// Card #811: a hotel upgrade is booked for the whole booking: 0, or one for every person with a
// bed. All lines of one upgrade count together; a quantity above the beds is refused before.
function assertUpgradesForWholeBooking(
  extras: EnrichedExtraSelection[] | null,
  { personsWithBed, stays }: ExtraLimitContext,
): void {
  const quantities = new Map<string, number>();
  for (const extra of extras ?? []) {
    quantities.set(extra.name, (quantities.get(extra.name) ?? 0) + extra.quantity);
  }
  const isPartial = ([name, quantity]: [string, number]) =>
    stays.has(name) && quantity > 0 && quantity !== personsWithBed;
  if ([...quantities].some(isPartial)) {
    throw new BookingRefusalError('HOTEL_UPGRADE_WHOLE_BOOKING');
  }
}

function assertExtraLimits(extras: EnrichedExtraSelection[] | null, limits: ExtraLimitContext) {
  assertWithinMaximum(extras, limits);
  assertUpgradesForWholeBooking(extras, limits);
}

function countAllTravelers(params: BookingPricingParams, pilgrimsFallback: number): number {
  const travelers = Object.values(params.travelers ?? {});
  const total = travelers.reduce((sum, count) => sum + count, 0);
  return total > 0 ? total : pilgrimsFallback;
}

// The discount comes from the stored code only; the total the page showed
// must match the server total, or the pilgrim confirms the new one.
async function priceDiscountAndCheckTotal(
  params: CreateBookingParams,
  priced: BookingPriceResult,
): Promise<AppliedBookingDiscount | null> {
  const discount = await resolveDiscountOrRefuse({
    discountCodeId: params.discount_code_id,
    organizationId: params.organization_id,
    tripId: params.trip_id,
    paxCount: discountPaxCount(params),
    priced,
  });
  assertExpectedTotal(params.expected_total_cents, serverTotalCents(priced, discount?.amount ?? 0));
  return discount;
}

async function enrichSelections(params: BookingPricingParams, extrasConfig: RawExtraConfig[]) {
  const roomTypeCountsMap = await fetchRoomTypeCounts(params.room_selection);
  assertRoomsBookable(roomTypeCountsMap.values());
  return {
    enrichedRooms: enrichRoomSelection({
      roomSelection: params.room_selection,
      roomTypeCountsMap,
    }),
    enrichedExtras: enrichExtrasSelection({
      extrasSelection: params.extras_selection,
      extrasConfig,
    }),
  };
}

interface VerifiedTrip {
  trip_code: string | null;
  start_date: string | null;
  type?: string | null;
}

// The trip code, start date and type in one read, scoped to the organization.
async function fetchVerifiedTrip(input: {
  tripId: string;
  organizationId: string;
}): Promise<VerifiedTrip> {
  const supabase = getSupabaseAdmin();
  const { data: trip, error } = await supabase
    .from('trips')
    .select('trip_code, start_date, type')
    .eq('id', input.tripId)
    .eq('organization_id', input.organizationId)
    .single();

  if (error || !trip) {
    console.warn('[booking/create] trip not found for organization', input);
    throw new BookingRefusalError('TRIP_NOT_BOOKABLE');
  }
  return trip as VerifiedTrip;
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
    throw new BookingValidationError({ key: 'public.apiMessages.mainBookerRequired' });
  }
}

function normalizePaymentMethod(paymentMethod: string): string {
  if (paymentMethod === 'deposit') {
    return 'deposit';
  }
  return 'full';
}

// The pilgrims count is derived from the travelers the request carries, not
// from the count it claims: only the person types configured with a room
// place become pilgrims. The claimed count is a fallback for callers that
// send no travelers at all (CSV imports).
function resolvePilgrimsCount(
  params: BookingPricingParams,
  personTypes: PersonTypeConfig[],
): number {
  if (params.travelers && Object.keys(params.travelers).length > 0) {
    return countRoomPersons(params.travelers, personTypes);
  }
  return params.pilgrims_count ?? 0;
}

function resolveValidPilgrimsCount(
  params: BookingPricingParams,
  personTypes: PersonTypeConfig[],
): number {
  const count = resolvePilgrimsCount(params, personTypes);
  validatePilgrimsCount(count);
  return count;
}

function validatePilgrimsCount(count: number): void {
  if (!count || count <= 0) {
    throw new BookingRefusalError('PILGRIMS_REQUIRED');
  }
}

// Every booked room place must be claimed by a traveler, and every traveler
// that needs a place must have one — the RPC fills beds on that assumption.
function validateBookedPlaces(input: {
  travelers: Record<string, number> | undefined;
  personTypes: PersonTypeConfig[];
  rooms: EnrichedRoomSelection[];
}): void {
  if (!input.travelers || Object.keys(input.travelers).length === 0) {
    return;
  }
  const neededPlaces = countBookedPlaces(input.travelers, input.personTypes);
  const selectedPlaces = input.rooms.reduce((total, room) => total + room.quantity, 0);
  if (neededPlaces !== selectedPlaces) {
    throw new BookingValidationError({
      key: 'public.apiMessages.placesMismatch',
      values: { selected: selectedPlaces, needed: neededPlaces },
    });
  }
}

async function fetchRoomTypeCounts(
  roomSelection: CreateBookingParams['room_selection'],
): Promise<Map<string, RoomTypeCount>> {
  const ids = roomSelection.map((room) => room.room_type_count_id).filter(Boolean);
  if (ids.length === 0) {
    throw new BookingValidationError({ key: 'public.apiMessages.chooseRoom' });
  }

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('room_type_counts')
    .select(
      'id, room_type, price_per_person, is_bookable, count, price_label, trip_accommodations(*)',
    )
    .in('id', ids);

  if (error) {
    throw new BookingRpcError(`Failed to fetch room type counts: ${error.message}`);
  }
  if (!data || data.length === 0) {
    throw new BookingRefusalError('ROOM_NOT_BOOKABLE');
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

interface RawExtraConfig {
  code?: string;
  id?: string;
  name?: string;
  description?: string;
  price_type?: string;
  unit_price?: number;
  price_per_person?: number;
  max_quantity?: number;
  is_default_selected?: boolean;
  is_active?: boolean;
  category?: string | null;
  max_per_person?: number | null;
  trip_accommodation_id?: string | null;
}

/** Card #802: only a hotel upgrade carries a hotel. */
function upgradeHotelOf(extra: RawExtraConfig): { upgrade_hotel_id?: string } {
  return isUpgradeExtra(extra) && extra.trip_accommodation_id
    ? { upgrade_hotel_id: extra.trip_accommodation_id }
    : {};
}

/** The extra as it is priced; `code` is what the database gets. */
function toExtraConfig(extra: RawExtraConfig, code: string): ExtraConfig {
  return {
    code,
    name: extra.name || '',
    description: extra.description || '',
    price_type: extra.price_type || 'per_person',
    unit_price: resolveExtraUnitPrice(extra),
    max_quantity: extra.max_quantity || 0,
    is_default_selected: extra.is_default_selected || false,
    is_active: true,
    max_per_person: resolveMaxPerPerson(extra),
    ...upgradeHotelOf(extra),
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
      throw new BookingRefusalError('ROOM_NOT_BOOKABLE');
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
    // The site API sends only the room id; the RPC copies this label to each traveler's room.
    room_type_label: room.room_type_label || roomTypeCount.room_type,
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
  extrasConfig: RawExtraConfig[];
}): EnrichedExtraSelection[] | null {
  if (!input.extrasSelection?.length) {
    return null;
  }
  return input.extrasSelection.map((extra) => enrichSingleExtra(extra, input.extrasConfig));
}

function enrichSingleExtra(
  extra: RawExtraSelection,
  extrasConfig: RawExtraConfig[],
): EnrichedExtraSelection {
  const config = findExtraConfig(extra, extrasConfig);
  validateExtraUnitPrice(config);
  return buildEnrichedExtra(extra.quantity, config);
}

const UNAVAILABLE_EXTRA_MESSAGE: LocalizedMessage = { key: 'public.apiMessages.extraUnavailable' };

/** An extra without a code or a name, or an upgrade without its hotel, is not on sale. */
function isOnSale(extra: RawExtraConfig): boolean {
  return Boolean(extra.code || extra.name) && isBookableExtra(extra);
}

function findExtraConfig(extra: RawExtraSelection, extrasConfig: RawExtraConfig[]): ExtraConfig {
  const resolution = resolveExtraLine(extra, extrasConfig);
  if ('refusal' in resolution && resolution.refusal === 'mismatch') {
    throw new BookingRefusalError('EXTRA_LINE_MISMATCH');
  }
  if ('refusal' in resolution || !isOnSale(resolution.extra)) {
    console.warn('[booking/create] unavailable extra', {
      lookupKey: extra.extra_code || extra.name || extra.code,
    });
    throw new BookingValidationError(UNAVAILABLE_EXTRA_MESSAGE);
  }
  return toExtraConfig(resolution.extra, resolution.code);
}

function validateExtraUnitPrice(config: ExtraConfig): void {
  if (config.unit_price === null || config.unit_price === undefined) {
    console.warn('[booking/create] extra without a unit price', { code: config.code });
    throw new BookingValidationError(UNAVAILABLE_EXTRA_MESSAGE);
  }
}

// The database gets the resolved extra's own code, never the visitor's value.
function buildEnrichedExtra(quantity: number, config: ExtraConfig): EnrichedExtraSelection {
  const totalPrice = calculateExtraTotalPrice({
    unitPrice: config.unit_price,
    priceType: config.price_type,
    quantity,
  });

  return {
    extra_code: config.code,
    name: config.name,
    unit_price: config.unit_price,
    price_type: config.price_type,
    quantity,
    total_price: totalPrice,
    max_per_person: config.max_per_person,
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
    throw new BookingRpcError('Room selection enrichment failed: missing unit_price_per_person');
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
    throw new BookingRpcError(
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

// Amounts are recomputed from the database prices; the request's own
// calculated_amounts are only compared against them (see
// warnOnClientAmountDrift) and never stored.
function recomputeAmounts(input: {
  rooms: EnrichedRoomSelection[];
  extras: EnrichedExtraSelection[] | null;
  travelers: Record<string, number>;
  personTypes: PersonTypeConfig[];
  deposit: DepositSettings;
}): BookingPriceResult {
  return calculateBookingPrice({
    roomLines: input.rooms.map((room) => ({
      quantity: room.quantity,
      pricePerPerson: room.unit_price_per_person,
    })),
    extraLines: (input.extras ?? []).map((extra) => ({
      quantity: extra.quantity,
      unitPrice: extra.unit_price,
      priceType: extra.price_type === 'per_booking' ? 'per_booking' : 'per_person',
    })),
    travelers: input.travelers,
    personTypes: input.personTypes,
    // Deliberately 0: rpc_create_booking_with_pilgrims subtracts
    // p_discount_amount from the amounts it is given and rescales the deposit
    // by the same ratio, so netting the promo here would apply it twice.
    promoDiscount: 0,
    depositEnabled: input.deposit.enabled,
    depositPercentage: input.deposit.percentage,
  });
}

interface RpcCalculatedAmounts {
  total_amount: number;
  rooms_amount: number;
  extras_amount: number;
  persons_amount: number;
  persons_discount_amount: number;
  deposit_amount: number | null;
}

// Mirrors the client contract: a deposit is only carried on the booking when
// the customer chose to pay one (the RPC nulls it for a full payment).
function buildRpcCalculatedAmounts(
  priced: BookingPriceResult,
  paymentMethod: string,
): RpcCalculatedAmounts {
  return {
    total_amount: priced.totalAmount,
    rooms_amount: priced.roomsAmount,
    extras_amount: priced.extrasAmount,
    persons_amount: priced.personsAmount,
    persons_discount_amount: priced.personsDiscountAmount,
    deposit_amount: paymentMethod === 'deposit' ? priced.depositAmount : null,
  };
}

const AMOUNT_TOLERANCE = 0.01;

function toAmount(value: unknown): number {
  return typeof value === 'number' ? value : 0;
}

function collectAmountMismatches(
  client: Record<string, unknown>,
  server: Record<string, number>,
): string[] {
  return Object.keys(server).filter(
    (key) => Math.abs(toAmount(client[key]) - server[key]) > AMOUNT_TOLERANCE,
  );
}

// A mismatch means the browser priced the booking differently than the
// database does — a stale page, a changed price, or a tampered payload. The
// server amounts win; the warning is the audit trail.
function warnOnClientAmountDrift(clientAmounts: unknown, priced: BookingPriceResult): void {
  const server = {
    total_amount: priced.totalAmount,
    rooms_amount: priced.roomsAmount,
    extras_amount: priced.extrasAmount,
    persons_amount: priced.personsAmount,
    persons_discount_amount: priced.personsDiscountAmount,
    deposit_amount: priced.depositAmount,
  };
  const client = (clientAmounts ?? {}) as Record<string, unknown>;
  const mismatched = collectAmountMismatches(client, server);
  if (mismatched.length > 0) {
    console.warn('[booking/create] client amounts differ from the server recompute', {
      mismatched,
      client,
      server,
    });
  }
}

interface CallCreateRpcInput {
  params: CreateBookingParams;
  tripCode: string;
  mainBooker: TransformedMainBooker;
  enrichedRooms: EnrichedRoomSelection[];
  enrichedExtras: EnrichedExtraSelection[] | null;
  normalizedPaymentMethod: string;
  pilgrimsCount: number;
  priced: BookingPriceResult;
  discount: AppliedBookingDiscount | null;
  idempotencyKey: string | null;
}

// Card #297 (#437, contract §C.3): the RPC gets the stored code's text (looked
// up server-side) and prices it itself through fn_apply_discount_code; no
// discount amount is ever passed, so p_discount_amount keeps its default.
function buildRpcDiscountArgs(discount: AppliedBookingDiscount | null) {
  return { p_discount_code: discount?.code ?? null };
}

// UC-CHAOS-003: rpc_create_public_booking books through
// rpc_create_booking_with_pilgrims and stores the idempotency key. It has no
// room capacity limit: people can always book.
async function callCreateBookingRpc(input: CallCreateRpcInput): Promise<RpcBookingResult> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.rpc('rpc_create_public_booking', {
    p_organization_id: input.params.organization_id,
    p_trip_id: input.params.trip_id,
    p_trip_code: input.tripCode,
    p_main_booker: input.mainBooker,
    p_room_selection: input.enrichedRooms,
    p_pilgrims_count: input.pilgrimsCount,
    p_payment_method: input.normalizedPaymentMethod,
    p_calculated_amounts: buildRpcCalculatedAmounts(input.priced, input.normalizedPaymentMethod),
    p_extras_selection: input.enrichedExtras || null,
    p_payment_provider: input.params.payment_provider || null,
    p_travelers: input.params.travelers || null,
    ...buildRpcDiscountArgs(input.discount),
    p_idempotency_key: input.idempotencyKey,
  });

  if (error) {
    throw toCreateRpcError(error.message, input);
  }
  if (!data || data.length === 0) {
    throw new BookingRpcError('Booking creation returned no result');
  }
  return data[0] as RpcBookingResult;
}

async function findReplayedBooking(
  params: CreateBookingParams,
  idempotencyKey: string | null,
): Promise<RpcBookingResult | null> {
  if (!idempotencyKey) {
    return null;
  }
  const { data, error } = await getSupabaseAdmin().rpc('booking_create_replay', {
    p_organization_id: params.organization_id,
    p_trip_id: params.trip_id,
    p_idempotency_key: idempotencyKey,
  });
  if (error) {
    throw new BookingRpcError(`Booking replay lookup failed: ${error.message}`);
  }
  return ((data as RpcBookingResult[] | null) ?? [])[0] ?? null;
}

function toCreateRpcError(message: string, input: CallCreateRpcInput): Error {
  const refusal = refusalFromRpcMessage(message, {
    undiscountedTotalCents: serverTotalCents(input.priced, 0),
    discountCode: input.discount?.code ?? null,
  });
  return refusal ?? new BookingRpcError(message || 'Failed to create booking');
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
  await raiseOrgAlert(supabase, {
    organizationId: input.organizationId,
    tripId: input.tripId,
    bookingId: input.bookingId,
    category: 'financial',
    urgency: 'medium',
    title: 'Contante boeking verificatie',
    message: `Nieuwe boeking #${input.bookingNumber} geplaatst met 'Contant betalen'. Verifieer betaling.`,
    actionLink: `/dashboard/organisator/boekingen/${input.bookingId}`,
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
