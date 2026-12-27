import { parsePhoneNumber } from '@/lib/utils/phone';

// Card #764: the form of "Registratie toevoegen": what the browser checks before it sends. The
// server checks the same again.

export const HAJJ_ADD_FIELDS = [
  'firstName',
  'lastName',
  'email',
  'phone',
  'passportNumber',
  'gender',
] as const;

export type HajjAddField = (typeof HAJJ_ADD_FIELDS)[number];
export type HajjAddValues = Record<HajjAddField, string>;

export const EMPTY_HAJJ_ADD_VALUES: HajjAddValues = {
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
  passportNumber: '',
  gender: '',
};

/** The text at a field: `digits` is only there for a number of the wrong length. */
export type HajjAddProblem =
  { key: 'required' | 'phone' | 'check' } | { key: 'phoneDigits'; digits: number };

export type HajjAddProblems = Partial<Record<HajjAddField, HajjAddProblem>>;

const DUTCH_DIGITS = 10;
const NATIONAL_NUMBER = /^[\d\s().-]+$/;

/** Typed with its own country code, so "NL +31" does not belong in front of it. */
export function hasOwnCountryCode(phone: string): boolean {
  return /^(\+|00)/.test(phone.trim());
}

function phoneProblem(phone: string): HajjAddProblem {
  const digits = phone.replace(/\D/g, '');
  const total = digits.startsWith('0') ? digits.length : digits.length + 1;
  const isDutch = !hasOwnCountryCode(phone) && NATIONAL_NUMBER.test(phone.trim());
  return isDutch && total !== DUTCH_DIGITS
    ? { key: 'phoneDigits', digits: total }
    : { key: 'phone' };
}

function problemOf(field: HajjAddField, value: string): HajjAddProblem | null {
  if (!value.trim()) {
    return { key: 'required' };
  }
  return field === 'phone' && !parsePhoneNumber(value).isValid ? phoneProblem(value) : null;
}

export function findAddProblems(values: HajjAddValues): HajjAddProblems {
  const problems: HajjAddProblems = {};
  for (const field of HAJJ_ADD_FIELDS) {
    const problem = problemOf(field, values[field]);
    if (problem) {
      problems[field] = problem;
    }
  }
  return problems;
}

export function isAddField(path: string): path is HajjAddField {
  return (HAJJ_ADD_FIELDS as readonly string[]).includes(path);
}
