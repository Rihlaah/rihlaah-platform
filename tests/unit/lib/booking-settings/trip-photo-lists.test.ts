import { describe, expect, it } from 'vitest';

import {
  addImageUrls,
  allPhotoUrlsIn,
  MAX_COVER_PHOTOS,
  MAX_GALLERY_PHOTOS,
  moveImageUrl,
  readCoverImageUrls,
  readGalleryImageUrls,
  removeImageUrlAt,
  slotsLeft,
  withCoverImageUrls,
  withGalleryImageUrls,
  withUpdatedModalConfig,
} from '@/lib/booking-settings/trip-photo-lists';

// Card #757: a trip keeps several cover photos and gallery photos in its
// modal config. The first cover stays in the old single field.

const A_NUMBER = 4;
const COVER_LIMIT = 16;
const GALLERY_LIMIT = 24;
const ROOMY = 9;
const THREE_SLOTS = 3;
const EIGHT_SLOTS = 8;
const SIX_LEFT = 6;
const PAST_THE_END = 5;

describe('readCoverImageUrls', () => {
  it('reads the ordered list', () => {
    expect(readCoverImageUrls({ header_image_urls: ['a.jpg', 'b.jpg'] })).toEqual([
      'a.jpg',
      'b.jpg',
    ]);
  });

  it('counts a trip with only the old single field as a list of one', () => {
    expect(readCoverImageUrls({ header_image_url: 'old.jpg' })).toEqual(['old.jpg']);
  });

  it('prefers the list over the old field', () => {
    expect(
      readCoverImageUrls({ header_image_urls: ['a.jpg'], header_image_url: 'old.jpg' }),
    ).toEqual(['a.jpg']);
  });

  it('falls back to the old field when the list is empty or holds no usable entry', () => {
    expect(readCoverImageUrls({ header_image_urls: [], header_image_url: 'old.jpg' })).toEqual([
      'old.jpg',
    ]);
    expect(
      readCoverImageUrls({ header_image_urls: ['', '  ', A_NUMBER], header_image_url: 'old.jpg' }),
    ).toEqual(['old.jpg']);
  });

  it('keeps only non-empty strings, trimmed', () => {
    expect(
      readCoverImageUrls({ header_image_urls: [' a.jpg ', '', null, A_NUMBER, 'b.jpg'] }),
    ).toEqual(['a.jpg', 'b.jpg']);
  });

  it.each([[null], [undefined], ['text'], [[]], [{}], [{ header_image_urls: 'a.jpg' }]])(
    'gives an empty list for %j',
    (config) => {
      expect(readCoverImageUrls(config)).toEqual([]);
    },
  );
});

describe('readGalleryImageUrls', () => {
  it('reads the ordered list of non-empty strings', () => {
    expect(readGalleryImageUrls({ gallery_image_urls: ['a.jpg', '', 'b.jpg', A_NUMBER] })).toEqual([
      'a.jpg',
      'b.jpg',
    ]);
  });

  it.each([[null], [undefined], [{}], [{ gallery_image_urls: 'a.jpg' }]])(
    'gives an empty list for %j',
    (config) => {
      expect(readGalleryImageUrls(config)).toEqual([]);
    },
  );
});

describe('withCoverImageUrls', () => {
  it('stores the list and keeps the old field equal to the first entry', () => {
    expect(withCoverImageUrls({ promotion_label: 'Deal' }, ['a.jpg', 'b.jpg'])).toEqual({
      promotion_label: 'Deal',
      header_image_urls: ['a.jpg', 'b.jpg'],
      header_image_url: 'a.jpg',
    });
  });

  it('moves the old field along when the first entry changes', () => {
    const config = { header_image_urls: ['a.jpg', 'b.jpg'], header_image_url: 'a.jpg' };

    expect(withCoverImageUrls(config, ['b.jpg', 'a.jpg']).header_image_url).toBe('b.jpg');
  });

  it('removes the old field when the list is empty', () => {
    const result = withCoverImageUrls({ header_image_url: 'a.jpg', text_field_1: 'x' }, []);

    expect(result).toEqual({ text_field_1: 'x', header_image_urls: [] });
    expect('header_image_url' in result).toBe(false);
  });

  it('does not change the config it was given', () => {
    const config = { header_image_url: 'a.jpg' };

    withCoverImageUrls(config, ['b.jpg']);

    expect(config).toEqual({ header_image_url: 'a.jpg' });
  });

  it('starts from an empty config', () => {
    expect(withCoverImageUrls(undefined, ['a.jpg'])).toEqual({
      header_image_urls: ['a.jpg'],
      header_image_url: 'a.jpg',
    });
  });
});

