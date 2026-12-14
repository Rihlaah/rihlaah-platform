import { NUSUK_PASFOTO_RULES, NUSUK_PASSPORT_RULES } from '@/lib/hajj-photo/nusuk-photo-rules';
import { isolateLeftToRight } from '@/lib/i18n/bidi';

import { DUTCH_SEASON_LANGUAGE, type SeasonLanguage } from './season-language';

// The Nusuk photo limits as prose for the guide texts. Every number and file
// name is derived from the photo tool's rules, the single source of truth.
// The sentences come from the catalog (hajj.public.defaults.specs), so every language has them.

export interface NusukSpecLabels {
  pasfotoSpec: string;
  passportSpec: string;
  pasfotoFile: string;
  passportFile: string;
}

export function buildNusukSpecLabels({ locale, translate }: SeasonLanguage): NusukSpecLabels {
  const maxSize = translate('specs.maxSize');
  const isolate = (text: string) => isolateLeftToRight(text, locale);
  return {
    pasfotoSpec: translate('specs.pasfoto', {
      format: NUSUK_PASFOTO_RULES.formatLabel,
      dimensions: isolate(`${NUSUK_PASFOTO_RULES.width} × ${NUSUK_PASFOTO_RULES.height}`),
      maxSize,
    }),
    passportSpec: translate('specs.passport', {
      format: NUSUK_PASSPORT_RULES.formatLabel,
      longSide: String(NUSUK_PASSPORT_RULES.maxLongSide),
      maxSize,
    }),
    pasfotoFile: isolate(NUSUK_PASFOTO_RULES.fileName),
    passportFile: isolate(NUSUK_PASSPORT_RULES.fileName),
  };
}

export const NUSUK_SPEC_LABELS: NusukSpecLabels = buildNusukSpecLabels(DUTCH_SEASON_LANGUAGE);
