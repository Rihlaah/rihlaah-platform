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
