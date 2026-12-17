import { describe, expect, it } from 'vitest';

import { resolveSiteReturnBase } from '@/lib/services/sites/site-return-url';

// Card #756: the provider sends the visitor back to {return_base_url}/booking/…
// on the client site. Only an origin of the site's base_urls is accepted.

const BASE_URLS = ['https://test.demotravel.nl', 'http://localhost:4321'];

describe('resolveSiteReturnBase', () => {
  it.each([
    ['https://test.demotravel.nl', 'https://test.demotravel.nl'],
    ['https://test.demotravel.nl/', 'https://test.demotravel.nl'],
    ['https://TEST.demotravel.nl/nl', 'https://test.demotravel.nl/nl'],
    ['https://test.demotravel.nl/nl/reizen/', 'https://test.demotravel.nl/nl/reizen'],
    ['https://test.demotravel.nl:443/nl', 'https://test.demotravel.nl/nl'],
    ['http://localhost:4321', 'http://localhost:4321'],
  ])('accepts %s as %s', (raw, expected) => {
    expect(resolveSiteReturnBase(raw, BASE_URLS)).toBe(expected);
  });

  it.each([
    ['another host', 'https://evil.example'],
    ['a look-alike host', 'https://test.demotravel.nl.evil.example'],
    ['a sub-domain of a base URL', 'https://x.test.demotravel.nl'],
    ['http for a public host', 'http://test.demotravel.nl'],
    ['another port', 'https://test.demotravel.nl:8443'],
    ['a query', 'https://test.demotravel.nl/nl?x=1'],
    ['an empty query', 'https://test.demotravel.nl/nl?'],
    ['a fragment', 'https://test.demotravel.nl/nl#top'],
    ['credentials', 'https://user:pass@test.demotravel.nl'],
    ['a javascript URL', 'javascript:alert(1)'],
    ['a relative path', '/booking'],
    ['a protocol-relative URL', '//test.demotravel.nl'],
    ['encoded path characters', 'https://test.demotravel.nl/%2e%2e/x'],
    ['a backslash', 'https://test.demotravel.nl\\@evil.example'],
    ['whitespace', ' https://test.demotravel.nl'],
    ['not a URL', 'nope'],
  ])('refuses %s', (_label, raw) => {
    expect(resolveSiteReturnBase(raw, BASE_URLS)).toBeNull();
  });

  it('refuses everything when the site has no base URLs', () => {
    expect(resolveSiteReturnBase('https://test.demotravel.nl', [])).toBeNull();
  });

  it('allows http only for localhost and 127.0.0.1', () => {
    expect(resolveSiteReturnBase('http://127.0.0.1:3000', ['http://127.0.0.1:3000'])).toBe(
      'http://127.0.0.1:3000',
    );
    expect(resolveSiteReturnBase('http://site.test', ['http://site.test'])).toBeNull();
  });
});
