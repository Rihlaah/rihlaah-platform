import type { HajjRefusalCode } from './refusals';

export class HajjRegistrationActionError extends Error {
  readonly code: HajjRefusalCode;

  constructor(code: HajjRefusalCode) {
    super(`Hajj registration action refused: ${code}`);
    this.name = 'HajjRegistrationActionError';
    this.code = code;
  }
}
