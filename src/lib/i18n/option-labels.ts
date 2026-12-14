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
    Anders: 'other',
  },
};

export const GENDER_OPTIONS: OptionList = {
  group: 'gender',
  slugs: { male: 'male', female: 'female' },
};
