import { COUNTRY_CODES } from '@/lib/constants/country-codes';
import { MEDICAL_CONDITIONS } from '@/lib/constants/medical-conditions';
import { NATIONALITIES } from '@/lib/constants/nationalities';
import { countryNameByCode } from '@/lib/i18n/country-names';
import {
  EMERGENCY_RELATION_OPTIONS,
  MEDICAL_CONDITION_OPTIONS,
  NATIONALITY_OPTIONS,
  optionLabel,
  type OptionList,
} from '@/lib/i18n/option-labels';
import { spokenLanguageLabel } from '@/lib/spoken-languages';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type { Translate } from '@/lib/i18n/translate';

// The choices of the form: the value a site sends back and the label it shows. The site keeps no
// list of its own, so both pages always offer the same.

export function completionOptions(
  offeredLanguages: string[],
  { locale, translate }: { locale: EnabledLocale; translate: Translate },
) {
  const translateOption: Translate = (key, values) => translate(`options.${key}`, values);
  const choices = (list: OptionList, values: readonly string[]) =>
    values.map((value) => ({ value, label: optionLabel(list, value, translateOption) }));
  return {
    nationalities: choices(NATIONALITY_OPTIONS, NATIONALITIES),
    medical_conditions: choices(MEDICAL_CONDITION_OPTIONS, MEDICAL_CONDITIONS),
    emergency_relationships: choices(
      EMERGENCY_RELATION_OPTIONS,
      Object.keys(EMERGENCY_RELATION_OPTIONS.slugs),
    ),
    spoken_languages: offeredLanguages.map((code) => ({
      value: code,
      label: spokenLanguageLabel(code, (known) =>
        translate(`pilgrims.spokenLanguages.names.${known}`),
      ),
    })),
    countries: COUNTRY_CODES.map(({ code, name, dialCode, flag }) => ({
      code,
      name: countryNameByCode(code, name, locale),
      dial_code: dialCode,
      flag,
    })),
  };
}
