import { dutchText } from '@/lib/i18n/dutch-text';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type { Translate } from '@/lib/i18n/translate';

// Card #703: the language the default texts of a season are written in. `translate` reads the
// `hajj.public.defaults` catalog group. Dutch is the default of every caller (the organizer
// dashboard, the tests), and the only language of an organization's own Hajj template.
export interface SeasonLanguage {
  locale: EnabledLocale;
  translate: Translate;
}

export const DUTCH_SEASON_LANGUAGE: SeasonLanguage = {
  locale: 'nl',
  translate: dutchText('hajj.public.defaults'),
};
