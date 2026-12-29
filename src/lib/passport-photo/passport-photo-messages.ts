import { knownMessages } from '@/lib/i18n/known-messages';

import type { Translate } from '@/lib/i18n/translate';

// Card #703: the passport photo helpers return Dutch refusals (they are
// compared in tests and travel through state). A screen shows them in the
// reader's language with the `pilgrims.passportPhoto.messages` translator;
// any other text comes back unchanged.

const PASSPORT_PHOTO_MESSAGE_KEYS = [
  'sourceTooLarge',
  'sourceTooSmall',
  'unsupported',
  'unreadable',
  'doesNotFit',
  'notJpeg',
  'wrongDimensions',
  'tooSmallFile',
  'tooLargeFile',
] as const;

const passportPhotoMessages = knownMessages(
  'pilgrims.passportPhoto.messages',
  PASSPORT_PHOTO_MESSAGE_KEYS,
);

/** The Dutch text of every passport photo refusal, from the nl catalog. */
export const DUTCH_PASSPORT_PHOTO_MESSAGES = passportPhotoMessages.dutch;

export function translatePassportPhotoMessage(message: string, translate: Translate): string {
  return passportPhotoMessages.translate(message, translate);
}
