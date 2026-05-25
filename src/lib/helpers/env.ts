const DEV_STAGING_URL_MARKERS = ['staging.', 'test.', 'localhost', '127.0.0.1'];

function siteUrl(): string {
  return process.env.NEXT_PUBLIC_SITE_URL ?? '';
}

function urlIndicatesDevOrStaging(url: string): boolean {
  return DEV_STAGING_URL_MARKERS.some((marker) => url.includes(marker));
}

export function isDevOrStagingEnv(): boolean {
  if (process.env.NODE_ENV !== 'production') {
    return true;
  }
  return urlIndicatesDevOrStaging(siteUrl());
}
