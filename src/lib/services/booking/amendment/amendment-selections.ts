import {
  calculateBookingPrice,
  computePersonsAmount,
  computePersonsDiscount,
} from '@/lib/services/booking/pricing';

import { roundMoney, toCents } from './amendment-money';

import type { PricingContext } from './amendment-context';
import type {
  AmendmentAmounts,
  AmendmentPerson,
  ExtraHolding,
  ExtrasSelectionLine,
  RoomSelectionLine,
} from './amendment-types';

function extraLineKey(code: string, unitPrice: number): string {
  return `${code}|${toCents(unitPrice)}`;
}

function extraLineTotal(unitPrice: number, quantity: number, priceType: string): number {
  return roundMoney(priceType === 'per_booking' ? unitPrice : unitPrice * quantity);
}

function withTotal(line: ExtrasSelectionLine): ExtrasSelectionLine {
  return { ...line, total_price: extraLineTotal(line.unit_price, line.quantity, line.price_type) };
}

/**
 * Step 5: extras_selection after the change — one line per (extra_code, unit
 * price) as B16 allows, so per-code quantities equal the per-person rows plus
 * the booking-level pool. Lines of the booking keep their order.
 */
export function buildExtrasSelection(
  holdings: ExtraHolding[],
  original: ExtrasSelectionLine[],
): ExtrasSelectionLine[] {
  const lines = new Map<string, ExtrasSelectionLine>();
  for (const line of original) {
    lines.set(extraLineKey(line.extra_code, line.unit_price), { ...line, quantity: 0 });
  }
  for (const holding of holdings) {
    for (const chunk of holding.chunks) {
      const key = extraLineKey(holding.extraCode, chunk.unitPrice);
      const line = lines.get(key) ?? {
        extra_code: holding.extraCode,
        name: holding.name,
        unit_price: chunk.unitPrice,
        price_type: holding.priceType,
        quantity: 0,
        total_price: 0,
      };
      lines.set(key, {
        ...line,
        ...(holding.maxPerPerson !== undefined && { max_per_person: holding.maxPerPerson }),
        quantity: line.quantity + chunk.quantity,
      });
    }
  }
  return [...lines.values()].filter((line) => line.quantity > 0).map(withTotal);
}

/** travelers_selection: number of persons per person-type name. */
export function buildTravelersSelection(persons: AmendmentPerson[]): Record<string, number> {
  return persons.reduce<Record<string, number>>((travelers, person) => {
    travelers[person.personTypeName] = (travelers[person.personTypeName] ?? 0) + 1;
    return travelers;
  }, {});
}

function personsAmounts(persons: AmendmentPerson[], context: PricingContext) {
  const groups = [
    {
      config: context.booking.personTypes,
      members: persons.filter((person) => person.bookingPersonTypes),
    },
    {
      config: context.offer.personTypes,
      members: persons.filter((person) => !person.bookingPersonTypes),
    },
  ];
  return groups.reduce(
    (totals, group) => {
      const travelers = buildTravelersSelection(group.members);
      return {
        amount: totals.amount + computePersonsAmount(travelers, group.config),
        discount: totals.discount + computePersonsDiscount(travelers, group.config),
      };
    },
    { amount: 0, discount: 0 },
  );
}

/**
 * Step 3 totals through the mirrored pricing engine: rooms and extras from the
 * new selections; person-type rules from the booking snapshot for existing
 * persons and from the current (or new trip's) config for the others.
 */
export function computeAmounts(input: {
  persons: AmendmentPerson[];
  roomSelection: RoomSelectionLine[];
  extrasSelection: ExtrasSelectionLine[];
  context: PricingContext;
}): AmendmentAmounts {
  const priced = calculateBookingPrice({
    roomLines: input.roomSelection.map((line) => ({
      quantity: line.quantity,
      pricePerPerson: line.unit_price_per_person,
    })),
    extraLines: input.extrasSelection.map((line) => ({
      quantity: line.quantity,
      unitPrice: line.unit_price,
      priceType: line.price_type === 'per_booking' ? 'per_booking' : 'per_person',
    })),
    travelers: {},
    personTypes: [],
    depositEnabled: false,
    depositPercentage: 0,
  });
  const persons = personsAmounts(input.persons, input.context);
  const grossAmount = priced.roomsAmount + persons.amount + priced.extrasAmount - persons.discount;
  return {
    roomsAmount: roundMoney(priced.roomsAmount),
    personsAmount: roundMoney(persons.amount),
    personsDiscountAmount: roundMoney(persons.discount),
    extrasAmount: roundMoney(priced.extrasAmount),
    grossAmount: roundMoney(grossAmount),
  };
}
