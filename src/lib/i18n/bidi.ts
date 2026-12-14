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

export function isolateLeftToRight(text: string, locale: EnabledLocale): string {
  if (directionOf(locale) !== 'rtl') {
    return text;
  }
  return `${FIRST_STRONG_ISOLATE}${text}${POP_DIRECTIONAL_ISOLATE}`;
}

const LEFT_TO_RIGHT_ISOLATE = '\u2066';
const DIRECTION_MARKS = /[\u200e\u200f\u061c]/gu;

/**
 * A numeric date, or an amount with its sign, as ONE run that reads left to right, whatever the
 * paragraph direction: "13/01/2027" stays day first and "- € 5.00" keeps the sign in front.
 * Unlike the first-strong isolate above this one forces the direction, so it also drops the
 * direction marks Intl puts in an Arabic amount (they would turn the run around again).
 * Left-to-right languages get the text back unchanged.
 */
export function isolateAsLeftToRight(text: string, locale: EnabledLocale): string {
  if (directionOf(locale) !== 'rtl') {
    return text;
  }
  return `${LEFT_TO_RIGHT_ISOLATE}${text.replace(DIRECTION_MARKS, '')}${POP_DIRECTIONAL_ISOLATE}`;
}
