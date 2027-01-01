import { describe, expect, it } from 'vitest';

import { ENABLED_LOCALES, type EnabledLocale } from '@/lib/i18n/locale-registry';
import { translatorFor } from '@/lib/i18n/server/translator';

// Card #865: the note on the booking page names a run mode of the assignment
// dialog, so it must use the dialog's own words.

async function noteAndOption(locale: EnabledLocale) {
  const bookings = await translatorFor(locale, 'bookings');
  const trips = await translatorFor(locale, 'trips');
  return { note: bookings('detail.rooms.movesNobody'), option: trips('rooms.tripRun.rebuild') };
}

describe('the run mode named in the room allocation note', () => {
  it.each(ENABLED_LOCALES)('is the label of the run dialog in %s', async (locale) => {
    const { note, option } = await noteAndOption(locale);

    expect(note).toContain(`'${option}'`);
  });
});
