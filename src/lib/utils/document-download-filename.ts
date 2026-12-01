const EXTENSIONS_BY_MIME_TYPE: Record<string, string[]> = {
  'application/pdf': ['pdf'],
  'application/msword': ['doc'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['docx'],
  'application/vnd.ms-excel': ['xls'],
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['xlsx'],
  'image/jpeg': ['jpg', 'jpeg'],
  'image/jpg': ['jpg', 'jpeg'],
  'image/png': ['png'],
  'image/webp': ['webp'],
  'image/heic': ['heic', 'heif'],
  'image/heif': ['heic', 'heif'],
};

const KNOWN_DOCUMENT_EXTENSIONS = new Set(Object.values(EXTENSIONS_BY_MIME_TYPE).flat());
const TRAILING_EXTENSION_PATTERN = /\.([a-z0-9]+)$/i;

function normalizeMimeType(mimeType: string): string {
  return mimeType.split(';')[0].trim().toLowerCase();
}

function trailingExtension(name: string): string | null {
  const match = TRAILING_EXTENSION_PATTERN.exec(name);
  return match ? match[1].toLowerCase() : null;
}

function stripTrailingExtension(name: string): string {
  return name.replace(TRAILING_EXTENSION_PATTERN, '');
}

/**
 * Resolves the filename a downloaded document should get. The stored document
 * name is a free label: it may lack an extension, or still carry the extension
 * of a file that was later overwritten with another type. The stored MIME type
 * is the source of truth; unknown or generic types leave the name untouched.
 */
export function resolveDownloadFilename(documentName: string, mimeType: string): string {
  const acceptedExtensions = EXTENSIONS_BY_MIME_TYPE[normalizeMimeType(mimeType)];
  if (!acceptedExtensions) {
    return documentName;
  }
  const currentExtension = trailingExtension(documentName);
  if (currentExtension && acceptedExtensions.includes(currentExtension)) {
    return documentName;
  }
  const baseName =
    currentExtension && KNOWN_DOCUMENT_EXTENSIONS.has(currentExtension)
      ? stripTrailingExtension(documentName)
      : documentName;
  return `${baseName}.${acceptedExtensions[0]}`;
}
