// Text helpers for the Hajj page: Nusuk button chips and WhatsApp links.

export interface TextSegment {
  kind: 'text' | 'chip';
  value: string;
}

const CHIP_PATTERN = /\[\[(.+?)\]\]/g;
const INTERNATIONAL_PREFIX = '00';

/** Splits "Kies [[Start Registration]] om" into text and chip segments. */
export function splitChips(text: string): TextSegment[] {
  const segments: TextSegment[] = [];
  let cursor = 0;
  for (const match of text.matchAll(CHIP_PATTERN)) {
    if (match.index > cursor) {
      segments.push({ kind: 'text', value: text.slice(cursor, match.index) });
    }
    segments.push({ kind: 'chip', value: match[1] });
    cursor = match.index + match[0].length;
  }
  if (cursor < text.length) {
    segments.push({ kind: 'text', value: text.slice(cursor) });
  }
  return segments;
}

/** Digits only, without a leading 00; null when nothing usable is left. */
export function normalizeWhatsappNumber(raw: string | null | undefined): string | null {
  const digits = (raw ?? '').replace(/\D/g, '');
  const withoutPrefix = digits.startsWith(INTERNATIONAL_PREFIX)
    ? digits.slice(INTERNATIONAL_PREFIX.length)
    : digits;
  return withoutPrefix || null;
}

export function whatsappLink(rawNumber: string | null, message?: string): string | null {
  const number = normalizeWhatsappNumber(rawNumber);
  if (!number) {
    return null;
  }
  return message
    ? `https://wa.me/${number}?text=${encodeURIComponent(message)}`
    : `https://wa.me/${number}`;
}

export function stepHelpMessage(stepNumber: number, stepTitle: string): string {
  return `Salaam, ik loop vast bij stap ${stepNumber} van de Hadj-inschrijving: «${stepTitle}».`;
}

export const GENERAL_QUESTION_MESSAGE = 'Salaam, ik heb een vraag over de Hadj-inschrijving.';
