import { directionOf, type EnabledLocale } from './locale-registry';

// Card #703: an amount, e-mail address, phone number or code inside running
// Arabic text must not be reordered by the surrounding right-to-left text.
// A first-strong isolate does what <bdi> does, wherever the string ends up (a
// message placeholder, an attribute, a plain text node): the text keeps its
// own order, and an Arabic amount (Intl starts it with a right-to-left mark)
// keeps the currency sign on the left, while an e-mail address, phone number
// or code has no strong letter and stays left-to-right. Left-to-right
// languages get the text back unchanged, so Dutch and English stay
// byte-identical.

const FIRST_STRONG_ISOLATE = '⁨';
const POP_DIRECTIONAL_ISOLATE = '⁩';

const LEFT_TO_RIGHT_ISOLATE = '\u2066';
const ISOLATE_STARTS = new Set([LEFT_TO_RIGHT_ISOLATE, '\u2067', FIRST_STRONG_ISOLATE]);

// A text that one isolate already wraps from its first to its last character (a numeric date
// from formatDateNumeric) is not wrapped again.
function isWrappedInOneIsolate(text: string): boolean {
  if (!ISOLATE_STARTS.has(text.charAt(0))) {
    return false;
  }
  let depth = 0;
  for (const [index, character] of [...text].entries()) {
    depth += ISOLATE_STARTS.has(character) ? 1 : 0;
    depth -= character === POP_DIRECTIONAL_ISOLATE ? 1 : 0;
    if (depth === 0) {
      return index === [...text].length - 1;
    }
  }
  return false;
}

export function isolateLeftToRight(text: string, locale: EnabledLocale): string {
  if (directionOf(locale) !== 'rtl' || isWrappedInOneIsolate(text)) {
    return text;
  }
  return `${FIRST_STRONG_ISOLATE}${text}${POP_DIRECTIONAL_ISOLATE}`;
}

const DIRECTION_MARKS = /[\u200e\u200f\u061c]/gu;

/**
 * A numeric date as ONE run that reads left to right, whatever the paragraph direction:
 * "13/01/2027" stays day first instead of turning into "2027/01/13" inside Arabic text.
 * Unlike the first-strong isolate above this one forces the direction, and it drops the
 * direction marks Intl puts between the parts of an Arabic date ("13\u200f/01\u200f/2027"): left
 * in, they turn the day, month and year around even inside a left-to-right run. Left-to-right
 * languages get the text back unchanged.
 */
export function isolateAsLeftToRight(text: string, locale: EnabledLocale): string {
  if (directionOf(locale) !== 'rtl') {
    return text;
  }
  const plain = text.replace(DIRECTION_MARKS, '');
  return `${LEFT_TO_RIGHT_ISOLATE}${plain}${POP_DIRECTIONAL_ISOLATE}`;
}

/**
 * An amount with its sign in front ("- ", "-"): the sign and the amount are one left-to-right
 * run, so the sign stays at the left of the amount. The amount keeps its own first-strong
 * isolate inside, so it reads like an amount without a sign next to it (Arabic puts the euro
 * sign on the left). Left-to-right languages get `sign + amount` unchanged.
 */
export function isolateSignedAmount(
  sign: string,
  amountText: string,
  locale: EnabledLocale,
): string {
  if (directionOf(locale) !== 'rtl') {
    return `${sign}${amountText}`;
  }
  const amount = isolateLeftToRight(amountText, locale);
  return `${LEFT_TO_RIGHT_ISOLATE}${sign}${amount}${POP_DIRECTIONAL_ISOLATE}`;
}
