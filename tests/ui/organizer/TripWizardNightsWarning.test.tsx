import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { DEFAULT_TRIP_SCHEDULE_SETTINGS } from '@/lib/utils/trip-schedule-settings';

import { intlWrapper } from '../../stubs/intl-wrapper';
import { stay, wizard } from '../../unit/trip-wizard/wizard-fixtures';

import { NightsWarning } from '@/app/dashboard/organisator/reizen/nieuw/stays/NightsWarning';

// Card #855: the warning reads correctly for one and for more nights in every language.
// The fixture trip has room for nine nights, four of them entered for Medina.

async function warningFor(locale: 'nl' | 'en' | 'ar', mekkaNights: number) {
  const data = wizard({ cities: [stay('Medina', 4), stay('Mekka', mekkaNights)] });
  const wrapper = await intlWrapper(locale);
  return render(<NightsWarning data={data} settings={DEFAULT_TRIP_SCHEDULE_SETTINGS} />, {
    wrapper,
  }).container;
}

describe('NightsWarning', () => {
  it.each([
    ['nl', 4, '1 nacht niet toegewezen'],
    ['nl', 2, '3 nachten niet toegewezen'],
    ['nl', 6, '1 nacht te veel'],
    ['nl', 7, '2 nachten te veel'],
    ['en', 4, '1 night not assigned'],
    ['en', 3, '2 nights not assigned'],
    ['en', 6, '1 night too many'],
    ['en', 8, '3 nights too many'],
    ['ar', 4, 'ليلة واحدة غير موزعة'],
    ['ar', 3, 'ليلتان غير موزعتين'],
    ['ar', 2, '3 ليال غير موزعة'],
    ['ar', 6, 'ليلة واحدة زائدة'],
    ['ar', 7, 'ليلتان زائدتان'],
    ['ar', 16, '11 ليلة زائدة'],
  ] as const)('in %s with %i nights in Mekka says "%s"', async (locale, nights, text) => {
    expect(await warningFor(locale, nights)).toHaveTextContent(text);
  });

  it('says nothing when the nights match', async () => {
    expect(await warningFor('nl', 5)).toBeEmptyDOMElement();
  });
});
