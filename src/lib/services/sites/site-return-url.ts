// Card #756 (CONTRACT §4, checkout `return_base_url`): the payment provider
// sends the visitor back to `{base}/booking/success|cancel|return?...` on the
// client site. The base must be https (http only for localhost/127.0.0.1),
// its origin must be one of the site's base_urls, it may carry a plain path
// prefix, and nothing else: no credentials, query, fragment, encoded or
// unusual characters. The answer is normalised without a trailing slash.

const MAX_RETURN_URL_LENGTH = 2048;
const FORBIDDEN_CHARACTERS = /[\s\\?#%]/;
const SAFE_PATH = /^(\/[A-Za-z0-9._~-]+)*\/?$/;
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1']);
const TRAILING_SLASHES = /\/+$/;

function parseUrl(value: string): URL | null {
  try {
    return new URL(value);
  } catch {
    return null;
  }
}

function isAllowedScheme(url: URL): boolean {
  return url.protocol === 'https:' || (url.protocol === 'http:' && LOCAL_HOSTS.has(url.hostname));
}

function isPlainBase(url: URL): boolean {
  return !url.username && !url.password && isAllowedScheme(url) && SAFE_PATH.test(url.pathname);
}

function allowedOrigins(baseUrls: string[]): Set<string> {
  const origins = baseUrls.map((entry) => parseUrl(entry)?.origin ?? null);
  return new Set(origins.filter((origin): origin is string => origin !== null));
}

/** The normalised return base, or null when the site may not use it. */
export function resolveSiteReturnBase(raw: string, baseUrls: string[]): string | null {
  if (raw.length > MAX_RETURN_URL_LENGTH || FORBIDDEN_CHARACTERS.test(raw)) {
    return null;
  }
  const url = parseUrl(raw);
  if (!url || !isPlainBase(url) || !allowedOrigins(baseUrls).has(url.origin)) {
    return null;
  }
  return `${url.origin}${url.pathname.replace(TRAILING_SLASHES, '')}`;
}
