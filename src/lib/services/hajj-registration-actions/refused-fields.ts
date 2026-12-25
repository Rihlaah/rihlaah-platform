import type { HajjEditPerson, HajjEditValues } from './edit-values';

// Card #770: the form fields a refusal of the database is about, as the dotted paths of the form.
// The database does not name them, so they follow from the code and from what was changed.

interface Forms {
  sent: HajjEditValues;
  saved: HajjEditValues;
}

/** The travellers whose value is new: only those can have caused a duplicate. */
function changedPersons({ sent, saved }: Forms, field: keyof HajjEditPerson): string[] {
  return sent.persons.flatMap((person, index) => {
    const before = saved.persons.find((stored) => stored.id === person.id);
    return before?.[field] === person[field] ? [] : [`persons.${index}.${field}`];
  });
}

function chosenRoomTypes({ sent }: Forms): string[] {
  const persons = sent.persons.flatMap((person, index) =>
    person.roomType ? [`persons.${index}.roomType`] : [],
  );
  return ['roomType', ...persons];
}

const FIELDS_OF: Record<string, (forms: Forms) => string[]> = {
  INVALID_ROOM_TYPE: chosenRoomTypes,
  TOO_MANY_PERSONS: () => ['persons'],
  INVALID_PERSON_COUNT: () => ['reportedPersonCount'],
  PACKAGE_NOT_FOUND: () => ['packageId'],
  DUPLICATE_PASSPORT: (forms) => changedPersons(forms, 'passportNumber'),
  DUPLICATE_NUSUK_EMAIL: (forms) => changedPersons(forms, 'nusukAccountEmail'),
};

export function refusedFields(code: string | null, forms: Forms): string[] {
  return FIELDS_OF[code ?? '']?.(forms) ?? [];
}
