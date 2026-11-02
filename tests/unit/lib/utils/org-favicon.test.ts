import { describe, expect, it } from 'vitest';

import { buildOrgFaviconIcons, orgFaviconMetadata } from '@/lib/utils/org-favicon';

const MAX_FAVICON_URL_LENGTH = 500;
const TOO_LONG_PATH = `/${'a'.repeat(MAX_FAVICON_URL_LENGTH)}.png`;

describe('buildOrgFaviconIcons', () => {
  it('maps a site-relative PNG to an icon plus an apple touch icon', () => {
    expect(buildOrgFaviconIcons('/favicons/celebrity-hajj.png')).toEqual({
      icon: [{ url: '/favicons/celebrity-hajj.png', type: 'image/png' }],
      apple: [{ url: '/favicons/celebrity-hajj.png' }],
    });
  });

  it('maps a site-relative SVG to an icon only', () => {
    expect(buildOrgFaviconIcons('/favicons/demo-travels.svg')).toEqual({
      icon: [{ url: '/favicons/demo-travels.svg', type: 'image/svg+xml' }],
    });
  });

  it('maps an https ICO URL and derives the type from its pathname', () => {
    const url = 'https://example.supabase.co/storage/v1/object/public/branding/favicon.ICO?v=2';
    expect(buildOrgFaviconIcons(url)).toEqual({ icon: [{ url, type: 'image/x-icon' }] });
  });

  it.each([
    ['javascript:alert(1)'],
    ['data:image/png;base64,AAAA'],
    ['//evil.com/x.png'],
    ['http://example.com/x.png'],
    ['favicons/x.png'],
    ['/favicons/x y.png'],
    ['/x.png"><script>alert(1)</script>'],
    [TOO_LONG_PATH],
  ])('rejects the unsafe or malformed value %s', (url) => {
    expect(buildOrgFaviconIcons(url)).toBeUndefined();
  });

  it.each([['/favicons/x.gif'], ['/favicons/x'], ['https://example.com/'], ['/favicons/x.png.js']])(
    'rejects the unsupported extension of %s',
    (url) => {
      expect(buildOrgFaviconIcons(url)).toBeUndefined();
    },
  );

  it.each([[null], [undefined], ['']])('returns undefined for %s', (url) => {
    expect(buildOrgFaviconIcons(url)).toBeUndefined();
  });
});

describe('orgFaviconMetadata', () => {
  it('wraps the icons in a metadata fragment', () => {
    expect(orgFaviconMetadata('/favicons/demo-travels.svg')).toEqual({
      icons: { icon: [{ url: '/favicons/demo-travels.svg', type: 'image/svg+xml' }] },
    });
  });

  it('returns an empty fragment without a favicon', () => {
    expect(orgFaviconMetadata(null)).toEqual({});
  });
});
