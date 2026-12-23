/**
 * Booking-settings categories (Card #622, backend contract Card #621).
 *
 * Every person type carries a `category` plus `min_age` / `max_age`, and every
 * extra carries a `category`. The codes below are the ones the backend
 * validates (rihlaah-backend `supabase/functions/_shared/booking/
 * booking-categories.ts`); the IATA bounds mirror `IATA_AGE_BOUNDS` in
 * `supabase/functions/_shared/booking/iata-passenger-types.ts`. Keep both in
 * sync: this file is the ONE place on the platform that knows them.
 */

import { dutchText } from '@/lib/i18n/dutch-text';

import type { Translate } from '@/lib/i18n/translate';

// Card #703: the Dutch labels and messages below come from the nl catalog
// (trips.categories); a screen shows them in the reader's language through the
// translator it passes in, or through translateBookingSettingsMessage.
const categoryText = dutchText('trips.categories');

export type PersonTypeCategory = 'adult' | 'child' | 'infant';

export type ExtraCategory =
  | 'baggage'
  | 'dinner'
  | 'excursion'
  | 'transport'
  | 'room'
  | 'baby_cot'
  | 'passport'
  | 'visa'
  | 'insurance'
  | 'assistance'
  | 'hotel_upgrade'
  | 'other';

export interface AgeBounds {
  /** Whole years, inclusive. */
  min_age: number;
  /** Whole years, inclusive; null = no maximum. */
  max_age: number | null;
}

export interface CategoryOption<TCode extends string> {
  value: TCode;
  label: string;
}

export const PERSON_TYPE_CATEGORY_OPTIONS: CategoryOption<PersonTypeCategory>[] = [
  { value: 'adult', label: categoryText('person.adult') },
  { value: 'child', label: categoryText('person.child') },
  { value: 'infant', label: categoryText('person.infant') },
];

export const EXTRA_CATEGORY_OPTIONS: CategoryOption<ExtraCategory>[] = [
  { value: 'baggage', label: categoryText('extra.baggage') },
  { value: 'dinner', label: categoryText('extra.dinner') },
  { value: 'excursion', label: categoryText('extra.excursion') },
  { value: 'transport', label: categoryText('extra.transport') },
  { value: 'room', label: categoryText('extra.room') },
  { value: 'baby_cot', label: categoryText('extra.baby_cot') },
  { value: 'passport', label: categoryText('extra.passport') },
  { value: 'visa', label: categoryText('extra.visa') },
  { value: 'insurance', label: categoryText('extra.insurance') },
  { value: 'assistance', label: categoryText('extra.assistance') },
  { value: 'hotel_upgrade', label: categoryText('extra.hotel_upgrade') },
  { value: 'other', label: categoryText('extra.other') },
];

/** Airline age bounds: baby 0-1, kind 2-11, volwassene vanaf 12. */
export const IATA_AGE_BOUNDS: Readonly<Record<PersonTypeCategory, AgeBounds>> = {
  infant: { min_age: 0, max_age: 1 },
  child: { min_age: 2, max_age: 11 },
  adult: { min_age: 12, max_age: null },
};

export const IATA_DEVIATION_WARNING = categoryText('messages.iataWarning');

export const PERSON_CATEGORY_REQUIRED_MESSAGE = categoryText('messages.personCategoryRequired');
export const EXTRA_CATEGORY_REQUIRED_MESSAGE = categoryText('messages.extraCategoryRequired');
export const MIN_AGE_REQUIRED_MESSAGE = categoryText('messages.minAgeRequired');
export const AGE_NOT_WHOLE_NUMBER_MESSAGE = categoryText('messages.ageNotWhole');
export const MAX_BELOW_MIN_MESSAGE = categoryText('messages.maxBelowMin');

export interface PersonTypeCategoryFields {
  category?: PersonTypeCategory | null;
  min_age?: number | null;
  max_age?: number | null;
}

export interface ExtraCategoryFields {
  category?: ExtraCategory | null;
}

/** Card #795: how many of an extra one person can have; null = unlimited. */
export type ExtraMaxPerPerson = 1 | null;

export interface ExtraLimitFields {
  category?: string | null;
  /** A missing key is legacy and means the category default; null is unlimited. */
  max_per_person?: number | null;
}

