// The display name in a From header. A company or website chooses it, so it can hold anything.

const FALLBACK_SENDER_NAME = 'Rihlaah';
const MAX_SENDER_NAME_LENGTH = 80;
const LAST_CONTROL_CODE = 0x1f;
const DELETE_CODE = 0x7f;
const HEADER_BREAKING_CHARACTERS = new Set(['<', '>', '"', '\\']);
// The characters that mean something in a header (RFC 5322 "specials"): a name with one is quoted.
const NEEDS_QUOTES = /[()<>[\]:;@\\,."]/;

const isHeaderSafe = (character: string): boolean => {
  const code = character.charCodeAt(0);
  return (
    code > LAST_CONTROL_CODE && code !== DELETE_CODE && !HEADER_BREAKING_CHARACTERS.has(character)
  );
};

/** A display name that cannot break or spoof a From header: no control characters or `<>"\\`. */
export function senderDisplayName(name: string): string {
  const cleaned = Array.from(name)
    .map((character) => (isHeaderSafe(character) ? character : ' '))
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_SENDER_NAME_LENGTH)
    .trim();
  return cleaned || FALLBACK_SENDER_NAME;
}

/** `Name <address>`, with a cleaned name, in quotes when it needs them. */
export function fromHeaderOf(name: string, address: string): string {
  const cleaned = senderDisplayName(name);
  return `${NEEDS_QUOTES.test(cleaned) ? `"${cleaned}"` : cleaned} <${address}>`;
}
