import type { HajjRefusalCode } from './refusals';

/** Card #764: whose passport number is used already, in words the organiser typed. */
export interface HajjPassportRefusal {
  number: string;
  name: string;
  /** The earlier traveller of the same registration with this number. */
  other: string | null;
}

export class HajjRegistrationActionError extends Error {
  readonly code: HajjRefusalCode;
  /** The form fields that were refused, as dotted paths. */
  readonly fields?: string[];
  readonly passport?: HajjPassportRefusal;

  constructor(code: HajjRefusalCode, fields?: string[], passport?: HajjPassportRefusal) {
    super(`Hajj registration action refused: ${code}`);
    this.name = 'HajjRegistrationActionError';
    this.code = code;
    this.fields = fields;
    this.passport = passport;
  }
}
