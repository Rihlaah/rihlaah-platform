import { HajjRegistrationActionError } from '@/lib/services/hajj-registration-actions/action-error';

import type { HajjMissingDetail } from './conversion-types';

/** Card #772: the database refuses an incomplete registration and lists what is missing. */
export class HajjConversionIncompleteError extends HajjRegistrationActionError {
  constructor(readonly missing: HajjMissingDetail[]) {
    super('REGISTRATION_INCOMPLETE');
    this.name = 'HajjConversionIncompleteError';
  }
}
