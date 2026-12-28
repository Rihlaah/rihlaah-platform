import { describe, expect, it } from 'vitest';

import {
  parseStoredPhotosFailed,
  unsentPhotosOf,
  withoutPhotoFailed,
  withPhotoFailed,
} from '@/lib/hajj-photo/unsent-photos';
import { DUTCH_VALIDATION } from '@/lib/validations/hajj-registration-dutch';
import {
  type HajjRegistrationRules,
  parseHajjRegistration,
  waivedPhotosOf,
} from '@/lib/validations/hajj-registration-rules';

import { hajjShortPayload } from '../../../stubs/hajj-registration-payload';

const RULES: HajjRegistrationRules = {
  maxPersons: 10,
  photoRequirement: 'required',
  passportCopyRequirement: 'required',
};
const NO_PHOTOS = { photo_path: null, passport_path: null };

function refusedFields(body: Record<string, unknown>): string[] {
  const parsed = parseHajjRegistration(body, RULES, DUTCH_VALIDATION);
  return parsed.success ? [] : parsed.issues.map((issue) => issue.path);
}

describe('a registration without a photo', () => {
  it('is refused for a slot the visitor left empty', () => {
    expect(refusedFields(hajjShortPayload(NO_PHOTOS))).toEqual(['photo_path', 'passport_path']);
  });

  it('is accepted only for the photo that is named as failed', () => {
    const body = hajjShortPayload({ ...NO_PHOTOS, photos_failed: ['photo_path'] });
    expect(refusedFields(body)).toEqual(['passport_path']);
    expect(
      refusedFields(
        hajjShortPayload({ ...NO_PHOTOS, photos_failed: ['photo_path', 'passport_path'] }),
      ),
    ).toEqual([]);
  });

  it('refuses a field name that is not a photo', () => {
    expect(refusedFields(hajjShortPayload({ photos_failed: ['consent'] }))).not.toEqual([]);
  });

  it('counts a named photo as waived only when it is required and still missing', () => {
    const input = {
      companion_count: 0,
      photo_path: null,
      passport_path: 'drafts/hajj/x/0/passport_1.jpg',
      photos_failed: ['photo_path', 'passport_path'] as ('photo_path' | 'passport_path')[],
    };
    expect(waivedPhotosOf(input, RULES)).toEqual(['photo_path']);
    expect(waivedPhotosOf(input, { ...RULES, photoRequirement: 'optional' })).toEqual([]);
  });
});

const NOT_A_FIELD = 3;

describe('the list of failed photos', () => {
  const empty = { photo_path: null as string | null, passport_path: null as string | null };

  it('notes an empty slot once and forgets it again', () => {
    const noted = withPhotoFailed(withPhotoFailed(empty, 'photo_path'), 'photo_path');
    expect(unsentPhotosOf(noted)).toEqual(['photo_path']);
    expect(unsentPhotosOf(withoutPhotoFailed(noted, 'photo_path'))).toEqual([]);
  });

  it('notes nothing for a slot that still holds a photo', () => {
    const filled = { ...empty, photo_path: 'a.png' };
    expect(withPhotoFailed(filled, 'photo_path')).toBe(filled);
  });

  it('reads only known fields back from storage', () => {
    expect(parseStoredPhotosFailed(['photo_path', 'x', NOT_A_FIELD])).toEqual(['photo_path']);
    expect(parseStoredPhotosFailed('photo_path')).toEqual([]);
  });
});
