import { isAskedForLanguages } from '@/lib/spoken-languages';

import { type CompletionForm, needsRoom, roomPlacesOf } from './site-completion-form';

import type { ValidationDetail } from '@/lib/services/sites/site-api-errors';
import type {
  SiteCompletionSubmission,
  SiteSubmittedPerson,
} from '@/lib/validations/sites-v1-complete-profile.schema';

// What the schema cannot know: whether the submission fits this booking. Our own page checks these
// in the browser; a client website is somebody else's browser, so they are checked here too. The
// passport photos, the offered languages and extras are checked by the database.

type Problems = ValidationDetail[];

function personsProblems(form: CompletionForm, persons: SiteSubmittedPerson[]): Problems {
  const expected = new Set(form.persons.map(({ id }) => id));
  const sent = new Set(persons.map(({ id }) => id));
  const isComplete =
    persons.length === expected.size &&
    sent.size === expected.size &&
    [...sent].every((id) => expected.has(id));
  return isComplete
    ? []
    : [{ path: 'persons', message: 'Send every person of the link exactly once' }];
}

function emailProblems(form: CompletionForm, persons: SiteSubmittedPerson[]): Problems {
  const mainBookerEmail = form.mainBookerElsewhere?.email?.toLowerCase();
  const seen = new Set(mainBookerEmail ? [mainBookerEmail] : []);
  return persons.flatMap((person, index) => {
    const path = `persons.${index}.email`;
    if (sharesMainBookerContact(form, person)) {
      return [];
    }
    if (!person.email) {
      return [{ path, message: 'Required without use_main_booker_contact' }];
    }
    const email = person.email.toLowerCase();
    // One address is one traveller in the database: a shared one would overwrite the other person.
    const isTaken = seen.has(email);
    seen.add(email);
    return isTaken ? [{ path, message: 'Already used for another person of the booking' }] : [];
  });
}

function documentProblems(form: CompletionForm, persons: SiteSubmittedPerson[]): Problems {
  const withDocument = new Set(
    form.persons.filter((person) => person.passport_document_url).map(({ id }) => id),
  );
  return persons.flatMap((person, index) =>
    withDocument.has(person.id)
      ? []
      : [{ path: `persons.${index}.passport_document`, message: 'Upload the passport first' }],
  );
}

function languageProblems(form: CompletionForm, persons: SiteSubmittedPerson[]): Problems {
  const asked = new Set(form.persons.filter(isAskedForLanguages).map(({ id }) => id));
  return persons.flatMap((person, index) =>
    asked.has(person.id) && person.spoken_languages.length === 0
      ? [{ path: `persons.${index}.spoken_languages`, message: 'Choose at least one' }]
      : [],
  );
}

function roomProblems(form: CompletionForm, persons: SiteSubmittedPerson[]): Problems {
  const left = new Map(roomPlacesOf(form.booking).map(({ name, places }) => [name, places]));
  if (left.size === 0) {
    return [];
  }
  return persons.flatMap((person, index) => {
    const path = `persons.${index}.room`;
    if (!isRoomChooser(form, person.id)) {
      return [];
    }
    if (!person.room) {
      return [{ path, message: 'Required' }];
    }
    const places = left.get(person.room) ?? 0;
    left.set(person.room, places - 1);
    return places > 0 ? [] : [{ path, message: 'No place left in this room' }];
  });
}

export function isRoomChooser(form: CompletionForm, personId: string): boolean {
  const person = form.persons.find(({ id }) => id === personId);
  return person !== undefined && needsRoom(person, form.personTypes);
}

/** Only a fellow traveller can share the main booker's contact details. */
export function sharesMainBookerContact(form: CompletionForm, sent: SiteSubmittedPerson): boolean {
  const person = form.persons.find(({ id }) => id === sent.id);
  return sent.use_main_booker_contact && person?.type !== 'main';
}

export function submissionProblems(
  form: CompletionForm,
  { persons }: SiteCompletionSubmission,
): Problems {
  const wrongPersons = personsProblems(form, persons);
  return wrongPersons.length > 0
    ? wrongPersons
    : [
        ...emailProblems(form, persons),
        ...documentProblems(form, persons),
        ...languageProblems(form, persons),
        ...roomProblems(form, persons),
      ];
}
