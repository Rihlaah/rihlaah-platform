import { describe, expect, it } from 'vitest';

import { DOCUMENT_TYPE_REQUIRED_MESSAGE } from '@/lib/documents/document-type-required';
import { DUTCH_PILGRIM_MESSAGES, translatePilgrimMessage } from '@/lib/i18n/pilgrim-messages';
import {
  EMPTY_FILE_MESSAGE,
  INVALID_CONTENT_MESSAGE,
} from '@/lib/services/upload/file-upload-service';
import { GENERIC_ERROR_MESSAGE } from '@/lib/utils/backend-error-message';
import { INVALID_PHONE_MESSAGE } from '@/lib/utils/phone';
import {
  HEIC_CONVERSION_FAILED_MESSAGE,
  UPLOAD_TOO_LARGE_MESSAGE,
} from '@/lib/utils/prepare-upload-file';
import { validatePilgrimIdentity } from '@/lib/validations/pilgrim-form';

// Card #703: the helpers keep their Dutch text; the nl catalog holds the same words.

const TOO_LONG = 101;

describe('pilgrim messages', () => {
  it('keeps the Dutch constants of the helpers in the nl catalog', () => {
    expect(DUTCH_PILGRIM_MESSAGES.invalidPhone).toBe(INVALID_PHONE_MESSAGE);
    expect(DUTCH_PILGRIM_MESSAGES.uploadTooLarge).toBe(UPLOAD_TOO_LARGE_MESSAGE);
    expect(DUTCH_PILGRIM_MESSAGES.heicFailed).toBe(HEIC_CONVERSION_FAILED_MESSAGE);
    expect(DUTCH_PILGRIM_MESSAGES.genericError).toBe(GENERIC_ERROR_MESSAGE);
  });

  it('keeps the Dutch upload refusals of the server in the nl catalog', () => {
    expect(DUTCH_PILGRIM_MESSAGES.emptyFile).toBe(EMPTY_FILE_MESSAGE);
    expect(DUTCH_PILGRIM_MESSAGES.invalidContent).toBe(INVALID_CONTENT_MESSAGE);
    expect(DUTCH_PILGRIM_MESSAGES.documentTypeRequired).toBe(DOCUMENT_TYPE_REQUIRED_MESSAGE);
  });

  it('keeps the Dutch validation messages in the nl catalog', () => {
    expect(
      validatePilgrimIdentity({
        first_name: 'a'.repeat(TOO_LONG),
        last_name: '',
        date_of_birth: '',
      }),
    ).toBe(DUTCH_PILGRIM_MESSAGES.firstNameTooLong);
    expect(
      validatePilgrimIdentity({
        first_name: '',
        last_name: 'a'.repeat(TOO_LONG),
        date_of_birth: '',
      }),
    ).toBe(DUTCH_PILGRIM_MESSAGES.lastNameTooLong);
    expect(
      validatePilgrimIdentity({ first_name: '', last_name: '', date_of_birth: '2999-01-01' }),
    ).toBe(DUTCH_PILGRIM_MESSAGES.birthDateFuture);
  });

  it('translates a known message and passes anything else through', () => {
    const translate = (key: string) => `[${key}]`;
    expect(translatePilgrimMessage(DUTCH_PILGRIM_MESSAGES.rateLimited, translate)).toBe(
      '[rateLimited]',
    );
    expect(translatePilgrimMessage('duplicate key value', translate)).toBe('duplicate key value');
  });
});
