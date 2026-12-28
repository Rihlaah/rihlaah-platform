import 'server-only';

import { readFileSync } from 'node:fs';
import path from 'node:path';

import type { jsPDF } from 'jspdf';

/**
 * The invoice page in the app renders in Arial (`body` in globals.css), so the
 * PDF embeds Liberation Sans: the same metrics as Arial, under the SIL Open
 * Font License 1.1 (public/fonts/invoice/LICENSE-LiberationSans.txt).
 *
 * The files are read from disk at runtime; next.config.ts lists this folder in
 * `outputFileTracingIncludes` for every route that renders an invoice PDF.
 */
export const INVOICE_FONT_FAMILY = 'InvoiceSans';

export const INVOICE_FONT_DIRECTORY = 'public/fonts/invoice';

const FONT_FILES = [
  { style: 'normal', file: 'LiberationSans-Regular.ttf' },
  { style: 'bold', file: 'LiberationSans-Bold.ttf' },
  { style: 'italic', file: 'LiberationSans-Italic.ttf' },
] as const;

const base64ByFile = new Map<string, string>();

function fontBase64(file: string): string {
  const cached = base64ByFile.get(file);
  if (cached) {
    return cached;
  }
  const absolutePath = path.join(process.cwd(), INVOICE_FONT_DIRECTORY, file);
  const base64 = readFileSync(absolutePath).toString('base64');
  base64ByFile.set(file, base64);
  return base64;
}

/** Adds the regular, bold and italic invoice font to the document. */
export function registerInvoiceFonts(doc: jsPDF): void {
  for (const { style, file } of FONT_FILES) {
    doc.addFileToVFS(file, fontBase64(file));
    doc.addFont(file, INVOICE_FONT_FAMILY, style);
  }
}
