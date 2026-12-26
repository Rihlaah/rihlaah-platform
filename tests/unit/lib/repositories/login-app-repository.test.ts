import { beforeEach, describe, expect, it, vi } from 'vitest';

import { findAppOfLogin } from '@/lib/repositories/login-app-repository';

// Card #819: a stored account pages address that breaks the rule counts as missing, so no link is
// ever built from it. Same list as the backend (tests/unit/auth-flows/account-pages-urls.ts).

const rpc = vi.hoisted(() => vi.fn());
vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: () => ({ rpc }) }));

// The longest host label and the longest address the rule allows.
const MAX_LABEL = 63;
const TOO_LONG_LABEL = 64;
const LONG_HOST_LABEL = 60;
const LONG_HOST_LABELS = 5;
const MAX_URL = 2048;

const label = (length: number) => 'a'.repeat(length);

const ACCOUNT_PAGES_URLS = {
  good: [
    'https://demotravel.nl',
    'https://demotravel.nl/',
    'https://www.demo-travel.nl/account/',
    'https://demotravel.nl:8443/account',
    'https://demotravel.nl:65535',
    'https://DemoTravel.nl/nl/account',
    'https://3reizen.nl/a%20b',
    'https://xn--reisbro-n2a.nl/konto',
    'https://xn--mnchen-3ya.de/account',
    'https://XN--MNCHEN-3YA.de/account',
    `https://${label(MAX_LABEL)}.nl/`,
    'https://localhost/account',
  ],
  bad: [
    '',
    'demotravel.nl',
    'http://demotravel.nl',
    'https://',
    'https:///account',
    'https://demotravel.nl:99999/a',
    'https://demotravel.nl:65536',
    'https://demotravel.nl:0/a',
    'https://demotravel.nl:/a',
    'https://demotravel.nl:443443',
    'https://a..b/x',
    'https://.nl/x',
    'https://demotravel.nl./x',
    'https://-demo.nl',
    'https://demo-.nl',
    'https://demo_travel.nl',
    `https://${label(TOO_LONG_LABEL)}.nl/`,
    `https://${Array(LONG_HOST_LABELS).fill(label(LONG_HOST_LABEL)).join('.')}.nl`,
    'https://1.2.3.999/x',
    'https://1.2.3.4/x',
    'https://demo.123/x',
    'https://demo.0x1/x',
    'https://[::1]/x',
    'https://user@demotravel.nl',
    'https://user:secret@demotravel.nl/a',
    'https://demotravel.nl/a?b=1',
    'https://demotravel.nl?b',
    'https://demotravel.nl/#a',
    'https://demotravel.nl/a b',
    'https://demotravel.nl/a\nb',
    ' https://demotravel.nl',
    'https://demotravel.nl\n',
    'https://demotravel.nl\\evil.example',
    'https://demotravel.nl/"x',
    `https://demotravel.nl/${label(MAX_URL)}`,
  ],
};

async function readPagesUrl(stored: string) {
  rpc.mockResolvedValue({
    data: { app_id: 'demotravel', app_name: 'Demo Travel', account_pages_url: stored },
    error: null,
  });
  return (await findAppOfLogin('auth-1'))?.accountPagesUrl;
}

beforeEach(() => vi.clearAllMocks());

describe('the account pages address of an app login', () => {
  it.each(ACCOUNT_PAGES_URLS.good)('is used: %s', async (url) => {
    expect(await readPagesUrl(url)).toBe(url);
  });

  // Malformed punycode passes the SQL rule. The edge functions refuse it, and so must this server
  // on every Node version: the URL parser of newer Node accepts it.
  const badPunycode = [
    'https://xn--a.nl/x',
    'https://www.xn--a.example',
    'https://xn--0.nl',
    'https://xn--ab.nl',
  ];

  it.each([...ACCOUNT_PAGES_URLS.bad, ...badPunycode])('is missing: %j', async (url) => {
    expect(await readPagesUrl(url)).toBeNull();
  });
});
