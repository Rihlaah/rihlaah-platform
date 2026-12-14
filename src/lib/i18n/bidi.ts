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
