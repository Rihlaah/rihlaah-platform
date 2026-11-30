import {
  effectiveRoom,
  mainBookerMustChange,
  remainingPersons,
  type WizardContext,
  type WizardPerson,
} from './amendment-wizard-persons';

import type { PersonFields, WizardState, WizardStep } from './amendment-wizard-state';

/** Card #646: what blocks "Volgende" on a step, as Dutch text (null = may continue). */

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmail(email: string): boolean {
  return EMAIL_PATTERN.test(email.trim());
}

/** Problem with an add/replace form; `emailRequired` for a (new) main booker. */
export function personFieldsProblem(
  fields: PersonFields & { person_type_label?: string },
  options: { needsPersonType: boolean },
): string | null {
  const missing =
    !fields.first_name.trim() ||
    !fields.last_name.trim() ||
    !fields.gender ||
    !fields.date_of_birth;
  if (missing) {
    return 'Vul voornaam, achternaam, geslacht en geboortedatum in.';
  }
  if (options.needsPersonType && !fields.person_type_label) {
    return 'Kies een persoonstype.';
  }
  if (fields.email.trim() && !isValidEmail(fields.email)) {
    return 'Vul een geldig e-mailadres in.';
  }
  return null;
}

function mainBookerProblem(state: WizardState, persons: WizardPerson[], context: WizardContext) {
  if (!mainBookerMustChange(state, context.base)) {
    return null;
  }
  const chosen = persons.find((person) => person.key === state.mainBooker);
  if (!chosen) {
    return 'Kies een nieuwe hoofdboeker.';
  }
  return chosen.email
    ? null
    : `De nieuwe hoofdboeker (${chosen.name}) heeft een e-mailadres nodig.`;
}

function personsProblem(state: WizardState, context: WizardContext): string | null {
  const persons = remainingPersons(state, context);
  if (persons.length === 0) {
    return 'Een boeking moet minstens één persoon hebben.';
  }
  return mainBookerProblem(state, persons, context);
}

function roomsProblem(state: WizardState, context: WizardContext): string | null {
  const missing = remainingPersons(state, context)
    .filter((person) => person.roomPlaces > 0 && !effectiveRoom(state, context, person))
    .map((person) => person.name);
  return missing.length > 0 ? `Kies een kamertype voor ${missing.join(', ')}.` : null;
}

function extrasProblem(state: WizardState, context: WizardContext): string | null {
  const unlinked = context.base.persons.filter((person) => {
    const choice = state.removed[person.booking_pilgrim_id];
    return choice?.extras === 'reassign' && !choice.reassign_to;
  });
  return unlinked.length > 0 ? "Kies aan wie de extra's gekoppeld worden." : null;
}

function discountProblem(state: WizardState): string | null {
  const needsCode = state.discount.action === 'apply' || state.discount.action === 'replace';
  return needsCode && !state.discount.code.trim() ? 'Vul een kortingscode in.' : null;
}

export function stepProblem(
  step: WizardStep,
  state: WizardState,
  context: WizardContext,
): string | null {
  switch (step) {
    case 'persons':
      return personsProblem(state, context);
    case 'rooms':
      return roomsProblem(state, context);
    case 'extras':
      return extrasProblem(state, context);
    case 'discount':
      return discountProblem(state);
    default:
      return null;
  }
}
