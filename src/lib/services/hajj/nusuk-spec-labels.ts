import { NUSUK_PASFOTO_RULES, NUSUK_PASSPORT_RULES } from '@/lib/hajj-photo/nusuk-photo-rules';

// The Nusuk photo limits as prose for the guide texts. Every number and file
// name is derived from the photo tool's rules, the single source of truth.
const MAX_FILE_SIZE_LABEL = '1 MB';

export const NUSUK_SPEC_LABELS = {
  pasfotoSpec: `${NUSUK_PASFOTO_RULES.formatLabel} van precies ${NUSUK_PASFOTO_RULES.width} × ${NUSUK_PASFOTO_RULES.height} pixels, maximaal ${MAX_FILE_SIZE_LABEL}, op een witte achtergrond`,
  passportSpec: `${NUSUK_PASSPORT_RULES.formatLabel}, de langste zijde maximaal ${NUSUK_PASSPORT_RULES.maxLongSide} pixels en maximaal ${MAX_FILE_SIZE_LABEL}`,
  pasfotoFile: NUSUK_PASFOTO_RULES.fileName,
  passportFile: NUSUK_PASSPORT_RULES.fileName,
} as const;

export type NusukSpecLabels = typeof NUSUK_SPEC_LABELS;
