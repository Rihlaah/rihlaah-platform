import { upgradeOffersOf } from '@/lib/booking-amendment/upgrade-rules';

import { newPersonKey, personKeyOf, type PricingContext } from './amendment-context';
import { bookedExtraHoldings, compactChunks, holdingQuantity } from './amendment-extra-holdings';

import type { AmendmentExtrasChange } from './amendment-request.schema';
import type {
  AmendmentIssue,
  AmendmentPerson,
  ExtraHolding,
  ExtraOffer,
  PriceChunk,
} from './amendment-types';

export interface ExtrasResult {
  /** What the booking holds before the change. */
  oldHoldings: ExtraHolding[];
  /** What the booking holds after the change. */
  holdings: ExtraHolding[];
  warnings: AmendmentIssue[];
  errors: AmendmentIssue[];
}

interface ExtrasState {
  holdings: ExtraHolding[];
  warnings: AmendmentIssue[];
  errors: AmendmentIssue[];
}

function cloneHolding(holding: ExtraHolding): ExtraHolding {
  return { ...holding, chunks: holding.chunks.map((chunk) => ({ ...chunk })) };
}

function holdingKey(ownerKey: string | null, code: string): string {
  return `${ownerKey ?? ''}|${code}`;
}

function mergeHoldings(holdings: ExtraHolding[]): ExtraHolding[] {
  const merged = new Map<string, ExtraHolding>();
  for (const holding of holdings) {
    const key = holdingKey(holding.ownerKey, holding.extraCode);
    const existing = merged.get(key);
    merged.set(
      key,
      existing ? { ...existing, chunks: [...existing.chunks, ...holding.chunks] } : holding,
    );
  }
  return [...merged.values()].map((holding) => ({
    ...holding,
    chunks: compactChunks(holding.chunks),
  }));
}

function reassignTarget(ref: string | null | undefined, persons: AmendmentPerson[]) {
  if (!ref) {
    return null;
  }
  const keys = [ref, newPersonKey(ref)];
  return persons.find((person) => keys.includes(person.key))?.key ?? null;
}

function removedExtrasWarning(person: AmendmentPerson, held: ExtraHolding[]): AmendmentIssue {
  return {
    code: 'EXTRAS_OF_REMOVED_PERSON',
    person: person.name,
    extras: held.map((holding) => ({ name: holding.name, quantity: holdingQuantity(holding) })),
  };
}

/** Card #812: the hotel upgrades of the booking's trip and of the trip it moves to. */
function upgradeCodesOf(context: PricingContext): Set<string> {
  const offers = [...context.currentTrip.extras, ...context.offer.extras];
  return new Set(upgradeOffersOf(offers).map((offer) => offer.code));
}

/**
 * What a removed person's extras become: they go to `target`, except a hotel upgrade, which
 * belongs to the whole booking and lapses with the person (card #812).
 */
function afterRemoval(
  holdings: ExtraHolding[],
  removed: AmendmentPerson,
  move: { target: string | null; upgrades: Set<string> },
): ExtraHolding[] {
  return holdings.flatMap((holding) => {
    if (holding.ownerKey !== removed.key) {
      return [holding];
    }
    const moves = move.target && !move.upgrades.has(holding.extraCode);
    return moves ? [{ ...holding, ownerKey: move.target }] : [];
  });
}

function handleRemovedPerson(
  state: ExtrasState,
  removed: AmendmentPerson,
  context: PricingContext & { persons: AmendmentPerson[] },
): void {
  const held = state.holdings.filter((holding) => holding.ownerKey === removed.key);
  if (held.length === 0) {
    return;
  }
  state.warnings.push(removedExtrasWarning(removed, held));
  const item = context.request.remove.find((entry) => entry.booking_pilgrim_id === removed.key);
  const target =
    item?.extras === 'reassign' ? reassignTarget(item.reassign_to, context.persons) : null;
  if (item?.extras === 'reassign' && !target) {
    state.errors.push({ code: 'PERSON_NOT_IN_BOOKING', person: removed.name });
  }
  state.holdings = afterRemoval(state.holdings, removed, {
    target,
    upgrades: upgradeCodesOf(context),
  });
}

function trimChunks(chunks: PriceChunk[], quantity: number): PriceChunk[] {
  let excess = chunks.reduce((total, chunk) => total + chunk.quantity, 0) - quantity;
  const trimmed = chunks.map((chunk) => ({ ...chunk }));
  for (let index = trimmed.length - 1; index >= 0 && excess > 0; index -= 1) {
    const used = Math.min(trimmed[index].quantity, excess);
    trimmed[index].quantity -= used;
    excess -= used;
  }
  return compactChunks(trimmed);
}

// A code the booking already holds keeps what the booking recorded (nothing on
// an older booking); a new code takes the maximum of the trip today.
function maximumFor(context: PricingContext, code: string, offer: ExtraOffer | undefined) {
  const lines = context.booking.extrasSelection.filter((line) => line.extra_code === code);
  if (lines.length === 0) {
    return offer?.max_per_person;
  }
  return lines.find((line) => line.max_per_person !== undefined)?.max_per_person;
}

function newHolding(ownerKey: string | null, code: string, context: PricingContext) {
  const offer = context.offer.extras.find((extra) => extra.code === code);
  return {
    ownerKey,
    extraCode: code,
    name: offer?.name || code,
    priceType: offer?.price_type || 'per_person',
    maxPerPerson: maximumFor(context, code, offer),
    chunks: [],
  };
}

