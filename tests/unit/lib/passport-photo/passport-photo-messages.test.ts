import { describe, expect, it } from 'vitest';

import { dutchText } from '@/lib/i18n/dutch-text';
import {
  DUTCH_PASSPORT_PHOTO_MESSAGES,
  translatePassportPhotoMessage,
} from '@/lib/passport-photo/passport-photo-messages';
import {
  PASSPORT_PHOTO_DOES_NOT_FIT_MESSAGE,
  PASSPORT_PHOTO_HINT,
  PASSPORT_PHOTO_SOURCE_TOO_LARGE_MESSAGE,
  PASSPORT_PHOTO_SOURCE_TOO_SMALL_MESSAGE,
  PASSPORT_PHOTO_UNREADABLE_MESSAGE,
  PASSPORT_PHOTO_UNSUPPORTED_MESSAGE,
} from '@/lib/passport-photo/passport-photo-rules';
import { PASSPORT_PHOTO_REJECTION_MESSAGES } from '@/lib/passport-photo/validate-passport-photo';

// Card #703: the helpers keep their Dutch text; the nl catalog holds the same words.

describe('passport photo messages', () => {
  it('keeps the Dutch constants in the nl catalog', () => {
    expect(DUTCH_PASSPORT_PHOTO_MESSAGES.sourceTooLarge).toBe(
      PASSPORT_PHOTO_SOURCE_TOO_LARGE_MESSAGE,
    );
    expect(DUTCH_PASSPORT_PHOTO_MESSAGES.sourceTooSmall).toBe(
      PASSPORT_PHOTO_SOURCE_TOO_SMALL_MESSAGE,
    );
    expect(DUTCH_PASSPORT_PHOTO_MESSAGES.unsupported).toBe(PASSPORT_PHOTO_UNSUPPORTED_MESSAGE);
    expect(DUTCH_PASSPORT_PHOTO_MESSAGES.unreadable).toBe(PASSPORT_PHOTO_UNREADABLE_MESSAGE);
    expect(DUTCH_PASSPORT_PHOTO_MESSAGES.doesNotFit).toBe(PASSPORT_PHOTO_DOES_NOT_FIT_MESSAGE);
    expect(DUTCH_PASSPORT_PHOTO_MESSAGES.notJpeg).toBe(PASSPORT_PHOTO_REJECTION_MESSAGES.not_jpeg);
    expect(DUTCH_PASSPORT_PHOTO_MESSAGES.wrongDimensions).toBe(
      PASSPORT_PHOTO_REJECTION_MESSAGES.wrong_dimensions,
    );
    expect(DUTCH_PASSPORT_PHOTO_MESSAGES.tooSmallFile).toBe(
      PASSPORT_PHOTO_REJECTION_MESSAGES.too_small,
    );
    expect(DUTCH_PASSPORT_PHOTO_MESSAGES.tooLargeFile).toBe(
      PASSPORT_PHOTO_REJECTION_MESSAGES.too_large,
    );
    expect(dutchText('pilgrims.passportPhoto.messages')('hint')).toBe(PASSPORT_PHOTO_HINT);
  });

  it('translates a known message and passes anything else through', () => {
    const translate = (key: string) => `[${key}]`;
    expect(translatePassportPhotoMessage(PASSPORT_PHOTO_UNREADABLE_MESSAGE, translate)).toBe(
      '[unreadable]',
    );
    expect(translatePassportPhotoMessage('boom', translate)).toBe('boom');
  });
});
