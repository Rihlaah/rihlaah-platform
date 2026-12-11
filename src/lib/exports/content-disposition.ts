/**
 * Reads the download file name from a Content-Disposition header.
 * The export functions send both `filename="<ascii>"` and
 * `filename*=UTF-8''<encoded>`; the encoded form keeps the real file name
 * ("5 december - Mekka.xlsx"), so it wins. Returns null when neither parses.
 */
const ENCODED_FILENAME = /filename\*\s*=\s*([^']*)'[^']*'([^;]+)/i;
const QUOTED_FILENAME = /filename\s*=\s*"((?:[^"\\]|\\.)*)"/i;
const BARE_FILENAME = /filename\s*=\s*([^;"]+)/i;

function decodeEncodedFilename(header: string): string | null {
  const match = ENCODED_FILENAME.exec(header);
  if (!match) {
    return null;
  }
  try {
    return decodeURIComponent(match[2].trim());
  } catch {
    return null;
  }
}

function readPlainFilename(header: string): string | null {
  const quoted = QUOTED_FILENAME.exec(header);
  if (quoted) {
    return quoted[1].replace(/\\(.)/g, '$1');
  }
  const bare = BARE_FILENAME.exec(header);
  return bare ? bare[1].trim() : null;
}

export function parseContentDispositionFileName(header: string | null): string | null {
  if (!header) {
    return null;
  }
  const name = decodeEncodedFilename(header) ?? readPlainFilename(header);
  return name && name.length > 0 ? name : null;
}
