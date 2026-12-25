// Card #819: the host of the pictures in a mail of an app login. A stored Supabase storage URL,
// or the base of the mail assets, moves to the app's own api_host, which forwards to the same
// project. Without an api_host, and for any address that is not our storage, the URL stays.
// Same rule as the backend (_shared/email/image-host.ts).

const SUPABASE_HOST = /^[a-z0-9]+\.supabase\.co$/;
/** The custom API host of production: logos are stored with it. */
const PRODUCTION_API_HOST = 'api.rihlaah.com';
const STORAGE_PATH = '/storage/v1/';

function parseUrl(url: string | undefined): URL | null {
  return url && URL.canParse(url) ? new URL(url) : null;
}

/** This project's own hosts: the project URL and the override for mail assets. */
function isStorageHost(host: string): boolean {
  if (SUPABASE_HOST.test(host) || host === PRODUCTION_API_HOST) {
    return true;
  }
  return [process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.EMAIL_ASSETS_BASE_URL].some(
    (url) => parseUrl(url)?.host === host,
  );
}

export function withApiHost(url: string, apiHost: string | null): string {
  const parsed = apiHost ? parseUrl(url) : null;
  if (!parsed || !parsed.pathname.startsWith(STORAGE_PATH) || !isStorageHost(parsed.host)) {
    return url;
  }
  return `https://${apiHost}${parsed.pathname}${parsed.search}`;
}
