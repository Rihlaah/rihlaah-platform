export const APP_NOT_OPENED_LABEL = 'Nog niet geopend';

export function formatAppVersion(appVersion: string | null | undefined): string {
  const trimmedVersion = appVersion?.trim();
  return trimmedVersion ? trimmedVersion : APP_NOT_OPENED_LABEL;
}
