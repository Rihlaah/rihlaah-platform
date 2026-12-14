import { directionOf, type EnabledLocale } from './locale-registry';

// Card #703: an amount, e-mail address, phone number or code inside running
// Arabic text must not be reordered by the surrounding right-to-left text.
// The Unicode isolates keep it left-to-right wherever the string ends up
// (a message placeholder, an attribute, a plain text node). Left-to-right
// languages get the text back unchanged, so Dutch and English stay
// byte-identical.

const LEFT_TO_RIGHT_ISOLATE = '⁦';
const POP_DIRECTIONAL_ISOLATE = '⁩';
// Intl puts a right-to-left mark in front of an Arabic amount; inside the
// isolate it would reverse the amount again.
const DIRECTION_MARKS = /[‎‏]/g;

export function isolateLeftToRight(text: string, locale: EnabledLocale): string {
  if (directionOf(locale) !== 'rtl') {
    return text;
  }
  const withoutMarks = text.replace(DIRECTION_MARKS, '');
  return `${LEFT_TO_RIGHT_ISOLATE}${withoutMarks}${POP_DIRECTIONAL_ISOLATE}`;
}
