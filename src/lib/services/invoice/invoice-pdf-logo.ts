import 'server-only';

export interface InvoicePdfLogo {
  data: Uint8Array;
  format: 'PNG' | 'JPEG';
}

const LOGO_TIMEOUT_MS = 5000;
const LOGO_MAX_BYTES = 2_097_152;
const PNG_SIGNATURE = '89504e47';
const JPEG_SIGNATURE = 'ffd8ff';

function startsWith(bytes: Uint8Array, signature: string): boolean {
  return Buffer.from(bytes.subarray(0, signature.length / 2)).toString('hex') === signature;
}

function detectFormat(bytes: Uint8Array): InvoicePdfLogo['format'] | null {
  if (startsWith(bytes, PNG_SIGNATURE)) {
    return 'PNG';
  }
  return startsWith(bytes, JPEG_SIGNATURE) ? 'JPEG' : null;
}

/** Only logos in this project's own public storage are fetched (no SSRF). */
export function isOwnStorageUrl(url: string): boolean {
  const projectUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!projectUrl) {
    return false;
  }
  return url.startsWith(`${projectUrl.replace(/\/$/, '')}/storage/v1/object/public/`);
}

/**
 * The organization's logo for the invoice PDF, or null when there is none or
 * it cannot be read: the PDF then shows the company name, like the app does.
 */
export async function loadInvoiceLogo(url: string | null): Promise<InvoicePdfLogo | null> {
  if (!url || !isOwnStorageUrl(url)) {
    return null;
  }
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(LOGO_TIMEOUT_MS) });
    if (!response.ok) {
      return null;
    }
    const data = new Uint8Array(await response.arrayBuffer());
    const format = data.length <= LOGO_MAX_BYTES ? detectFormat(data) : null;
    return format ? { data, format } : null;
  } catch {
    return null;
  }
}
