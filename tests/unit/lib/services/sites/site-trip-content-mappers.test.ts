import { describe, expect, it } from 'vitest';

import {
  toSiteCovers,
  toSiteFaq,
  toSiteGalleryImageUrls,
} from '@/lib/services/sites/site-trip-content-mappers';

// Card #757: cover photos, gallery photos and the FAQ group of a trip page.

// The rule of the trip cover photo, shared with the single `cover_image_url`: the
// photos of the trip's information dialog (the trip's own settings, else the
// organisation's), else the organisation's header image, else none.
const A_NUMBER = 5;

describe('toSiteCovers', () => {
  const noOrganization = null;
  const orgWithHeader = { branding_header_image_url: 'https://cdn.test/org-header.webp' };

  it('answers the ordered list and the first one as the main cover', () => {
    expect(
      toSiteCovers(
        { header_image_urls: ['a.jpg', 'b.jpg'], header_image_url: 'a.jpg' },
        orgWithHeader,
      ),
    ).toEqual({ cover_image_urls: ['a.jpg', 'b.jpg'], cover_image_url: 'a.jpg' });
  });

  it('counts a trip with only the old single cover as a list of one', () => {
    expect(toSiteCovers({ header_image_url: 'old.jpg' }, noOrganization)).toEqual({
      cover_image_urls: ['old.jpg'],
      cover_image_url: 'old.jpg',
    });
  });

  it('only answers non-empty strings', () => {
    expect(
      toSiteCovers({ header_image_urls: ['a.jpg', '', null, A_NUMBER, '  '] }, noOrganization),
    ).toEqual({ cover_image_urls: ['a.jpg'], cover_image_url: 'a.jpg' });
  });

  it.each([[{}], [{ header_image_url: ' ', header_image_urls: [] }], [null]])(
    'falls back to the header image of the organisation for %j',
    (modalConfig) => {
      expect(toSiteCovers(modalConfig, orgWithHeader)).toEqual({
        cover_image_urls: ['https://cdn.test/org-header.webp'],
        cover_image_url: 'https://cdn.test/org-header.webp',
      });
    },
  );

  it.each([
    [noOrganization],
    [{ branding_header_image_url: null }],
    [{ branding_header_image_url: ' ' }],
  ])('answers an empty list and null when nothing is set (organisation %j)', (organization) => {
    expect(toSiteCovers({}, organization)).toEqual({
      cover_image_urls: [],
      cover_image_url: null,
    });
  });
});

describe('toSiteGalleryImageUrls', () => {
  it('answers the ordered list of non-empty strings', () => {
    expect(toSiteGalleryImageUrls({ gallery_image_urls: ['g1.jpg', '', 'g2.jpg', 1] })).toEqual([
      'g1.jpg',
      'g2.jpg',
    ]);
  });

  it('answers an empty list when there is none', () => {
    expect(toSiteGalleryImageUrls({})).toEqual([]);
    expect(toSiteGalleryImageUrls(null)).toEqual([]);
  });
});

describe('toSiteFaq category', () => {
  it('answers the trimmed group, or null without one', () => {
    expect(
      toSiteFaq([
        { question: 'A?', answer: 'a', category: ' Betalen ' },
        { question: 'B?', answer: 'b', category: '' },
        { question: 'C?', answer: 'c', category: null },
        { question: 'D?', answer: 'd' },
        { question: 'E?', answer: 'e', category: 7 },
      ]).map((item) => item.category),
    ).toEqual(['Betalen', null, null, null, null]);
  });

  it('keeps the question and answer as before', () => {
    expect(toSiteFaq([{ vraag: 'Visum?', antwoord: '<b>Ja</b>', category: 'Praktisch' }])).toEqual([
      { question: 'Visum?', answer_html: '<b>Ja</b>', category: 'Praktisch' },
    ]);
  });
});
