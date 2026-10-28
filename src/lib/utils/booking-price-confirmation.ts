// Card #297 (#447/#478, DECISIONS §B): booking create refuses a removed or
// used-up discount code (DISCOUNT_*) and a total that changed since the page
// showed it (PRICE_CHANGED), answering the server total as new_total_cents.
// The booking page then shows the new total and books only after the pilgrim
// clicks "Bevestigen en betalen"; that click sends the confirmed total.

export const CONFIRM_AND_PAY_LABEL = 'Bevestigen en betalen';

const CENTS_PER_EURO = 100;
const DISCOUNT_REFUSAL_CODES = ['DISCOUNT_INVALID', 'DISCOUNT_EXPIRED', 'DISCOUNT_EXHAUSTED'];
const PRICE_CHANGED_CODE = 'PRICE_CHANGED';
const CREATE_FAILED_MESSAGE = 'Fout bij aanmaken van boeking';

/** A refused booking create: the Dutch `error` plus the code and the server total. */
export class BookingCreateRefusal extends Error {
  readonly code: string | null;
  readonly newTotalCents: number | null;
  readonly discountCode: string | null;

  constructor(input: {
    message: string;
    code: string | null;
    newTotalCents: number | null;
    discountCode: string | null;
  }) {
    super(input.message);
    this.name = 'BookingCreateRefusal';
    this.code = input.code;
    this.newTotalCents = input.newTotalCents;
    this.discountCode = input.discountCode;
  }
}

export interface PriceConfirmation {
  message: string;
  confirmedTotalCents: number;
  // The page total the confirmation was given for; a later change of the
  // selection makes the confirmation stale (see expectedTotalCentsFor).
  displayedTotalCents: number;
  removesDiscount: boolean;
}

function stringOrNull(value: unknown): string | null {
  return typeof value === 'string' && value ? value : null;
}

function numberOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export async function readBookingCreateRefusal(response: Response): Promise<BookingCreateRefusal> {
  const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  return new BookingCreateRefusal({
    message: stringOrNull(body.error) ?? CREATE_FAILED_MESSAGE,
    code: stringOrNull(body.code),
    newTotalCents: numberOrNull(body.new_total_cents),
    discountCode: stringOrNull(body.discount_code),
  });
}

export function toTotalCents(totalAmount: number, discountAmount: number): number {
  return Math.max(0, Math.round((totalAmount - discountAmount) * CENTS_PER_EURO));
}

export function formatEuroCents(cents: number): string {
  return new Intl.NumberFormat('nl-NL', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / CENTS_PER_EURO);
}

function confirmationMessage(refusal: BookingCreateRefusal, totalCents: number): string {
  const total = formatEuroCents(totalCents);
  if (refusal.code === PRICE_CHANGED_CODE) {
    return `De prijs van deze reis is gewijzigd. Het nieuwe totaal is € ${total}. Controleer uw boeking en bevestig opnieuw.`;
  }
  const codeName = refusal.discountCode
    ? `Kortingscode ${refusal.discountCode}`
    : 'De kortingscode';
  return `${codeName} is niet meer geldig. Het nieuwe totaal is € ${total}.`;
}

type ConfirmableRefusal = BookingCreateRefusal & { newTotalCents: number };

function isConfirmableRefusal(error: unknown): error is ConfirmableRefusal {
  if (!(error instanceof BookingCreateRefusal) || error.newTotalCents === null) {
    return false;
  }
  return error.code === PRICE_CHANGED_CODE || DISCOUNT_REFUSAL_CODES.includes(error.code ?? '');
}

/**
 * The confirmation the page asks for after a DISCOUNT_* or PRICE_CHANGED
 * refusal, or null for any other error. `pageTotals` are the page's own
 * totals in cents with and without the applied promo code.
 */
export function priceConfirmationFor(
  error: unknown,
  pageTotals: { withDiscountCents: number; withoutDiscountCents: number },
): PriceConfirmation | null {
  if (!isConfirmableRefusal(error)) {
    return null;
  }
  const removesDiscount = error.code !== PRICE_CHANGED_CODE;
  return {
    message: confirmationMessage(error, error.newTotalCents),
    confirmedTotalCents: error.newTotalCents,
    displayedTotalCents: removesDiscount
      ? pageTotals.withoutDiscountCents
      : pageTotals.withDiscountCents,
    removesDiscount,
  };
}

/** The total the create request carries: the confirmed one while it still applies. */
export function expectedTotalCentsFor(
  confirmation: PriceConfirmation | null,
  displayedTotalCents: number,
): number {
  if (confirmation && confirmation.displayedTotalCents === displayedTotalCents) {
    return confirmation.confirmedTotalCents;
  }
  return displayedTotalCents;
}
