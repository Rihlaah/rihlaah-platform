// Card #683: saves a ready Nusuk file on the visitor's device, as if they clicked a download link.
// Browser only; nothing leaves the device.

// Long enough for every browser to start the download before the object URL is released.
const REVOKE_DELAY_MS = 30_000;

export function downloadFile(file: Blob, fileName: string): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS);
}

/** The same file under the name it is saved as. */
export function withFileName(file: File, fileName: string): File {
  return file.name === fileName ? file : new File([file], fileName, { type: file.type });
}
