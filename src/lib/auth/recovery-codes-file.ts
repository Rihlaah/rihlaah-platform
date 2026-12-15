// Card #691: handing the recovery codes to the user (clipboard or a text file).
// The codes only live in component state; nothing here stores them.

import { dutchText } from '@/lib/i18n/dutch-text';

const FILE_NAME = 'rihlaah-herstelcodes.txt';
// Card #703: the header is in the language of the screen; the Dutch text is the default.
const DEFAULT_FILE_HEADER = dutchText('profile')('twoFactor.recovery.fileHeader');

export function recoveryCodesAsText(codes: readonly string[]): string {
  return codes.join('\n');
}

export async function copyRecoveryCodes(codes: readonly string[]): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(recoveryCodesAsText(codes));
    return true;
  } catch {
    return false;
  }
}

export function downloadRecoveryCodes(
  codes: readonly string[],
  header: string = DEFAULT_FILE_HEADER,
): void {
  const content = `${header}\n\n${recoveryCodesAsText(codes)}\n`;
  const url = URL.createObjectURL(new Blob([content], { type: 'text/plain' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = FILE_NAME;
  link.click();
  URL.revokeObjectURL(url);
}
