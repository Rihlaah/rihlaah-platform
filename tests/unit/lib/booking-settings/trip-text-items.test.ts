import { describe, expect, it } from 'vitest';

import {
  editableTextItems,
  findTextItemsProblem,
  labelsOfTextItems,
  LEGACY_TEXT_FIELD_COUNT,
  MAX_TEXT_ITEMS,
  readTextItems,
  resolveTripTexts,
  resolveTripTextsWithSource,
  textLabelKey,
  tripOwnTextItems,
  withLegacyTextFields,
  withSavedTextItems,
} from '@/lib/booking-settings/trip-text-items';

const EXTRA_ROWS = 5;

describe('textLabelKey', () => {
  it('ignores case, outer spaces and repeated spaces', () => {
    expect(textLabelKey('  hotel   MEKKA ')).toBe(textLabelKey('Hotel Mekka'));
  });
});

describe('readTextItems', () => {
  it('reads text_items when the key is an array', () => {
    const config = { text_items: [{ label: ' Periode ', value: ' December ' }], text_field_1: 'x' };
    expect(readTextItems(config)).toEqual([{ label: 'Periode', value: 'December' }]);
  });

  it('falls back to the five legacy fields, blank ones included', () => {
    const items = readTextItems({ text_field_1: 'A', text_field_3: 'C' });
    expect(items).toEqual([
      { label: 'Text field 1', value: 'A' },
      { label: 'Text field 2', value: '' },
      { label: 'Text field 3', value: 'C' },
      { label: 'Text field 4', value: '' },
      { label: 'Text field 5', value: '' },
    ]);
  });

  it('returns no items for a missing config', () => {
    expect(readTextItems(null)).toEqual([]);
    expect(readTextItems(undefined)).toEqual([]);
  });

  it('lets the first of two equal labels win and drops rows without a label', () => {
    const config = {
      text_items: [
        { label: 'Hotel', value: 'one' },
        { label: 'hotel', value: 'two' },
        { label: '  ', value: 'orphan' },
        'junk',
      ],
    };
    expect(readTextItems(config)).toEqual([{ label: 'Hotel', value: 'one' }]);
  });

  it('keeps at most the limit', () => {
    const many = Array.from({ length: MAX_TEXT_ITEMS + EXTRA_ROWS }, (_, index) => ({
      label: `L${index}`,
      value: 'v',
    }));
    expect(readTextItems({ text_items: many })).toHaveLength(MAX_TEXT_ITEMS);
  });
});

describe('resolveTripTexts', () => {
  const organization = {
    text_items: [
      { label: 'Periode', value: 'org period' },
      { label: 'Beoordeling', value: '700+' },
    ],
  };

  it('uses the organisation items when the trip has no config', () => {
    expect(resolveTripTexts(organization, null)).toEqual([
      { label: 'Periode', value: 'org period' },
      { label: 'Beoordeling', value: '700+' },
    ]);
  });

  it('replaces a value in place and appends new labels in the trip order', () => {
    const trip = {
      text_items: [
        { label: 'Hotel Mekka', value: 'Address' },
        { label: 'periode', value: 'December' },
      ],
    };
    expect(resolveTripTexts(organization, trip)).toEqual([
      { label: 'Periode', value: 'December' },
      { label: 'Beoordeling', value: '700+' },
      { label: 'Hotel Mekka', value: 'Address' },
    ]);
  });

  it('drops an item whose resolved value is blank (the trip hides a default)', () => {
    const trip = { text_items: [{ label: 'Beoordeling', value: ' ' }] };
    expect(resolveTripTexts(organization, trip)).toEqual([
      { label: 'Periode', value: 'org period' },
    ]);
  });

  it('merges legacy fields of the organisation with a trip that uses items', () => {
    const trip = { text_items: [{ label: 'text FIELD 2', value: 'trip two' }] };
    const result = resolveTripTexts({ text_field_1: 'one', text_field_2: 'two' }, trip);
    expect(result).toEqual([
      { label: 'Text field 1', value: 'one' },
      { label: 'Text field 2', value: 'trip two' },
    ]);
  });
});

describe('withLegacyTextFields', () => {
  it('writes the first five items as legacy fields and blanks the rest', () => {
    const config = {
      promotion_label: 'Deal',
      text_items: [
        { label: 'A', value: ' one ' },
        { label: 'B', value: 'two' },
      ],
      text_field_5: 'old',
    };
    expect(withLegacyTextFields(config)).toEqual({
      promotion_label: 'Deal',
      text_items: [
        { label: 'A', value: 'one' },
        { label: 'B', value: 'two' },
      ],
      text_field_1: 'one',
      text_field_2: 'two',
      text_field_3: '',
      text_field_4: '',
      text_field_5: '',
    });
  });

  it('converts a legacy-only config into items', () => {
    const result = withLegacyTextFields({ text_field_1: 'x' });
    expect(result.text_items).toHaveLength(LEGACY_TEXT_FIELD_COUNT);
    expect(result.text_field_1).toBe('x');
  });
});

