import { MEDICAL_CONDITIONS } from '@/lib/constants/medical-conditions';
import { NATIONALITIES } from '@/lib/constants/nationalities';

import type { Translate } from './translate';

// Card #703: option lists (nationalities, relationships, preferred languages,
// ...) store a Dutch value. The stored value never changes; the label shown
// follows the language. Each list maps a stored value to a slug of the
// `options` catalog; a value that is not in the map is shown as stored.

export interface OptionList {
  /** The group of the `options` namespace, for example "relations". */
  group: string;
  /** Stored value -> key inside the group. */
  slugs: Readonly<Record<string, string>>;
}

/**
 * The label of a stored value. `translate` is the `options` translator
 * (`useTranslations('options')` or a request translator).
 */
export function optionLabel(list: OptionList, storedValue: string, translate: Translate): string {
  const slug = Object.hasOwn(list.slugs, storedValue) ? list.slugs[storedValue] : undefined;
  return slug ? translate(`${list.group}.${slug}`) : storedValue;
}

export const PREFERRED_LANGUAGE_OPTIONS: OptionList = {
  group: 'languages',
  slugs: {
    Nederlands: 'dutch',
    'Arabisch (darija)': 'arabicDarija',
    'Arabisch(فصحى)': 'arabicFusha',
    Engels: 'english',
  },
};

export const RELATIONSHIP_OPTIONS: OptionList = {
  group: 'relations',
  slugs: {
    Partner: 'partner',
    Ouder: 'parent',
    Kind: 'child',
    'Broer/Zus': 'sibling',
    'Vriend/Vriendin': 'friend',
    // Travellers of one Hajj registration without a closer relation (card #764).
    Medereiziger: 'fellowTraveller',
    Anders: 'other',
  },
};

/** The relationship of an emergency contact (a shorter list than `RELATIONSHIP_OPTIONS`). */
export const EMERGENCY_RELATION_OPTIONS: OptionList = {
  group: 'relations',
  slugs: { Familie: 'family', 'Vriend/Vriendin': 'friend', Anders: 'other' },
};

/** How a customer-contact note or the preferred contact method was made. */
export const CONTACT_METHOD_OPTIONS: OptionList = {
  group: 'contactMethods',
  slugs: {
    Telefoon: 'telephone',
    'E-mail': 'email',
    Whatsapp: 'whatsapp',
    'In persoon': 'inPerson',
  },
};

export const GENDER_OPTIONS: OptionList = {
  group: 'gender',
  slugs: { male: 'male', female: 'female' },
};

// The slug of a stored value in the catalog: accents and punctuation dropped,
// camelCase ("Dominicaanse (Republiek)" -> "dominicaanseRepubliek").
export function optionSlugOf(storedValue: string): string {
  const words = storedValue
    .normalize('NFD')
    .replace(/\p{Mn}/gu, '')
    .match(/[A-Za-z0-9]+/g);
  if (!words) {
    return '';
  }
  const [first, ...rest] = words;
  const capitalised = rest.map(
    (word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase(),
  );
  return [first.toLowerCase(), ...capitalised].join('');
}

function listOf(group: string, storedValues: readonly string[]): OptionList {
  return {
    group,
    slugs: Object.fromEntries(storedValues.map((value) => [value, optionSlugOf(value)])),
  };
}

/** Nationalities ("Marokkaanse"): the stored value is the Dutch word. */
export const NATIONALITY_OPTIONS: OptionList = listOf('nationalities', NATIONALITIES);

/** Medical conditions ("Epilepsie"): the stored value is the Dutch text. */
export const MEDICAL_CONDITION_OPTIONS: OptionList = listOf(
  'medicalConditions',
  MEDICAL_CONDITIONS,
);
