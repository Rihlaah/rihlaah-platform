import { toASCII } from 'tr46';

// Card #819: an address that account links can be built from. Same rule as the backend
// (_shared/auth/account-pages.ts) and, but for malformed punycode (xn--), SQL
// client_app_https_url_valid(): https, a host name whose last label starts with a letter (so no
// IP address), a port from 1 to 65535, no user info, query or fragment.

const MAX_URL_LENGTH = 2048;
const MAX_HOST_LENGTH = 253;
const MAX_PORT = 65535;
const ACCOUNT_PAGES_URL =
  /^https:\/\/((?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)*[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?)(?::([0-9]{1,5}))?(?:\/[^\t\n\v\f\r "<>\\?#]*)?$/i;

// The host rule of the URL standard. Not `new URL()`: whether it judges punycode depends on the
// Node version.
function isDomainName(host: string): boolean {
  const options = { checkBidi: true, checkJoiners: true };
  return toASCII(host, options) !== null;
}

function isPort(port: string): boolean {
  return Number(port) >= 1 && Number(port) <= MAX_PORT;
}

export function isAccountPagesUrl(url: string): boolean {
  const [, host, port] = ACCOUNT_PAGES_URL.exec(url) ?? [];
  if (!host || host.length > MAX_HOST_LENGTH || url.length > MAX_URL_LENGTH) {
    return false;
  }
  return (port === undefined || isPort(port)) && isDomainName(host);
}
