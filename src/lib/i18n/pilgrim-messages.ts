import { knownMessages } from './known-messages';

import type { Translate } from './translate';

// Card #703: Dutch refusals that plain pilgrim helpers return (phone and name
// validation, upload limits, rate limiting). The helpers keep the Dutch text
// the tests compare with; a screen shows it in the reader's language through
// `translatePilgrimMessage` with the `pilgrims.messages` translator. Any other
// text (a raw technical error) comes back unchanged.

const PILGRIM_MESSAGE_KEYS = [
  'invalidPhone',
  'rateLimited',
  'uploadTooLarge',
  'heicFailed',
  'genericError',
  'firstNameTooLong',
  'lastNameTooLong',
  'birthDateFuture',
  'firstNameRequired',
  'lastNameRequired',
  'documentTypeNotAllowed',
  'uploadNoFile',
  'pilgrimIdRequired',
  'documentNameRequired',
  'pilgrimNotFound',
  'documentSaveFailed',
  'documentUploadFailed',
  'documentTooLarge',
  'photoTooLarge',
  'photoTypeNotAllowed',
  'emptyFile',
  'invalidContent',
  'documentTypeRequired',
] as const;

const pilgrimMessages = knownMessages('pilgrims.messages', PILGRIM_MESSAGE_KEYS);

/** The Dutch text of every known pilgrim message, from the nl catalog. */
export const DUTCH_PILGRIM_MESSAGES = pilgrimMessages.dutch;

export function translatePilgrimMessage(message: string, translate: Translate): string {
  return pilgrimMessages.translate(message, translate);
}
