import { NUSUK_SPEC_LABELS } from './nusuk-spec-labels';

export type SeasonTextVariables = Record<string, string>;

export interface SeasonTextInput {
  organizationName: string;
  seasonLabel: string;
  hijriYear: number;
  dates: string;
  partnerNames: string[];
}

const NO_PARTNER_LINE = 'Wij laten u weten welke aanbieder u kiest.';
const PLACEHOLDER = /\{([A-Za-z]+)\}/g;

/** "A", "A en B", "A, B en C" */
export function joinNames(names: string[]): string {
  if (names.length <= 1) {
    return names[0] ?? '';
  }
  return `${names.slice(0, -1).join(', ')} en ${names[names.length - 1]}`;
}

function partnerLineOf(partnerNames: string[]): string {
  if (partnerNames.length === 0) {
    return NO_PARTNER_LINE;
  }
  const names = joinNames(partnerNames);
  return `Zoek in de lijst naar: ${names}${names.endsWith('.') ? '' : '.'}`;
}

export function buildSeasonTextVariables(input: SeasonTextInput): SeasonTextVariables {
  return {
    ...NUSUK_SPEC_LABELS,
    orgName: input.organizationName,
    seasonLabel: input.seasonLabel,
    hijriYear: String(input.hijriYear),
    dates: input.dates,
    partnerNames: joinNames(input.partnerNames),
    partnerLine: partnerLineOf(input.partnerNames),
  };
}

/** Fills {placeholders}; an unknown placeholder is left as it is. */
export function interpolateText(text: string, variables: SeasonTextVariables): string {
  return text.replace(PLACEHOLDER, (whole, name: string) => variables[name] ?? whole);
}
