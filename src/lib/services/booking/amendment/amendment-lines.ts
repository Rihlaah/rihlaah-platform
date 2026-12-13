import { priceRuleFor } from '@/lib/services/booking/pricing';

import { chunksAmount } from './amendment-extra-holdings';
import { roundMoney } from './amendment-money';

import type { PricingContext } from './amendment-context';
import type {
  AmendmentLine,
  AmendmentPerson,
  ExtraHolding,
  PersonRoom,
  PriceSource,
} from './amendment-types';
import type { PersonTypeConfig } from '@/lib/types/person-type';

const LABEL_SEPARATOR = ' — ';
const RULE_SIGN = { fixed: 1, discount: -1 } as const;

function roomAmount(room: PersonRoom | null, places: number): number | null {
  return room ? roundMoney(room.unitPrice * places) : null;
}

function roomLine(person: AmendmentPerson, removed: boolean): AmendmentLine | null {
  const room = removed ? null : person.room;
  if (!person.oldRoom && !room) {
    return null;
  }
  const labelRoom = room ?? person.oldRoom;
  return {
    label: `${person.name}${LABEL_SEPARATOR}${labelRoom?.roomTypeLabel ?? ''}`,
    old: roomAmount(person.oldRoom, person.roomPlaces),
    new: roomAmount(room, person.roomPlaces),
    price_source: room?.source ?? 'booking',
  };
}

function ruleAmount(config: PersonTypeConfig[], typeName: string): number | null {
  const rule = priceRuleFor(config, typeName);
  return rule.kind === 'none' ? null : RULE_SIGN[rule.kind] * rule.amount;
}

function personTypeLine(
  person: AmendmentPerson,
  removed: boolean,
  context: PricingContext,
): AmendmentLine | null {
  const isNew = person.bookingPilgrimId === null;
  const oldAmount = isNew ? null : ruleAmount(context.booking.personTypes, person.personTypeName);
  const config = person.bookingPersonTypes
    ? context.booking.personTypes
    : context.offer.personTypes;
  const newAmount = removed ? null : ruleAmount(config, person.personTypeName);
  if (oldAmount === null && newAmount === null) {
    return null;
  }
  return {
    label: `${person.name}${LABEL_SEPARATOR}${person.personTypeName}`,
    old: oldAmount,
    new: newAmount,
    price_source: person.bookingPersonTypes ? 'booking' : 'current',
  };
}

function holdingSource(holding: ExtraHolding | undefined): PriceSource {
  return holding?.chunks.some((chunk) => chunk.source === 'current') ? 'current' : 'booking';
}

function extrasLineLabel(holding: ExtraHolding, names: Map<string, string>): string {
  const owner = holding.ownerKey ? names.get(holding.ownerKey) : null;
  return owner ? `${owner}${LABEL_SEPARATOR}${holding.name}` : holding.name;
}

function holdingAmount(holding: ExtraHolding | undefined): number | null {
  return holding ? chunksAmount(holding.chunks, holding.priceType) : null;
}

function extrasLines(
  before: ExtraHolding[],
  after: ExtraHolding[],
  names: Map<string, string>,
): AmendmentLine[] {
  const keyOf = (holding: ExtraHolding) => `${holding.ownerKey ?? ''}|${holding.extraCode}`;
  const keys = [...new Set([...before, ...after].map(keyOf))];
  return keys.map((key) => {
    const old = before.find((holding) => keyOf(holding) === key);
    const current = after.find((holding) => keyOf(holding) === key);
    return {
      label: extrasLineLabel((current ?? old) as ExtraHolding, names),
      old: holdingAmount(old),
      new: holdingAmount(current),
      price_source: holdingSource(current),
    };
  });
}

/**
 * Preview lines (old → new per person and per extra): rooms, person-type
 * rules, then extras; removed persons show their old amount and new null.
 */
export function buildPreviewLines(input: {
  context: PricingContext;
  persons: AmendmentPerson[];
  removed: AmendmentPerson[];
  holdings: { before: ExtraHolding[]; after: ExtraHolding[] };
}): AmendmentLine[] {
  const everyone = [
    ...input.persons.map((person) => ({ person, removed: false })),
    ...input.removed.map((person) => ({ person, removed: true })),
  ];
  const names = new Map(everyone.map(({ person }) => [person.key, person.name] as const));
  const rooms = everyone.map(({ person, removed }) => roomLine(person, removed));
  const types = everyone.map(({ person, removed }) =>
    personTypeLine(person, removed, input.context),
  );
  return [
    ...rooms.filter((line): line is AmendmentLine => line !== null),
    ...types.filter((line): line is AmendmentLine => line !== null),
    ...extrasLines(input.holdings.before, input.holdings.after, names),
  ];
}
