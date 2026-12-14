import { isolateLeftToRight } from '@/lib/i18n/bidi';

import { buildNusukSpecLabels } from './nusuk-spec-labels';
import { DUTCH_SEASON_LANGUAGE, type SeasonLanguage } from './season-language';

export type SeasonTextVariables = Record<string, string>;

export interface SeasonTextInput {
  organizationName: string;
  seasonLabel: string;
  hijriYear: number;
  dates: string;
  partnerNames: string[];
  language?: SeasonLanguage;
}

const PLACEHOLDER = /\{([A-Za-z]+)\}/g;

/** "A", "A en B", "A, B en C" (and "A and B" / "A و B" in the other languages). */
export function joinNames(
  names: string[],
  { translate }: SeasonLanguage = DUTCH_SEASON_LANGUAGE,
): string {
  const last = names[names.length - 1];
  if (names.length <= 1) {
    return last ?? '';
  }
  const head = names.slice(0, -1).join(translate('names.separator'));
  return translate('names.joinLast', { head, last });
}

// A partner name that ends in a full stop ("Foo Inc.") keeps it without a second one after it.
function withoutClosingFullStop(names: string[]): string[] {
  const last = names[names.length - 1];
  return last?.endsWith('.') ? [...names.slice(0, -1), last.slice(0, -1)] : names;
}

function partnerLineOf(partnerNames: string[], language: SeasonLanguage): string {
  if (partnerNames.length === 0) {
    return language.translate('names.noPartnerLine');
  }
  const names = withoutClosingFullStop(partnerNames);
  const isolated = names.map((name) => isolateLeftToRight(name, language.locale));
  return language.translate('names.partnerLine', { names: joinNames(isolated, language) });
}

export function buildSeasonTextVariables(input: SeasonTextInput): SeasonTextVariables {
  const language = input.language ?? DUTCH_SEASON_LANGUAGE;
  const isolated = input.partnerNames.map((name) => isolateLeftToRight(name, language.locale));
  return {
    ...buildNusukSpecLabels(language),
    orgName: isolateLeftToRight(input.organizationName, language.locale),
    seasonLabel: isolateLeftToRight(input.seasonLabel, language.locale),
    hijriYear: String(input.hijriYear),
    dates: input.dates,
    partnerNames: joinNames(isolated, language),
    partnerLine: partnerLineOf(input.partnerNames, language),
  };
}

/** Fills {placeholders}; an unknown placeholder is left as it is. */
export function interpolateText(text: string, variables: SeasonTextVariables): string {
  return text.replace(PLACEHOLDER, (whole, name: string) => variables[name] ?? whole);
}
