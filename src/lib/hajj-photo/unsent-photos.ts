// A photo that could not be uploaded for a technical reason. The registration form may then be sent
// without it: the field is named in `photos_failed`, so the server can tell it apart from a slot the
// visitor left empty. Shared by both registration forms and the registration route.

export const HAJJ_PHOTO_FIELDS = ['photo_path', 'passport_path'] as const;

export type HajjPhotoField = (typeof HAJJ_PHOTO_FIELDS)[number];

/** Which catalog text names the missing photos, or null when none is missing. */
export function missingPhotosKey(
  fields: readonly HajjPhotoField[] = [],
): 'pasfoto' | 'passport' | 'both' | null {
  if (fields.length > 1) {
    return 'both';
  }
  if (!fields.length) {
    return null;
  }
  return fields[0] === 'photo_path' ? 'pasfoto' : 'passport';
}

interface PhotoAnswers {
  photo_path?: string | null;
  passport_path?: string | null;
  photos_failed?: readonly HajjPhotoField[];
}

/** The photos that failed to upload and are still missing. */
export function unsentPhotosOf(answers: PhotoAnswers): HajjPhotoField[] {
  return HAJJ_PHOTO_FIELDS.filter(
    (field) => !answers[field] && !!answers.photos_failed?.includes(field),
  );
}

/** The asked photos that did not come along, whether they failed or were skipped. */
export function absentPhotosOf(
  answers: PhotoAnswers,
  asked: readonly HajjPhotoField[],
): HajjPhotoField[] {
  return HAJJ_PHOTO_FIELDS.filter((field) => asked.includes(field) && !answers[field]);
}

/** Remembers that the upload for this slot failed; a slot that still holds a photo needs no note. */
export function withPhotoFailed<Form extends PhotoAnswers>(
  form: Form,
  field: HajjPhotoField,
): Form {
  if (form[field] || form.photos_failed?.includes(field)) {
    return form;
  }
  return { ...form, photos_failed: [...(form.photos_failed ?? []), field] };
}

export function withoutPhotoFailed<Form extends PhotoAnswers>(
  form: Form,
  field: HajjPhotoField,
): Form {
  if (!form.photos_failed?.includes(field)) {
    return form;
  }
  return { ...form, photos_failed: form.photos_failed.filter((name) => name !== field) };
}

/** What localStorage held, without anything that is not a photo field. */
export function parseStoredPhotosFailed(value: unknown): HajjPhotoField[] {
  return HAJJ_PHOTO_FIELDS.filter((field) => Array.isArray(value) && value.includes(field));
}
