import type { Translate } from '@/lib/i18n/translate';

// The default texts keep their {placeholders}: the catalog message of "Zo helpt {orgName} u" is
// asked with {orgName} = "{orgName}", so interpolateText fills it in the same pass as the stored
// text of an organization (resolveSeasonContent).
const PLACEHOLDER_NAMES = [
  'orgName',
  'seasonLabel',
  'partnerNames',
  'partnerLine',
  'dates',
  'hijriYear',
  'pasfotoSpec',
  'passportSpec',
  'pasfotoFile',
  'passportFile',
];

const KEPT_PLACEHOLDERS: Record<string, string> = Object.fromEntries(
  PLACEHOLDER_NAMES.map((name) => [name, `{${name}}`]),
);

/** A translator that leaves every season placeholder in the text it returns. */
export function keepPlaceholders(translate: Translate): Translate {
  return (key, values) => translate(key, { ...KEPT_PLACEHOLDERS, ...values });
}
