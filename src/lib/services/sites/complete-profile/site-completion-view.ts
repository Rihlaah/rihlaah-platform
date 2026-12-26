import 'server-only';

import { needsManualAssignment } from '@/lib/booking-extras/extras-assignment';
import { personTypeTexts } from '@/lib/booking-settings/person-type-display';
import {
  parseMedicalConditions,
  withoutPlaceholderName,
} from '@/lib/services/booking/completion-person-values';
import { personTypeByName } from '@/lib/services/booking/pricing/person-type-lookup';
import { isAskedForLanguages } from '@/lib/spoken-languages';

import { type CompletionForm, needsRoom, roomPlacesOf } from './site-completion-form';
import { completionOptions } from './site-completion-options';

import type { BookedExtraAssignment } from '@/lib/booking-extras/extras-assignment';
import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type { Translate } from '@/lib/i18n/translate';
import type { CompletionPilgrim } from '@/lib/services/booking/completion-booking';
import type { PersonTypeConfig } from '@/lib/types/person-type';
import type { SiteCompletionView } from '@/lib/validations/sites-v1-complete-profile-response.schema';

// The form as a client website shows it: the stored answers, what is still to be chosen, and the
// choices in the language of the request. No prices, no document addresses, no internal ids other
// than the persons'.

export interface ViewLanguage {
  locale: EnabledLocale;
  translate: Translate;
}

type Choices = Pick<
  SiteCompletionView['options'],
  'nationalities' | 'emergency_relationships' | 'spoken_languages'
>;

/** A stored value the form does not offer (typed elsewhere) is asked again, not sent along. */
function offeredOrNull(value: unknown, choices: { value: string }[]): string | null {
  return choices.find((choice) => choice.value === value)?.value ?? null;
}

const textOrNull = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() !== '' ? value : null;

function personTypeName(
  person: CompletionPilgrim,
  personTypes: PersonTypeConfig[],
  translate: Translate,
): string {
  const translateType: Translate = (key, values) =>
    translate(`public.booking.personTypes.${key}`, values);
  const label = textOrNull(person.person_type_label)?.trim();
  if (!label) {
    return translateType('adult.singular');
  }
  const personType = personTypeByName(personTypes, label);
  return personType
    ? personTypeTexts(
        {
          name: label,
          label_singular: personType.label_singular,
          category: personType.category,
        },
        translateType,
      ).singular
    : label;
}

function contactOf(person: CompletionPilgrim, choices: Choices) {
  return {
    first_name: withoutPlaceholderName(person.first_name),
    last_name: withoutPlaceholderName(person.last_name),
    phone: textOrNull(person.phone),
    country_code: textOrNull(person.country_code),
    address: textOrNull(person.address),
    postal_code: textOrNull(person.postal_code),
    city: textOrNull(person.city),
    emergency_contact_name: textOrNull(person.emergency_contact_name),
    emergency_contact_mobile: textOrNull(person.emergency_contact_mobile),
    emergency_contact_relationship: offeredOrNull(
      person.emergency_contact_relationship,
      choices.emergency_relationships,
    ),
  };
}

interface PersonContext {
  form: CompletionForm;
  choices: Choices;
  translate: Translate;
}

function languagesOf(person: CompletionPilgrim, choices: Choices): string[] {
  if (!isAskedForLanguages(person)) {
    return [];
  }
  const stored = Array.isArray(person.spoken_languages) ? person.spoken_languages : [];
  return stored.filter((code) => offeredOrNull(code, choices.spoken_languages) !== null);
}

function personOf(person: CompletionPilgrim, { form, choices, translate }: PersonContext) {
  const hasRoomPlace = needsRoom(person, form.personTypes);
  return {
    id: person.id,
    is_main_booker: person.type === 'main',
    person_type: personTypeName(person, form.personTypes, translate),
    needs_room: hasRoomPlace,
    ...contactOf(person, choices),
    email: textOrNull(person.email),
    birthdate: textOrNull(person.birthdate),
    gender: textOrNull(person.gender),
    nationality: offeredOrNull(person.nationality, choices.nationalities),
    passport_number: textOrNull(person.passport_number),
    passport_expiry_date: textOrNull(person.passport_expiry_date),
    has_passport_document: textOrNull(person.passport_document_url) !== null,
    has_passport_photo: textOrNull(person.passport_photo_url) !== null,
    medical_conditions: parseMedicalConditions(textOrNull(person.medical_conditions)),
    wheelchair: typeof person.wheelchair === 'boolean' ? person.wheelchair : null,
    asks_spoken_languages: isAskedForLanguages(person),
    spoken_languages: languagesOf(person, choices),
    room: hasRoomPlace ? textOrNull(person.preferred_roomtype) : null,
  };
}

function extraOf(extra: BookedExtraAssignment, personCount: number) {
  return {
    code: extra.extra_code,
    name: extra.extra_name,
    quantity: extra.booked_quantity,
    needs_assignment: needsManualAssignment(extra, personCount),
    assignments: extra.assignments.map((entry) => ({
      person_id: entry.booking_pilgrim_id,
      quantity: entry.quantity,
    })),
  };
}

export function completionViewOf(form: CompletionForm, language: ViewLanguage): SiteCompletionView {
  const { booking, persons, mainBookerElsewhere } = form;
  const choices = completionOptions(form.spokenLanguages, language);
  const context = { form, choices, translate: language.translate };
  return {
    booking: {
      number: booking.booking_number,
      version: booking.version ?? null,
      trip: {
        name: booking.trip?.trip_name ?? null,
        start_date: booking.trip?.start_date ?? null,
        end_date: booking.trip?.end_date ?? null,
      },
    },
    main_booker: mainBookerElsewhere && contactOf(mainBookerElsewhere, choices),
    persons: persons.map((person) => personOf(person, context)),
    rooms: roomPlacesOf(booking),
    extras: form.extras.map((extra) => extraOf(extra, persons.length)),
    options: choices,
  };
}
