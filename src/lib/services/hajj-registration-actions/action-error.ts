import type { HajjRefusalCode } from './refusals';

export class HajjRegistrationActionError extends Error {
  readonly code: HajjRefusalCode;
  /** The form fields that were refused, as dotted paths. */
  readonly fields?: string[];

  constructor(code: HajjRefusalCode, fields?: string[]) {
    super(`Hajj registration action refused: ${code}`);
    this.name = 'HajjRegistrationActionError';
    this.code = code;
    this.fields = fields;
  }
}
