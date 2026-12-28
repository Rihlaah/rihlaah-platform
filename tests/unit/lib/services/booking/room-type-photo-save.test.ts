import { describe, expect, it } from 'vitest';

import { applyChangedRoomPhotos } from '@/lib/services/booking/room-type-photo-save';

const OLD = 'https://img.test/old.jpg';
const NEW = 'https://img.test/new.jpg';

describe('applyChangedRoomPhotos', () => {
  it('writes a changed photo into the matching entry and keeps its other fields', () => {
    const result = applyChangedRoomPhotos(
      [{ name: 'Double', image_url: OLD, text_field_1: 'Sea view', order: 2 }],
      [{ room_type: 'Double', image_url: NEW }],
      [{ room_type: 'Double', image_url: OLD }],
    );

    expect(result).toEqual([
      { name: 'Double', image_url: NEW, text_field_1: 'Sea view', order: 2 },
    ]);
  });

  it('matches trimmed and case-insensitive', () => {
    const result = applyChangedRoomPhotos(
      [{ name: '1-Persoons', image_url: null }],
      [{ room_type: ' 1-persoons ', image_url: NEW }],
      [{ room_type: '1-persoons', image_url: null }],
    );

    expect(result).toEqual([{ name: '1-Persoons', image_url: NEW }]);
  });

  it('leaves entries alone when the photo did not change', () => {
    const config = [{ name: 'Double', image_url: '' }];
    const result = applyChangedRoomPhotos(
      config,
      [{ room_type: 'Double', image_url: OLD }],
      [{ room_type: 'Double', image_url: OLD }],
    );

    expect(result).toEqual(config);
  });

  it('adds an entry when a room type has a new photo and no entry yet', () => {
    const result = applyChangedRoomPhotos(
      [],
      [{ room_type: 'Quad', image_url: NEW }],
      [{ room_type: 'Quad', image_url: null }],
    );

    expect(result).toEqual([{ name: 'Quad', image_url: NEW }]);
  });

  it('clears the photo of an entry when the photo was removed', () => {
    const result = applyChangedRoomPhotos(
      [{ name: 'Double', image_url: OLD }],
      [{ room_type: 'Double', image_url: null }],
      [{ room_type: 'Double', image_url: OLD }],
    );

    expect(result).toEqual([{ name: 'Double', image_url: null }]);
  });
});
