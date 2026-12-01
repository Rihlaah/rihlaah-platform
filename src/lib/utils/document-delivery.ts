export const OBJECT_URL_LIFETIME_MS = 60_000;

/** Triggers a browser download of an object URL through a temporary anchor. */
export function downloadObjectUrl(objectUrl: string, filename: string): void {
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

/** Revokes an object URL after a grace period so the browser can finish using it. */
export function revokeObjectUrlLater(objectUrl: string): void {
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), OBJECT_URL_LIFETIME_MS);
}