describe('withGalleryImageUrls', () => {
  it('stores the list and leaves the other keys alone', () => {
    expect(withGalleryImageUrls({ text_field_1: 'x' }, ['g1.jpg', 'g2.jpg'])).toEqual({
      text_field_1: 'x',
      gallery_image_urls: ['g1.jpg', 'g2.jpg'],
    });
  });

  it('stores an empty list when the last photo is removed', () => {
    expect(withGalleryImageUrls({ gallery_image_urls: ['g1.jpg'] }, [])).toEqual({
      gallery_image_urls: [],
    });
  });
});

describe('list edits', () => {
  it('has the limits of the card', () => {
    expect(MAX_COVER_PHOTOS).toBe(COVER_LIMIT);
    expect(MAX_GALLERY_PHOTOS).toBe(GALLERY_LIMIT);
  });

  it('adds new urls at the end, up to the limit', () => {
    expect(addImageUrls(['a'], ['b', 'c'], ROOMY)).toEqual(['a', 'b', 'c']);
    expect(addImageUrls(['a', 'b'], ['c', 'd', 'e'], THREE_SLOTS)).toEqual(['a', 'b', 'c']);
    expect(addImageUrls(['a', 'b'], ['c'], 2)).toEqual(['a', 'b']);
  });

  it('counts the slots that are left', () => {
    expect(slotsLeft(['a', 'b'], EIGHT_SLOTS)).toBe(SIX_LEFT);
    expect(slotsLeft(['a', 'b'], 2)).toBe(0);
    expect(slotsLeft(['a', 'b', 'c'], 2)).toBe(0);
  });

  it('removes the entry at an index', () => {
    expect(removeImageUrlAt(['a', 'b', 'c'], 1)).toEqual(['a', 'c']);
    expect(removeImageUrlAt(['a', 'b', 'c'], PAST_THE_END)).toEqual(['a', 'b', 'c']);
  });

  it('moves an entry one place back or forward', () => {
    expect(moveImageUrl(['a', 'b', 'c'], 1, -1)).toEqual(['b', 'a', 'c']);
    expect(moveImageUrl(['a', 'b', 'c'], 1, 1)).toEqual(['a', 'c', 'b']);
  });

  it('keeps the list when a move would leave it', () => {
    expect(moveImageUrl(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
    expect(moveImageUrl(['a', 'b'], 1, 1)).toEqual(['a', 'b']);
  });

  it('does not change the list it was given', () => {
    const list = ['a', 'b', 'c'];

    moveImageUrl(list, 0, 1);
    removeImageUrlAt(list, 0);
    addImageUrls(list, ['d'], ROOMY);

    expect(list).toEqual(['a', 'b', 'c']);
  });
});

describe('allPhotoUrlsIn', () => {
  it('lists the old single cover, the cover list and the gallery list', () => {
    expect(
      allPhotoUrlsIn({
        header_image_url: 'a.jpg',
        header_image_urls: ['a.jpg', ' b.jpg '],
        gallery_image_urls: ['g.jpg', '', A_NUMBER],
      }),
    ).toEqual(['a.jpg', 'a.jpg', 'b.jpg', 'g.jpg']);
  });

  it('names nothing for a missing or odd config', () => {
    expect(allPhotoUrlsIn(null)).toEqual([]);
    expect(allPhotoUrlsIn('text')).toEqual([]);
    expect(allPhotoUrlsIn({ header_image_urls: 'a.jpg' })).toEqual([]);
  });
});

// A slow upload can finish after the organizer cancelled the edit or started
// another one. Its photos must not end up in the settings of another save.
describe('withUpdatedModalConfig', () => {
  const addPhoto = (config: unknown) => withGalleryImageUrls(config, ['new.jpg']);

  it('applies the update to the dialog config being edited, keeping the other edits', () => {
    const edit = { modal_config_override: { promotion_label: 'Deal' }, faq: [] };

    expect(withUpdatedModalConfig(edit, addPhoto)).toEqual({
      modal_config_override: { promotion_label: 'Deal', gallery_image_urls: ['new.jpg'] },
      faq: [],
    });
  });

  it('ignores the update when no dialog config is being edited', () => {
    const afterCancel: { modal_config_override?: unknown } = {};
    const otherSection: { modal_config_override?: unknown; faq: unknown[] } = {
      faq: [{ question: 'Q' }],
    };

    expect(withUpdatedModalConfig(afterCancel, addPhoto)).toBe(afterCancel);
    expect(withUpdatedModalConfig(otherSection, addPhoto)).toBe(otherSection);
  });
});
