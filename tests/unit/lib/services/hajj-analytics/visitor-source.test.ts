import { describe, expect, it } from 'vitest';

import { classifyVisitorSource } from '@/lib/services/hajj-analytics/visitor-source';

// Card #687: utm_source first, then the referrer (same page, own website, Rihlaah, others).

const HAJJ_PATH = '/hadj/celebrityhajj/2027';

interface Visit {
  page?: string;
  pagePath?: string;
  referrer?: string | null;
  referrerPath?: string;
  utm?: string | null;
  websiteHost?: string | null;
}

function classify(visit: Visit) {
  return classifyVisitorSource({
    utmSource: visit.utm ?? null,
    referrerHost: visit.referrer ?? null,
    referrerPath: visit.referrerPath ?? '/',
    pageHost: visit.page ?? 'book.rihlaah.com',
    pagePath: visit.pagePath ?? HAJJ_PATH,
    websiteHost: visit.websiteHost,
  });
}

describe('classifyVisitorSource', () => {
  it.each([
    [null, 'direct'],
    ['', 'direct'],
    ['app.rihlaah.com', 'direct'],
    ['test.book.rihlaah.com', 'direct'],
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
  ])('maps referrer %s to %s', (referrer, expected) => {
    expect(classify({ referrer })).toBe(expected);
  });

  it('lets utm_source win over the referrer', () => {
    expect(classify({ referrer: 'www.google.nl', utm: 'whatsapp' })).toBe('whatsapp');
    expect(classify({ utm: 'Instagram' })).toBe('social');
    expect(classify({ utm: 'newsletter' })).toBe('other');
  });

  it('lets utm_source win over a website referrer', () => {
    const visit = { referrer: 'www.celebrityhajj.nl', websiteHost: 'product.celebrityhajj.nl' };
    expect(classify({ ...visit, utm: 'whatsapp' })).toBe('whatsapp');
  });

  it('counts the site of the custom domain as website, also with www or a subdomain', () => {
    const websiteHost = 'product.celebrityhajj.nl';
    expect(classify({ referrer: 'www.celebrityhajj.nl', websiteHost })).toBe('website');
    expect(classify({ referrer: 'celebrityhajj.nl', websiteHost })).toBe('website');
  });

  it('counts a referrer on the own domain as website when the page is served there', () => {
    const proxy = { page: 'celebrityhajj.nl', referrer: 'celebrityhajj.nl' };
    expect(classify({ ...proxy, referrerPath: '/umrah' })).toBe('website');
  });

  it('treats a reload on the same page as direct', () => {
    const proxy = { page: 'celebrityhajj.nl', referrer: 'celebrityhajj.nl' };
    expect(classify({ ...proxy, referrerPath: HAJJ_PATH })).toBe('direct');
  });

  it('treats Rihlaah hosts as direct and an unknown blog as other', () => {
    expect(classify({ referrer: 'app.rihlaah.com' })).toBe('direct');
    expect(classify({ referrer: 'test.book.rihlaah.com' })).toBe('direct');
    expect(classify({ referrer: 'someotherblog.nl' })).toBe('other');
  });

  it('does not count the own website as website without a known domain', () => {
    expect(classify({ referrer: 'www.celebrityhajj.nl' })).toBe('other');
  });

  it('treats localhost as direct', () => {
    const local = { page: 'localhost:3000', referrer: 'localhost:3000' };
    expect(classify({ ...local, referrerPath: '/other' })).toBe('direct');
  });

  it('does not take a look-alike host for google or whatsapp', () => {
    expect(classify({ referrer: 'notgoogle.com' })).toBe('other');
    expect(classify({ referrer: 'whatsapp.com.evil.test' })).toBe('other');
  });
});
