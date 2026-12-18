// Card #757: the first bytes of a file say what it is. A client site sends the content type
// itself, so the platform checks the bytes before it mails the file to an organization.

const BASE64_CHARS_PER_GROUP = 4;
const BYTES_PER_GROUP = 3;
const SIGNATURE_PROBE_BASE64_LENGTH = 16;

// Hex of the first bytes: PDF `%PDF`, DOCX zip `PK`, DOC OLE, JPEG, PNG.
const SIGNATURES: Record<string, string> = {
  'application/pdf': '25504446',
  'application/msword': 'd0cf11e0',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '504b',
  'image/jpeg': 'ffd8ff',
  'image/png': '89504e47',
};

export const ATTACHMENT_CONTENT_TYPES = Object.keys(SIGNATURES);

/** Number of bytes the base64 text decodes to, without decoding it. */
export function decodedBase64Size(encoded: string): number {
  const padding = /=*$/.exec(encoded)?.[0].length ?? 0;
  return (encoded.length / BASE64_CHARS_PER_GROUP) * BYTES_PER_GROUP - padding;
}

export function attachmentMatchesContentType(contentType: string, encoded: string): boolean {
  const signature = SIGNATURES[contentType];
  if (!signature || encoded.length === 0) {
    return false;
  }
  const head = Buffer.from(encoded.slice(0, SIGNATURE_PROBE_BASE64_LENGTH), 'base64');
  return head.toString('hex').startsWith(signature);
}
