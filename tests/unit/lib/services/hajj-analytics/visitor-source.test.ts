import { describe, expect, it } from 'vitest';

import { classifyVisitorSource } from '@/lib/services/hajj-analytics/visitor-source';

// Card #687: utm_source first, then the referrer host.

const OWN = ['app.rihlaah.com'];

function classify(
  referrerHost: string | null,
  utmSource: string | null = null,
  websiteHost?: string,
) {
  return classifyVisitorSource({ utmSource, referrerHost, ownHosts: OWN, websiteHost });
}

describe('classifyVisitorSource', () => {
  it.each([
    [null, 'direct'],
    ['', 'direct'],
    ['app.rihlaah.com', 'direct'],
    ['wa.me', 'whatsapp'],
    ['api.whatsapp.com', 'whatsapp'],
    ['web.whatsapp.com', 'whatsapp'],
    ['www.google.nl', 'google'],
    ['google.com', 'google'],
    ['l.instagram.com', 'social'],
    ['m.facebook.com', 'social'],
    ['t.co', 'social'],
    ['www.tiktok.com', 'social'],
    ['lnkd.in', 'social'],
    ['example.org', 'other'],
  ])('maps referrer %s to %s', (host, expected) => {
    expect(classify(host)).toBe(expected);
  });

  it('lets utm_source win over the referrer', () => {
    expect(classify('www.google.nl', 'whatsapp')).toBe('whatsapp');
    expect(classify(null, 'Instagram')).toBe('social');
    expect(classify(null, 'newsletter')).toBe('other');
  });

  it('recognises the organization website when it is known', () => {
    expect(classify('www.celebrityhajj.nl', null, 'celebrityhajj.nl')).toBe('website');
    expect(classify('celebrityhajj.nl')).toBe('other');
  });

  it('does not take a look-alike host for google or whatsapp', () => {
    expect(classify('notgoogle.com')).toBe('other');
    expect(classify('whatsapp.com.evil.test')).toBe('other');
  });
});
