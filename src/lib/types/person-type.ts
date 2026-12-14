/**
 * Shared person-type model (Card #240, slice P1).
 *
 * Person types are configured per organization (`organization_booking_settings
 * .persons_config`) with an optional per-trip override
 * (`trip_booking_settings.persons_config_override`). Both columns store the
 * same JSON item shape described by `PersonTypeConfigInput` below; this
 * module normalizes, validates, resolves and sorts that shape so every
 * booking-flow surface reads one definition instead of the eight duplicate
 * `PersonConfig` interfaces this card removes (see
 * `docs/tickets/CARD_240_PERSON_TYPE_PRICING_PLAN.md` §3.2).
 *
 * `DEFAULT_PERSON_TYPES` mirrors the backend SQL function
 * `default_persons_config()` so a booking with no organization config at all
 * prices exactly like today (Volwassenen/Kinderen/Baby's, all `none`).
 */

import { dutchText } from '@/lib/i18n/dutch-text';

import type { PersonTypeCategory } from '@/lib/booking-settings/booking-categories';

// Card #703: the Dutch validation messages and price-rule labels come from the
// nl catalog; the person-type editor shows them in the reader's language.
const messageText = dutchText('trips.personTypeMessages');
const priceKindText = dutchText('trips.categories.priceKind');

export type PriceRuleKind = 'none' | 'fixed' | 'discount';

export interface PriceRuleNone {
  kind: 'none';
}

export interface PriceRuleFixed {
  kind: 'fixed';
  amount: number;
}

export interface PriceRuleDiscount {
  kind: 'discount';
  amount: number;
}

/**
 * `none` — pays via the assigned room's per-person price (today's default).
 * `fixed` — pays a flat `amount`, takes no room place.
 * `discount` — takes a room place at the room price, minus `amount`.
 */
export type PriceRule = PriceRuleNone | PriceRuleFixed | PriceRuleDiscount;

export interface PriceRuleKindDefinition {
  label: string;
  requiresAmount: boolean;
}

/**
 * Registry of every known price-rule kind. Adding a new kind means adding
 * one entry here, one branch in `validatePersonType`, and one branch in the
 * pricing engine (`person-amounts.ts` / `person-type-lines.ts`) — nowhere
 * else.
 */
export const PRICE_RULE_KINDS: Record<PriceRuleKind, PriceRuleKindDefinition> = {
  none: { label: priceKindText('none'), requiresAmount: false },
  fixed: { label: priceKindText('fixed'), requiresAmount: true },
  discount: { label: priceKindText('discount'), requiresAmount: true },
};

/**
 * Raw JSON item as stored in `persons_config` / `persons_config_override`.
 * The three new fields are optional so legacy rows (backfilled by the
 * backend migration, or not yet backfilled in a stale local fixture) parse
 * without throwing; `normalizePersonType` fills in the defaults.
 */
export interface PersonTypeConfigInput {
  id?: string;
  name?: string;
  description?: string;
  active?: boolean;
  sortOrder?: number;
  order?: number;
  price_rule?: PriceRule;
  room_places?: number;
  label_singular?: string;
  /** Card #621/#622: required on save; legacy items may lack it. */
  category?: PersonTypeCategory | null;
  min_age?: number | null;
  /** null / undefined = no maximum. */
  max_age?: number | null;
}

/** Normalized person type: `price_rule` and `room_places` always present. */
export interface PersonTypeConfig {
  id?: string;
  name: string;
  description?: string;
  active: boolean;
  sortOrder?: number;
  order?: number;
  price_rule: PriceRule;
  room_places: number;
  label_singular?: string;
  category?: PersonTypeCategory | null;
  min_age?: number | null;
  max_age?: number | null;
}

export const DEFAULT_PERSON_TYPES: PersonTypeConfig[] = [
  {
    name: 'Volwassenen',
    description: 'Vanaf 12 jaar',
    active: true,
    sortOrder: 1,
    price_rule: { kind: 'none' },
    room_places: 1,
    label_singular: 'Volwassene',
    category: 'adult',
    min_age: 12,
    max_age: null,
  },
  {
    name: 'Kinderen',
    description: '2 t/m 11 jaar',
    active: true,
    sortOrder: 2,
    price_rule: { kind: 'none' },
    room_places: 1,
    label_singular: 'Kind',
    category: 'child',
    min_age: 2,
    max_age: 11,
  },
  {
    name: "Baby's",
    description: '0 t/m 1 jaar',
    active: true,
    sortOrder: 3,
    price_rule: { kind: 'none' },
    room_places: 0,
    label_singular: 'Baby',
    category: 'infant',
    min_age: 0,
    max_age: 1,
  },
];

