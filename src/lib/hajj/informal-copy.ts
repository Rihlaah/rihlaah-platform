import { interpolateText } from '@/lib/services/hajj/season-text-interpolation';

// Card #703: the Celebrity Holidays Hajj skin speaks Dutch in the informal "je" voice. That skin is an
// organisation's own template: it is not translated and always renders Dutch. Its voice for the shared
// form, guide and photo-tool controls lives here, keyed by the catalog key (`hajj.public.<key>`) whose
// formal "u" text the generic page shows. The generic skin never reads this table.

const INFORMAL_NL: Readonly<Record<string, string>> = {
  'landing.closedHelp': 'Heb je een vraag? Neem gerust contact op met {name}.',
  'landing.notOpenHelp': 'Je kunt de stappen hieronder alvast bekijken en je voorbereiden.',
};

/** The informal Dutch text of a catalog key with its {placeholders} filled, or null when it has none. */
export function informalCopyOf(
  key: string,
  values: Record<string, string | number> = {},
): string | null {
  const text = INFORMAL_NL[key];
  if (text === undefined) {
    return null;
  }
  const strings = Object.fromEntries(
    Object.entries(values).map(([name, value]) => [name, String(value)]),
  );
  return interpolateText(text, strings);
}

export const INFORMAL_COPY_KEYS: readonly string[] = Object.keys(INFORMAL_NL);
