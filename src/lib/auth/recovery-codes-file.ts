// Card #691: handing the recovery codes to the user (clipboard or a text file).
// The codes only live in component state; nothing here stores them.

const FILE_NAME = 'rihlaah-herstelcodes.txt';
const FILE_HEADER =
  'Rihlaah herstelcodes. Elke code werkt één keer. Bewaar dit bestand op een veilige plek.';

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

export function downloadRecoveryCodes(codes: readonly string[]): void {
  const content = `${FILE_HEADER}\n\n${recoveryCodesAsText(codes)}\n`;
  const url = URL.createObjectURL(new Blob([content], { type: 'text/plain' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = FILE_NAME;
  link.click();
  URL.revokeObjectURL(url);
}
