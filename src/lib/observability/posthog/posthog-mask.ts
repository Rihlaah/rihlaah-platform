// Card #670: `data-ph-mask` hides text only. Attributes are recorded as they are,
// and labels, tooltips, image descriptions and contact links can name a person.
// None of them shows in a replay, so all of them are masked, on every page.

const DESCRIBING_ATTRIBUTES: ReadonlySet<string> = new Set([
  'aria-label',
  'aria-description',
  'title',
  'alt',
]);
const CONTACT_LINK = /^(mailto:|tel:|https:\/\/wa\.me\/)/i;
const MASKED_VALUE = '***';

export function maskPersonalAttribute(name: string, value: string): string {
  const isPersonal = DESCRIBING_ATTRIBUTES.has(name) || CONTACT_LINK.test(value);
  return value && isPersonal ? MASKED_VALUE : value;
}

// Six or more capitals and digits, at least one a digit: how a passport number reads.
const DOCUMENT_NUMBER = /\b(?=[A-Z0-9]*\d)[A-Z0-9]{6,}\b/;

/** A "this passport number is already used" error names the number and its holder. */
export function quotesDocumentNumber(message: string): boolean {
  return DOCUMENT_NUMBER.test(message);
}