export function defaultMaxPerPerson(category: string | null | undefined): ExtraMaxPerPerson {
  return category === 'baggage' || category === 'other' ? null : 1;
}

export const UPGRADE_CATEGORY = 'hotel_upgrade';

/** Card #801: the extra that books an upgrade hotel. */
export function isUpgradeExtra(extra: { category?: string | null }): boolean {
  return extra.category === UPGRADE_CATEGORY;
}

export interface UpgradeExtraFields {
  category?: string | null;
  /** The upgrade hotel of the trip; absent on an organisation template. */
  trip_accommodation_id?: string | null;
}

/** An upgrade extra without a hotel is a template and cannot be booked. */
export function isBookableExtra(extra: UpgradeExtraFields): boolean {
  return !isUpgradeExtra(extra) || Boolean(extra.trip_accommodation_id);
}

/** True when every upgrade extra points to one of the trip's upgrade hotels. */
export function upgradeExtrasHaveHotel(
  extras: UpgradeExtraFields[],
  upgradeHotelIds: string[],
): boolean {
  return extras
    .filter(isUpgradeExtra)
    .every((extra) => upgradeHotelIds.includes(extra.trip_accommodation_id ?? ''));
}

/** A pilgrim sleeps in one hotel, so the maximum of this category cannot be changed. */
export function hasFixedMaxPerPerson(extra: ExtraLimitFields): boolean {
  return isUpgradeExtra(extra);
}

export function resolveMaxPerPerson(extra: ExtraLimitFields): ExtraMaxPerPerson {
  if (hasFixedMaxPerPerson(extra)) {
    return 1;
  }
  if (extra.max_per_person === null) {
    return null;
  }
  return extra.max_per_person === 1 ? 1 : defaultMaxPerPerson(extra.category);
}

/** The most of an extra a booking of `personCount` persons can hold. */
export function maxExtraQuantity(extra: ExtraLimitFields, personCount: number): number {
  const perPerson = resolveMaxPerPerson(extra);
  return perPerson === null ? Number.POSITIVE_INFINITY : perPerson * personCount;
}

/** Choosing a category prefills the maximum; the organiser can change it afterwards. */
export function applyExtraCategory<T extends object>(
  extra: T,
  category: ExtraCategory | undefined,
): T & { category: ExtraCategory | undefined; max_per_person: ExtraMaxPerPerson } {
  return { ...extra, category, max_per_person: defaultMaxPerPerson(category) };
}

/**
 * Save payload: every extra carries max_per_person explicitly (1 or null). The database refuses a
 * hotel upgrade that is not priced per person.
 */
export function withExplicitMaxPerPerson<T extends ExtraLimitFields>(
  extra: T,
): T & { max_per_person: ExtraMaxPerPerson } {
  const perPerson = isUpgradeExtra(extra) && 'price_type' in extra && { price_type: 'per_person' };
  return { ...extra, ...perPerson, max_per_person: resolveMaxPerPerson(extra) };
}

/** The label of an extra's category: Dutch, or in the language of `translate` (namespace trips.categories). */
export function extraCategoryLabel(
  category: ExtraCategory | null | undefined,
  translate: Translate = categoryText,
): string {
  return isExtraCategory(category) ? translate(`extra.${category}`) : '-';
}

/** The label of a person type's category, in the language of `translate` (namespace trips.categories). */
export function personTypeCategoryLabel(
  category: PersonTypeCategory | null | undefined,
  translate: Translate = categoryText,
): string {
  return isPersonTypeCategory(category) ? translate(`person.${category}`) : '-';
}

export function isPersonTypeCategory(value: unknown): value is PersonTypeCategory {
  return PERSON_TYPE_CATEGORY_OPTIONS.some((option) => option.value === value);
}

export function isExtraCategory(value: unknown): value is ExtraCategory {
  return EXTRA_CATEGORY_OPTIONS.some((option) => option.value === value);
}

function isEmptyAge(value: number | null | undefined): boolean {
  return value === undefined || value === null;
}

/**
 * Patch for a category change: the IATA bounds are only prefilled while both
 * age fields are still empty, so an organiser's own bounds are never replaced.
 */
export function applyCategoryChange(
  current: PersonTypeCategoryFields,
  category: PersonTypeCategory | '',
): PersonTypeCategoryFields {
  if (category === '') {
    return { category: undefined };
  }
  if (isEmptyAge(current.min_age) && isEmptyAge(current.max_age)) {
    const bounds = IATA_AGE_BOUNDS[category];
    return { category, min_age: bounds.min_age, max_age: bounds.max_age };
  }
  return { category };
}

