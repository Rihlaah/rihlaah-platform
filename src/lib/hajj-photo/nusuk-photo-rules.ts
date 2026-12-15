// Card #683: the Nusuk upload formats, in ONE place. The official portal is not public, so these numbers
// come from third-party guides (see docs/features/hajj/hajj-phase1-plan-v3.md "Nusuk specs"). When Nusuk
// says otherwise, change them here and nowhere else. Shared by the browser tool and the server validator.

const BYTES_PER_KIB = 1024;
const ONE_MIB_BYTES = BYTES_PER_KIB * BYTES_PER_KIB;

export type NusukPhotoKind = 'pasfoto' | 'passport';

export const NUSUK_PASFOTO_RULES = {
  width: 480,
  height: 640,
  mimeType: 'image/png',
  maxBytes: ONE_MIB_BYTES,
  fileName: 'nusuk-pasfoto.png',
  formatLabel: 'PNG',
} as const;

export const NUSUK_PASSPORT_RULES = {
  maxLongSide: 1200,
  mimeType: 'image/jpeg',
  maxBytes: ONE_MIB_BYTES,
  fileName: 'nusuk-paspoort.jpg',
  formatLabel: 'JPG',
} as const;

/** Smallest source photo worth cropping, so the result is never blown up. */
export const NUSUK_PASFOTO_MIN_SOURCE = { shortSide: 480, longSide: 640 } as const;
export const NUSUK_PASSPORT_MIN_SOURCE = { shortSide: 400, longSide: 600 } as const;

/** Quality tried from best to worst until the passport JPEG fits. */
/* eslint-disable no-magic-numbers -- encoder tuning tables */
export const NUSUK_JPEG_QUALITY_STEPS = [0.92, 0.85, 0.75, 0.65, 0.55, 0.45, 0.35, 0.25];
/** Share of the 480 x 640 detail kept when a PNG is over the limit, from best to worst. */
export const NUSUK_PNG_DETAIL_STEPS = [0.85, 0.7, 0.55, 0.45, 0.35, 0.25, 0.18, 0.12];
/** Passport JPEGs still over the limit at the lowest quality shrink by this factor per round. */
export const NUSUK_PASSPORT_SHRINK_FACTOR = 0.85;
/* eslint-enable no-magic-numbers */

/** Background check on the pasfoto (decision D3): never blocks, only warns. */
export const NUSUK_BACKGROUND_RULES = {
  borderShare: 0.08,
  // Shoulders and clothes reach the bottom and the lower sides of a real pasfoto: only the top strip
  // and the sides down to this share of the height are looked at.
  sampledHeightShare: 0.7,
  minMeanLuminance: 200,
  maxLuminanceSpread: 30,
} as const;

export const NUSUK_PDF_MESSAGE = 'Een pdf werkt niet bij Nusuk. Maak een foto van uw paspoort.';
export const NUSUK_BACKGROUND_WARNING =
  'Uw achtergrond lijkt niet wit of effen; Nusuk kan de foto weigeren.';
export const NUSUK_UNSUPPORTED_TYPE_MESSAGE =
  'Dit bestandstype wordt niet ondersteund. Kies een JPG, PNG of HEIC foto.';
export const NUSUK_UNREADABLE_MESSAGE = 'Deze foto kon niet worden geopend. Kies een andere foto.';
export const NUSUK_ENCODING_FAILED_MESSAGE =
  'Deze foto kan niet worden omgezet naar een bestand dat Nusuk accepteert. Kies een andere foto.';

export const NUSUK_PASFOTO_TOO_SMALL_MESSAGE = `Deze foto is te klein. Kies een foto van minimaal ${NUSUK_PASFOTO_MIN_SOURCE.shortSide} x ${NUSUK_PASFOTO_MIN_SOURCE.longSide} pixels.`;
export const NUSUK_PASSPORT_TOO_SMALL_MESSAGE = `Deze foto is te klein. Kies een foto van minimaal ${NUSUK_PASSPORT_MIN_SOURCE.shortSide} x ${NUSUK_PASSPORT_MIN_SOURCE.longSide} pixels.`;

export const NUSUK_PASFOTO_WRONG_SIZE_MESSAGE = `De pasfoto moet precies ${NUSUK_PASFOTO_RULES.width} x ${NUSUK_PASFOTO_RULES.height} pixels zijn.`;
export const NUSUK_PASSPORT_TOO_LARGE_DIMENSIONS_MESSAGE = `De paspoortfoto mag aan de langste kant hooguit ${NUSUK_PASSPORT_RULES.maxLongSide} pixels zijn.`;
export const NUSUK_TOO_HEAVY_MESSAGE = 'Het bestand is groter dan 1 MB.';
export const NUSUK_WRONG_FORMAT_MESSAGE = {
  pasfoto: 'De pasfoto moet een PNG-bestand zijn.',
  passport: 'De paspoortfoto moet een JPG-bestand zijn.',
} as const;

/** The checklist of the review screen: a key below `hajj.public.photo.checklist.rules` and its values. */
export interface NusukRuleLabel {
  key: string;
  values?: Record<string, string | number>;
}

export const NUSUK_RULE_LABELS: Record<NusukPhotoKind, readonly NusukRuleLabel[]> = {
  pasfoto: [
    {
      key: 'pasfotoSize',
      values: { size: `${NUSUK_PASFOTO_RULES.width} x ${NUSUK_PASFOTO_RULES.height}` },
    },
    { key: 'pngFile' },
    { key: 'maxOneMb' },
  ],
  passport: [
    { key: 'passportLongSide', values: { maxLongSide: NUSUK_PASSPORT_RULES.maxLongSide } },
    { key: 'jpgFile' },
    { key: 'maxOneMb' },
  ],
};

export function nusukFileName(kind: NusukPhotoKind): string {
  return kind === 'pasfoto' ? NUSUK_PASFOTO_RULES.fileName : NUSUK_PASSPORT_RULES.fileName;
}

/** Person 0 is the main booker; co-travellers are numbered from 1. */
export const MAIN_BOOKER_PERSON_INDEX = 0;

/**
 * The file name of one person's Nusuk file. The main booker keeps the plain name; co-traveller n gets
 * a suffix, so files of several persons made on one device do not overwrite each other.
 */
export function nusukPersonFileName(kind: NusukPhotoKind, personIndex: number): string {
  const fileName = nusukFileName(kind);
  if (personIndex <= MAIN_BOOKER_PERSON_INDEX) {
    return fileName;
  }
  const extensionStart = fileName.lastIndexOf('.');
  const base = fileName.slice(0, extensionStart);
  return `${base}-medereiziger-${personIndex}${fileName.slice(extensionStart)}`;
}

export function nusukMinSource(kind: NusukPhotoKind) {
  return kind === 'pasfoto' ? NUSUK_PASFOTO_MIN_SOURCE : NUSUK_PASSPORT_MIN_SOURCE;
}

/** Dutch refusal for a source photo that is too small for this kind, else null. */
export function validateNusukSourceSize(
  kind: NusukPhotoKind,
  width: number,
  height: number,
): string | null {
  const minimum = nusukMinSource(kind);
  const isBigEnough =
    Math.min(width, height) >= minimum.shortSide && Math.max(width, height) >= minimum.longSide;
  if (isBigEnough) {
    return null;
  }
  return kind === 'pasfoto' ? NUSUK_PASFOTO_TOO_SMALL_MESSAGE : NUSUK_PASSPORT_TOO_SMALL_MESSAGE;
}
