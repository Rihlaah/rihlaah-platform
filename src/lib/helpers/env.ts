const DEV_STAGING_URL_MARKERS = ['staging.', 'test.', 'localhost', '127.0.0.1'];
const DEV_ONLY_URL_MARKERS = ['test.', 'localhost', '127.0.0.1'];

function siteUrl(): string {
  return process.env.NEXT_PUBLIC_SITE_URL ?? '';
}

function urlMatchesAny(url: string, markers: readonly string[]): boolean {
  return markers.some((marker) => url.includes(marker));
}

export function isDevOrStagingEnv(): boolean {
  if (process.env.NODE_ENV !== 'production') {
    return true;
  }
  return urlMatchesAny(siteUrl(), DEV_STAGING_URL_MARKERS);
}

export function isDevEnv(): boolean {
  if (process.env.NODE_ENV !== 'production') {
    return true;
  }
  return urlMatchesAny(siteUrl(), DEV_ONLY_URL_MARKERS);
}