/** True when the category is set and the bounds differ from the airline bounds. */
export function deviatesFromIata(person: PersonTypeCategoryFields): boolean {
  if (!isPersonTypeCategory(person.category) || isEmptyAge(person.min_age)) {
    return false;
  }
  const bounds = IATA_AGE_BOUNDS[person.category];
  return person.min_age !== bounds.min_age || (person.max_age ?? null) !== bounds.max_age;
}

function isWholeAge(value: number): boolean {
  return Number.isInteger(value) && value >= 0;
}

function validateAgeBounds(person: PersonTypeCategoryFields): string[] {
  if (isEmptyAge(person.min_age)) {
    return [MIN_AGE_REQUIRED_MESSAGE];
  }
  const min = person.min_age as number;
  if (!isWholeAge(min) || (!isEmptyAge(person.max_age) && !isWholeAge(person.max_age as number))) {
    return [AGE_NOT_WHOLE_NUMBER_MESSAGE];
  }
  if (!isEmptyAge(person.max_age) && (person.max_age as number) < min) {
    return [MAX_BELOW_MIN_MESSAGE];
  }
  return [];
}

/** Dutch messages for the category and age bounds of a person type; empty when valid. */
export function validatePersonTypeCategoryFields(person: PersonTypeCategoryFields): string[] {
  const categoryErrors = isPersonTypeCategory(person.category)
    ? []
    : [PERSON_CATEGORY_REQUIRED_MESSAGE];
  return [...categoryErrors, ...validateAgeBounds(person)];
}

export function validateExtraCategory(extra: ExtraCategoryFields): string[] {
  return isExtraCategory(extra.category) ? [] : [EXTRA_CATEGORY_REQUIRED_MESSAGE];
}

export function personTypesHaveValidCategories(persons: PersonTypeCategoryFields[]): boolean {
  return persons.every((person) => validatePersonTypeCategoryFields(person).length === 0);
}

export function extrasHaveValidCategories(extras: ExtraCategoryFields[]): boolean {
  return extras.every((extra) => validateExtraCategory(extra).length === 0);
}

/** Save payload: every person type carries category, min_age and max_age (null = no maximum). */
export function withCompleteAgeBounds<T extends PersonTypeCategoryFields>(
  person: T,
): T & { max_age: number | null } {
  return { ...person, max_age: person.max_age ?? null };
}

/** Parses an age input: '' means empty (undefined), otherwise a number (NaN is rejected as undefined). */
export function parseAgeInput(value: string): number | undefined {
  if (value.trim() === '') {
    return undefined;
  }
  const parsed = Number(value);
  return Number.isNaN(parsed) ? undefined : parsed;
}

const backendText = dutchText('trips.categories.backend');

const BACKEND_ERROR_KEYS: ReadonlyArray<readonly [string, string]> = [
  ['PERSON_TYPE_CATEGORY_INVALID', 'personTypeCategoryInvalid'],
  ['PERSON_TYPE_AGE_INVALID', 'personTypeAgeInvalid'],
  ['EXTRA_CATEGORY_INVALID', 'extraCategoryInvalid'],
  ['EXTRA_UPGRADE_HOTEL_REQUIRED', 'upgradeHotelRequired'],
  ['EXTRA_UPGRADE_HOTEL_INVALID', 'upgradeHotelInvalid'],
  ['EXTRA_PRICE_TYPE_INVALID', 'upgradePriceType'],
  ['EXTRA_MAX_PER_PERSON_INVALID', 'maxPerPersonInvalid'],
  ['Validation error', 'validationError'],
];

/**
 * Message for a booking-settings save error from the backend, or null when the
 * error is not one of the category/age errors. Dutch unless `translate` (namespace
 * trips.categories.backend) is given. The English `details` of the backend are
 * deliberately never shown.
 */
export function bookingSettingsErrorMessage(
  backendMessage: string | undefined,
  translate: Translate = backendText,
): string | null {
  if (!backendMessage) {
    return null;
  }
  const match = BACKEND_ERROR_KEYS.find(([code]) => backendMessage.includes(code));
  return match ? translate(match[1]) : null;
}
