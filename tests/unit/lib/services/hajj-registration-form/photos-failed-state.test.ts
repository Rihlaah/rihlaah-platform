import { describe, expect, it } from 'vitest';

import {
  createEmptyForm,
  parseStoredForm,
  toRegistrationPayload,
  withDocumentPath,
  withoutDocuments,
} from '@/lib/services/hajj-registration-form/registration-form-state';

const FAILED = { ...createEmptyForm(), photos_failed: ['photo_path' as const] };

describe('a form with a photo that failed to send', () => {
  it('keeps it over a page reload and over a new draft', () => {
    expect(parseStoredForm(JSON.stringify(FAILED))?.photos_failed).toEqual(['photo_path']);
    expect(withoutDocuments(FAILED).photos_failed).toEqual(['photo_path']);
  });

  it('loads a form stored before the list existed', () => {
    const { photos_failed: _old, ...stored } = createEmptyForm();
    expect(parseStoredForm(JSON.stringify(stored))?.photos_failed).toEqual([]);
  });

  it('names it in the payload, without a draft', () => {
    expect(toRegistrationPayload(FAILED, '')).toMatchObject({
      photo_path: null,
      photos_failed: ['photo_path'],
      draft_id: null,
    });
    expect(toRegistrationPayload(createEmptyForm(), '')).not.toHaveProperty('photos_failed');
  });

  it('forgets it once the photo arrived', () => {
    const sent = withDocumentPath(FAILED, 'pasfoto', 'drafts/hajj/x/0/pasfoto_1.png');
    expect(sent.photos_failed).toEqual([]);
  });
});
