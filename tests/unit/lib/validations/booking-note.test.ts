import { describe, expect, it } from 'vitest';

import { translatorFor } from '@/lib/i18n/server/translator';
import { createBookingNoteSchema } from '@/lib/validations/organization.schema';

// Card #703: the reference zod schema. Its messages come from the catalog of
// the request language, so the 400 details read in that language.

async function noteTextError(locale: 'nl' | 'en' | 'ar') {
  const schema = createBookingNoteSchema(await translatorFor(locale, 'bookingNotes.validation'));
  const result = schema.safeParse({ note_text: '' });
  return result.success ? null : result.error.flatten().fieldErrors.note_text;
}

describe('createBookingNoteSchema', () => {
  it('keeps the Dutch message', async () => {
    expect(await noteTextError('nl')).toEqual(['Notitietekst is verplicht']);
  });

  it('speaks English and Arabic', async () => {
    expect(await noteTextError('en')).toEqual(['Note text is required']);
    expect(await noteTextError('ar')).toEqual(['نص الملاحظة مطلوب']);
  });

  it('accepts a note with attachments', async () => {
    const schema = createBookingNoteSchema(await translatorFor('nl', 'bookingNotes.validation'));

    expect(
      schema.safeParse({ note_text: 'Bel terug', attachments: ['https://x.test/a.pdf'] }).success,
    ).toBe(true);
  });
});