function setQuantity(state: ExtrasState, change: AmendmentExtrasChange, context: PricingContext) {
  const ownerKey = personKeyOf(change);
  const offer = context.offer.extras.find((extra) => extra.code === change.extra_code);
  const existing = state.holdings.find(
    (holding) => holding.ownerKey === ownerKey && holding.extraCode === change.extra_code,
  );
  const holding = existing ?? newHolding(ownerKey, change.extra_code, context);
  const held = holdingQuantity(holding);
  if (change.quantity > held && !offer) {
    state.errors.push({ code: 'EXTRA_NOT_AVAILABLE', extras: [holding.name] });
    return;
  }
  const chunks =
    offer && change.quantity > held
      ? [...holding.chunks, currentChunk(change.quantity - held, offer)]
      : trimChunks(holding.chunks, change.quantity);
  state.holdings = [...state.holdings.filter((item) => item !== holding), { ...holding, chunks }];
}

function currentChunk(quantity: number, offer: ExtraOffer): PriceChunk {
  return { quantity, unitPrice: offer.unit_price, source: 'current' };
}

function applyQuantityChanges(
  state: ExtrasState,
  context: PricingContext & { persons: AmendmentPerson[] },
): void {
  const personKeys = new Set(context.persons.map((person) => person.key));
  for (const change of context.request.extras_changes) {
    const ownerKey = personKeyOf(change);
    if (ownerKey !== null && !personKeys.has(ownerKey)) {
      state.errors.push({ code: 'PERSON_NOT_IN_BOOKING' });
      continue;
    }
    setQuantity(state, change, context);
  }
}

function repriceForTrip(state: ExtrasState, offers: ExtraOffer[]): void {
  const dropped = new Set<string>();
  state.holdings = state.holdings.flatMap((holding) => {
    const offer = offers.find((extra) => extra.code === holding.extraCode);
    if (!offer) {
      dropped.add(holding.name);
      return [];
    }
    const quantity = holdingQuantity(holding);
    const chunk = { quantity, unitPrice: offer.unit_price, source: 'current' as const };
    return [
      {
        ...holding,
        name: offer.name || holding.name,
        priceType: offer.price_type,
        maxPerPerson: offer.max_per_person,
        chunks: [chunk],
      },
    ];
  });
  if (dropped.size > 0) {
    state.warnings.push({ code: 'EXTRAS_NOT_IN_NEW_TRIP', extras: [...dropped] });
  }
}

function exceedsPersonsWarning(holdings: ExtraHolding[], personCount: number): AmendmentIssue[] {
  const totals = new Map<string, number>();
  for (const holding of holdings.filter((item) => item.priceType === 'per_person')) {
    totals.set(holding.extraCode, (totals.get(holding.extraCode) ?? 0) + holdingQuantity(holding));
  }
  const exceeds = [...totals.values()].some((total) => total > personCount);
  return exceeds ? [{ code: 'EXTRAS_EXCEED_PERSONS' }] : [];
}

// Card #795: an extra with a maximum of 1 goes to a person once, and at most
// once per person of the booking. Extras without a recorded maximum are free.
function maxPerPersonErrors(holdings: ExtraHolding[], personCount: number): AmendmentIssue[] {
  const limited = holdings.filter((holding) => holding.maxPerPerson === 1);
  const totals = new Map<string, { name: string; quantity: number }>();
  for (const holding of limited) {
    const quantity = (totals.get(holding.extraCode)?.quantity ?? 0) + holdingQuantity(holding);
    totals.set(holding.extraCode, { name: holding.name, quantity });
  }
  const twice = limited.filter(
    (holding) => holding.ownerKey !== null && holdingQuantity(holding) > 1,
  );
  const tooMany = [...totals.values()].filter((total) => total.quantity > personCount);
  return [
    ...(twice.length > 0
      ? [{ code: 'EXTRA_MAX_PER_PERSON', extras: twice.map((holding) => holding.name) }]
      : []),
    ...(tooMany.length > 0
      ? [{ code: 'EXTRA_QUANTITY_EXCEEDED', extras: tooMany.map((total) => total.name) }]
      : []),
  ];
}

/**
 * Step 2c/3 (extras): existing quantities keep their booking price, extra
 * quantity gets the current price, a removed person's extras go away at that
 * person's price (or move to `reassign_to`), and on a trip change everything
 * is priced at the new trip and codes it does not offer are dropped.
 */
export function applyExtrasChanges(
  context: PricingContext,
  people: { persons: AmendmentPerson[]; removed: AmendmentPerson[] },
): ExtrasResult {
  const oldHoldings = bookedExtraHoldings(context.booking);
  const state: ExtrasState = { holdings: oldHoldings.map(cloneHolding), warnings: [], errors: [] };
  const scoped = { ...context, persons: people.persons };
  people.removed.forEach((person) => handleRemovedPerson(state, person, scoped));
  state.holdings = mergeHoldings(state.holdings);
  applyQuantityChanges(state, scoped);
  if (context.tripChanged) {
    repriceForTrip(state, context.offer.extras);
  }
  const holdings = mergeHoldings(state.holdings).filter((holding) => holdingQuantity(holding) > 0);
  return {
    oldHoldings,
    holdings,
    warnings: [...state.warnings, ...exceedsPersonsWarning(holdings, people.persons.length)],
    errors: [...state.errors, ...maxPerPersonErrors(holdings, people.persons.length)],
  };
}
