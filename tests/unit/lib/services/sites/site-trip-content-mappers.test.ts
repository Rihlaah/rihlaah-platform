import { describe, expect, it } from 'vitest';

import {
  toSiteCovers,
  toSiteFaq,
  toSiteGalleryImageUrls,
} from '@/lib/services/sites/site-trip-content-mappers';

// Card #757: cover photos, gallery photos and the FAQ group of a trip page.

describe('toSiteCovers', () => {
  it('answers the ordered list and the first one as the main cover', () => {
    expect(
      toSiteCovers({ header_image_urls: ['a.jpg', 'b.jpg'], header_image_url: 'a.jpg' }),
    ).toEqual({ cover_image_urls: ['a.jpg', 'b.jpg'], cover_image_url: 'a.jpg' });
  });

  it('counts a trip with only the old single cover as a list of one', () => {
    expect(toSiteCovers({ header_image_url: 'old.jpg' })).toEqual({
      cover_image_urls: ['old.jpg'],
      cover_image_url: 'old.jpg',
    });
  });

  it('answers an empty list and null when there is no cover', () => {
    expect(toSiteCovers({ header_image_url: '', header_image_urls: [] })).toEqual({
      cover_image_urls: [],
      cover_image_url: null,
    });
    expect(toSiteCovers({})).toEqual({ cover_image_urls: [], cover_image_url: null });
  });

  it('only answers non-empty strings', () => {
    expect(toSiteCovers({ header_image_urls: ['a.jpg', '', null, 5, '  '] })).toEqual({
      cover_image_urls: ['a.jpg'],
      cover_image_url: 'a.jpg',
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