describe('findTextItemsProblem', () => {
  it('accepts valid items', () => {
    expect(findTextItemsProblem([{ label: 'A', value: 'x' }])).toBeNull();
  });

  it('refuses an empty label with a text', () => {
    expect(findTextItemsProblem([{ label: ' ', value: 'x' }])).toBe('emptyLabel');
  });

  it('ignores a fully empty row', () => {
    expect(findTextItemsProblem([{ label: '', value: '' }])).toBeNull();
  });

  it('refuses duplicate labels', () => {
    const items = [
      { label: 'Hotel', value: '1' },
      { label: ' hotel ', value: '2' },
    ];
    expect(findTextItemsProblem(items)).toBe('duplicateLabel');
  });

  it('refuses more than the limit', () => {
    const many = Array.from({ length: MAX_TEXT_ITEMS + 1 }, (_, index) => ({
      label: `L${index}`,
      value: '',
    }));
    expect(findTextItemsProblem(many)).toBe('tooMany');
  });
});

describe('labelsOfTextItems', () => {
  it('lists the labels of several configs once each', () => {
    const first = { text_items: [{ label: 'A', value: '' }] };
    const second = {
      text_items: [
        { label: 'a', value: '' },
        { label: 'B', value: '' },
      ],
    };
    expect(labelsOfTextItems(first, second)).toEqual(['A', 'B']);
  });
});

describe('resolveTripTextsWithSource', () => {
  const organization = {
    text_items: [
      { label: 'Periode', value: 'org' },
      { label: 'Beoordeling', value: '700+' },
    ],
  };

  it('marks the texts the trip does not override as coming from the organisation', () => {
    const trip = { text_items: [{ label: 'Periode', value: 'December' }] };
    expect(resolveTripTextsWithSource(organization, trip)).toEqual([
      { label: 'Periode', value: 'December', fromOrganization: false },
      { label: 'Beoordeling', value: '700+', fromOrganization: true },
    ]);
  });

  it('does not show an organisation text the trip blanked', () => {
    const trip = { text_items: [{ label: 'Beoordeling', value: '' }] };
    expect(resolveTripTextsWithSource(organization, trip).map((item) => item.label)).toEqual([
      'Periode',
    ]);
  });
});

describe('tripOwnTextItems', () => {
  it('is empty when the trip has no config of its own', () => {
    expect(tripOwnTextItems(null)).toEqual([]);
  });

  it('is the items of the trip config otherwise', () => {
    expect(tripOwnTextItems({ text_items: [{ label: 'A', value: 'x' }] })).toEqual([
      { label: 'A', value: 'x' },
    ]);
  });
});

describe('withLegacyTextFields with an organisation config', () => {
  it('writes the first five effective texts so legacy readers keep the inherited ones', () => {
    const organization = { text_items: [{ label: 'Periode', value: 'org' }] };
    const trip = { text_items: [{ label: 'Hotel', value: 'H' }] };
    const result = withLegacyTextFields(trip, organization);
    expect(result.text_items).toEqual([{ label: 'Hotel', value: 'H' }]);
    expect(result.text_field_1).toBe('org');
    expect(result.text_field_2).toBe('H');
    expect(result.text_field_3).toBe('');
  });
});

describe('editableTextItems', () => {
  it('keeps every row as typed, also rows without a label', () => {
    const config = { text_items: [{ label: ' ', value: 'x' }, { label: 'A' }, 'junk'] };
    expect(editableTextItems(config)).toEqual([
      { label: ' ', value: 'x' },
      { label: 'A', value: '' },
    ]);
  });

  it('is empty without text_items', () => {
    expect(editableTextItems({ text_field_1: 'x' })).toEqual([]);
    expect(editableTextItems(null)).toEqual([]);
  });
});

describe('withSavedTextItems', () => {
  it('leaves a payload without a dialog config as it is', () => {
    const payload = { slug: 'a' };
    expect(withSavedTextItems(payload, {})).toBe(payload);
  });

  it('cleans the texts of the dialog config of the payload', () => {
    const payload = {
      slug: 'a',
      modal_config_override: { text_items: [{ label: ' A ', value: 'x' }] },
    };
    const saved = withSavedTextItems(payload, undefined);
    expect(saved.slug).toBe('a');
    expect(saved.modal_config_override).toMatchObject({
      text_items: [{ label: 'A', value: 'x' }],
      text_field_1: 'x',
    });
  });
});