function parsePersonsConfigFromJson(value: string): PersonTypeConfigInput[] | null {
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? (parsed as PersonTypeConfigInput[]) : null;
  } catch {
    return null;
  }
}

/**
 * Accepts an already-parsed array, a JSON string containing an array, or
 * anything else (which returns `null`). Replaces the scattered per-component
 * parsers this card removes.
 */
export function parsePersonsConfig(value: unknown): PersonTypeConfigInput[] | null {
  if (Array.isArray(value)) {
    return value as PersonTypeConfigInput[];
  }
  if (typeof value === 'string') {
    return parsePersonsConfigFromJson(value);
  }
  return null;
}

export function normalizePersonType(raw: PersonTypeConfigInput): PersonTypeConfig {
  return {
    id: raw.id,
    name: raw.name ?? '',
    description: raw.description,
    active: raw.active ?? true,
    sortOrder: raw.sortOrder,
    order: raw.order,
    price_rule: raw.price_rule ?? { kind: 'none' },
    room_places: raw.room_places ?? 1,
    label_singular: raw.label_singular,
    category: raw.category,
    min_age: raw.min_age,
    max_age: raw.max_age,
  };
}

function validateName(item: PersonTypeConfigInput): string[] {
  return item.name?.trim() ? [] : [messageText('nameRequired')];
}

function validateKind(kind: PriceRuleKind | undefined): string[] {
  if (kind === undefined) {
    return [];
  }
  return Object.hasOwn(PRICE_RULE_KINDS, kind) ? [] : [messageText('unknownKind', { kind })];
}

function validateAmount(rule: PriceRule | undefined): string[] {
  if (
    !rule ||
    !Object.hasOwn(PRICE_RULE_KINDS, rule.kind) ||
    !PRICE_RULE_KINDS[rule.kind].requiresAmount
  ) {
    return [];
  }
  const amount: unknown = (rule as PriceRuleFixed | PriceRuleDiscount).amount;
  return typeof amount === 'number' && amount >= 0 ? [] : [messageText('amountInvalid')];
}

function validateRoomPlaces(roomPlaces: number | undefined): string[] {
  if (roomPlaces === undefined) {
    return [];
  }
  return Number.isInteger(roomPlaces) && roomPlaces >= 0 ? [] : [messageText('placesInvalid')];
}

function validateRuleRoomPlacesCompatibility(item: PersonTypeConfigInput): string[] {
  const kind = item.price_rule?.kind;
  const roomPlaces = item.room_places ?? 1;
  if (kind === 'fixed' && roomPlaces !== 0) {
    return [messageText('fixedNoPlaces')];
  }
  if (kind === 'discount' && roomPlaces < 1) {
    return [messageText('discountNeedsPlace')];
  }
  return [];
}

/** Dutch validation messages; returns an empty array when the item is valid. */
export function validatePersonType(item: PersonTypeConfigInput): string[] {
  return [
    ...validateName(item),
    ...validateKind(item.price_rule?.kind),
    ...validateAmount(item.price_rule),
    ...validateRoomPlaces(item.room_places),
    ...validateRuleRoomPlacesCompatibility(item),
  ];
}

function sortPersonTypes(items: PersonTypeConfig[]): PersonTypeConfig[] {
  return items
    .map((item, index) => ({ item, key: item.sortOrder ?? item.order ?? index }))
    .sort((left, right) => left.key - right.key)
    .map(({ item }) => item);
}

/**
 * `trip ?? org ?? DEFAULT_PERSON_TYPES` using `??` semantics: a present but
 * empty array is NOT nullish and wins over the next source. Result is
 * normalized and stably sorted by `sortOrder ?? order ?? index`.
 */
export function resolvePersonTypes(tripOverride: unknown, orgDefault: unknown): PersonTypeConfig[] {
  const resolved =
    parsePersonsConfig(tripOverride) ?? parsePersonsConfig(orgDefault) ?? DEFAULT_PERSON_TYPES;
  return sortPersonTypes(resolved.map(normalizePersonType));
}

export function activePersonTypes(personTypes: PersonTypeConfig[]): PersonTypeConfig[] {
  return personTypes.filter((personType) => personType.active);
}
