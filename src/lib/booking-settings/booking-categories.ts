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
  { value: 'adult', label: 'Volwassene' },
  { value: 'child', label: 'Kind' },
  { value: 'infant', label: 'Baby' },
];

export const EXTRA_CATEGORY_OPTIONS: CategoryOption<ExtraCategory>[] = [
  { value: 'baggage', label: 'Bagage' },
  { value: 'dinner', label: 'Diner' },
  { value: 'excursion', label: 'Excursie/Ziyarat' },
  { value: 'transport', label: 'Vervoer/Transfer' },
  { value: 'room', label: 'Kamer' },
  { value: 'baby_cot', label: 'Babybed' },
  { value: 'passport', label: 'Paspoort' },
  { value: 'visa', label: 'Visum' },
  { value: 'insurance', label: 'Verzekering' },
  { value: 'assistance', label: 'Assistentie' },
  { value: 'other', label: 'Overig' },
];

/** Airline age bounds: baby 0-1, kind 2-11, volwassene vanaf 12. */
export const IATA_AGE_BOUNDS: Readonly<Record<PersonTypeCategory, AgeBounds>> = {
  infant: { min_age: 0, max_age: 1 },
  child: { min_age: 2, max_age: 11 },
  adult: { min_age: 12, max_age: null },
};

export const IATA_DEVIATION_WARNING =
  'Luchtvaartmaatschappijen hanteren: baby 0–1, kind 2–11, volwassene vanaf 12 jaar. Exports voor luchtvaartmaatschappijen volgen altijd deze grenzen.';

export const PERSON_CATEGORY_REQUIRED_MESSAGE = 'Kies een categorie voor dit persoonstype.';
export const EXTRA_CATEGORY_REQUIRED_MESSAGE = 'Kies een categorie voor deze extra.';
export const MIN_AGE_REQUIRED_MESSAGE = 'Minimumleeftijd is verplicht.';
export const AGE_NOT_WHOLE_NUMBER_MESSAGE = 'Leeftijden moeten hele getallen vanaf 0 zijn.';
export const MAX_BELOW_MIN_MESSAGE = 'Maximumleeftijd mag niet lager zijn dan de minimumleeftijd.';

export interface PersonTypeCategoryFields {
  category?: PersonTypeCategory | null;
  min_age?: number | null;
  max_age?: number | null;
}

export interface ExtraCategoryFields {
  category?: ExtraCategory | null;
}

export function extraCategoryLabel(category: ExtraCategory | null | undefined): string {
  return EXTRA_CATEGORY_OPTIONS.find((option) => option.value === category)?.label ?? '-';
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

const BACKEND_ERROR_MESSAGES: ReadonlyArray<readonly [string, string]> = [
  [
    'PERSON_TYPE_CATEGORY_INVALID',
    'Kies bij elk persoonstype een geldige categorie (volwassene, kind of baby).',
  ],
  [
    'PERSON_TYPE_AGE_INVALID',
    'De leeftijden van een persoonstype zijn ongeldig. Controleer de minimum- en maximumleeftijd.',
  ],
  ['EXTRA_CATEGORY_INVALID', 'Kies bij elke extra een geldige categorie.'],
  [
    'Validation error',
    'Controleer de ingevoerde gegevens, zoals de categorieën en leeftijden, en probeer het opnieuw.',
  ],
];

/**
 * Dutch message for a booking-settings save error from the backend, or null
 * when the error is not one of the category/age errors. The English
 * `details` of the backend are deliberately never shown.
 */
export function bookingSettingsErrorMessage(backendMessage: string | undefined): string | null {
  if (!backendMessage) {
    return null;
  }
  const match = BACKEND_ERROR_MESSAGES.find(([code]) => backendMessage.includes(code));
  return match ? match[1] : null;
}
