import { DEFAULT_PERSON_TYPES, type PersonTypeConfig } from '@/lib/types/person-type';

import type { Translate } from '@/lib/i18n/translate';

// Card #703: the shipped default person types (`DEFAULT_PERSON_TYPES`, a mirror
// of the backend `default_persons_config()`) are generated Dutch text. They stay
// stored exactly as they are and are translated only when shown, and only when
// a field still equals the shipped text of its own category. Text an
// organisation typed is shown as typed, in every language.

export type PersonTypeSource = Pick<
  PersonTypeConfig,
  'name' | 'description' | 'label_singular' | 'category'
>;

export interface PersonTypeTexts {
  name: string;
  description: string | undefined;
  singular: string;
}

function shippedDefaultOf(category: PersonTypeSource['category']): PersonTypeConfig | undefined {
  return DEFAULT_PERSON_TYPES.find((shipped) => shipped.category === category);
}

function translatedWhenShipped(stored: string, shipped: string | undefined, text: () => string) {
  return shipped !== undefined && stored === shipped ? text() : stored;
}

/** `translate` reads the `public.booking.personTypes` catalog: `<category>.<field>`. */
export function personTypeTexts(person: PersonTypeSource, translate: Translate): PersonTypeTexts {
  const shipped = shippedDefaultOf(person.category);
  const field = (name: string) => () => translate(`${person.category}.${name}`);
  const name = translatedWhenShipped(person.name, shipped?.name, field('name'));
  return {
    name,
    description:
      person.description === undefined
        ? undefined
        : translatedWhenShipped(person.description, shipped?.description, field('description')),
    singular:
      person.label_singular === undefined
        ? name
        : translatedWhenShipped(person.label_singular, shipped?.label_singular, field('singular')),
  };
}
