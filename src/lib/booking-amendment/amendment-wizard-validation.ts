import { type AmendmentText, DUTCH_AMENDMENT_TEXT } from './amendment-text';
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
  text: AmendmentText = DUTCH_AMENDMENT_TEXT,
): string | null {
  const { translate } = text;
  const missing =
    !fields.first_name.trim() ||
    !fields.last_name.trim() ||
    !fields.gender ||
    !fields.date_of_birth;
  if (missing) {
    return translate('problems.personFieldsMissing');
  }
  if (options.needsPersonType && !fields.person_type_label) {
    return translate('problems.choosePersonType');
  }
  if (fields.email.trim() && !isValidEmail(fields.email)) {
    return translate('problems.invalidEmail');
  }
  return null;
}

function mainBookerProblem(
  scope: { state: WizardState; context: WizardContext },
  persons: WizardPerson[],
  { translate }: AmendmentText,
) {
  const { state, context } = scope;
  if (!mainBookerMustChange(state, context.base)) {
    return null;
  }
  const chosen = persons.find((person) => person.key === state.mainBooker);
  if (!chosen) {
    return translate('errors.mainBookerRequired');
  }
  return chosen.email ? null : translate('problems.newMainBookerNeedsEmail', { name: chosen.name });
}

function personsProblem(
  state: WizardState,
  context: WizardContext,
  text: AmendmentText,
): string | null {
  const persons = remainingPersons(state, context);
  if (persons.length === 0) {
    return text.translate('problems.atLeastOnePerson');
  }
  return mainBookerProblem({ state, context }, persons, text);
}

function roomsProblem(
  state: WizardState,
  context: WizardContext,
  { translate }: AmendmentText,
): string | null {
  const missing = remainingPersons(state, context)
    .filter((person) => person.roomPlaces > 0 && !effectiveRoom(state, context, person))
    .map((person) => person.name);
  return missing.length > 0
    ? translate('errors.roomTypeRequired', { persons: missing.join(', ') })
    : null;
}

function extrasProblem(
  state: WizardState,
  context: WizardContext,
  { translate }: AmendmentText,
): string | null {
  const unlinked = context.base.persons.filter((person) => {
    const choice = state.removed[person.booking_pilgrim_id];
    return choice?.extras === 'reassign' && !choice.reassign_to;
  });
  return unlinked.length > 0 ? translate('problems.chooseExtrasOwner') : null;
}

function discountProblem(state: WizardState, { translate }: AmendmentText): string | null {
  const needsCode = state.discount.action === 'apply' || state.discount.action === 'replace';
  return needsCode && !state.discount.code.trim()
    ? translate('problems.discountCodeRequired')
    : null;
}

/** `stepProblem` in the language of `text`. */
export function stepProblemIn(text: AmendmentText) {
  return (step: WizardStep, state: WizardState, context: WizardContext): string | null =>
    problemOfStep(step, { state, context }, text);
}

export const stepProblem = stepProblemIn(DUTCH_AMENDMENT_TEXT);

function problemOfStep(
  step: WizardStep,
  { state, context }: { state: WizardState; context: WizardContext },
  text: AmendmentText,
): string | null {
  switch (step) {
    case 'persons':
      return personsProblem(state, context, text);
    case 'rooms':
      return roomsProblem(state, context, text);
    case 'extras':
      return extrasProblem(state, context, text);
    case 'discount':
      return discountProblem(state, text);
    default:
      return null;
  }
}
