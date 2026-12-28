import { roundMoney, toCents } from './amendment-money';

import type {
  AmendmentBooking,
  ExtraHolding,
  ExtrasSelectionLine,
  PriceChunk,
  PriceSource,
} from './amendment-types';

/** Quantity held, over all price chunks. */
export function holdingQuantity(holding: ExtraHolding): number {
  return holding.chunks.reduce((total, chunk) => total + chunk.quantity, 0);
}

/** Merges chunks with the same price and source; drops empty ones. */
export function compactChunks(chunks: PriceChunk[]): PriceChunk[] {
  const merged = new Map<string, PriceChunk>();
  for (const chunk of chunks.filter((item) => item.quantity > 0)) {
    const key = `${toCents(chunk.unitPrice)}|${chunk.source}`;
    const existing = merged.get(key);
    merged.set(
      key,
      existing ? { ...existing, quantity: existing.quantity + chunk.quantity } : chunk,
    );
  }
  return [...merged.values()];
}

/**
 * The price of one `booking_pilgrim_extras` row: its own `unit_price`, or the
 * extras_selection line of its code when NULL (B16; legacy bookings hold one
 * line per code).
 */
function rowUnitPrice(
  unitPrice: number | null,
  code: string,
  lines: ExtrasSelectionLine[],
): number {
  if (unitPrice !== null && Number.isFinite(unitPrice)) {
    return unitPrice;
  }
  return Number(lines.find((line) => line.extra_code === code)?.unit_price) || 0;
}

function lineMeta(code: string, lines: ExtrasSelectionLine[]) {
  const line = lines.find((item) => item.extra_code === code);
  const recorded = lines.find(
    (item) => item.extra_code === code && item.max_per_person !== undefined,
  );
  return {
    name: line?.name || code,
    priceType: line?.price_type || 'per_person',
    ...(recorded && { maxPerPerson: recorded.max_per_person }),
  };
}

function bookingChunk(quantity: number, unitPrice: number): PriceChunk {
  return { quantity, unitPrice, source: 'booking' as PriceSource };
}

function personHoldings(booking: AmendmentBooking): ExtraHolding[] {
  return booking.personExtras
    .filter((row) => row.quantity > 0)
    .map((row) => ({
      ownerKey: row.booking_pilgrim_id,
      extraCode: row.extra_code,
      ...lineMeta(row.extra_code, booking.extrasSelection),
      chunks: [
        bookingChunk(
          row.quantity,
          rowUnitPrice(row.unit_price, row.extra_code, booking.extrasSelection),
        ),
      ],
    }));
}

function subtractChunk(pool: PriceChunk[], taken: PriceChunk): void {
  let left = taken.quantity;
  const samePriceFirst = [
    ...pool.filter((chunk) => toCents(chunk.unitPrice) === toCents(taken.unitPrice)),
    ...pool.filter((chunk) => toCents(chunk.unitPrice) !== toCents(taken.unitPrice)),
  ];
  for (const chunk of samePriceFirst) {
    const used = Math.min(chunk.quantity, left);
    chunk.quantity -= used;
    left -= used;
  }
}

function poolHolding(code: string, booking: AmendmentBooking, assigned: ExtraHolding[]) {
  const pool = booking.extrasSelection
    .filter((line) => line.extra_code === code)
    .map((line) => bookingChunk(Number(line.quantity) || 0, Number(line.unit_price) || 0));
  for (const holding of assigned.filter((item) => item.extraCode === code)) {
    holding.chunks.forEach((chunk) => subtractChunk(pool, chunk));
  }
  return {
    ownerKey: null,
    extraCode: code,
    ...lineMeta(code, booking.extrasSelection),
    chunks: compactChunks(pool),
  };
}

/**
 * Step 1 (extras): what every person holds today, plus the booking-level pool
 * (booked in extras_selection but not yet assigned to a person).
 */
export function bookedExtraHoldings(booking: AmendmentBooking): ExtraHolding[] {
  const assigned = personHoldings(booking);
  const codes = [...new Set(booking.extrasSelection.map((line) => line.extra_code))];
  const pools = codes
    .map((code) => poolHolding(code, booking, assigned))
    .filter((holding) => holdingQuantity(holding) > 0);
  return [...assigned, ...pools];
}

/** Amount of chunks as the pricing engine charges them (per_booking once). */
export function chunksAmount(chunks: PriceChunk[], priceType: string): number {
  if (priceType === 'per_booking') {
    return chunks.some((chunk) => chunk.quantity > 0) ? (chunks[0]?.unitPrice ?? 0) : 0;
  }
  return roundMoney(chunks.reduce((total, chunk) => total + chunk.quantity * chunk.unitPrice, 0));
}

/**
 * One `booking_pilgrim_extras` row holds one unit price (UNIQUE per person and
 * code). A person holding quantity at two prices gets the weighted average,
 * rounded to cents; the extras_selection lines keep the exact split.
 */
export function blendedUnitPrice(holding: ExtraHolding): number {
  const quantity = holdingQuantity(holding);
  if (quantity === 0) {
    return 0;
  }
  return roundMoney(chunksAmount(holding.chunks, 'per_person') / quantity);
}
