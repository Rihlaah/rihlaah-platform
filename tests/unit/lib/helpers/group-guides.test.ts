import { describe, expect, it } from 'vitest';

import {
  formatGroupGuideNames,
  formatTripGuideNames,
  groupGuideIds,
  NO_GROUP_GUIDE_LABEL,
  toggleGuideId,
} from '@/lib/helpers/group-guides';

const AMINA = { id: 'g-1', first_name: 'Amina', last_name: 'Bakker' };
const YUSUF = { id: 'g-2', first_name: 'Yusuf', last_name: 'Demir' };

describe('formatGroupGuideNames', () => {
  it('lists every guide of the group, comma-separated', () => {
    expect(formatGroupGuideNames([AMINA, YUSUF])).toBe('Amina Bakker, Yusuf Demir');
  });

  it('keeps the Dutch empty label tied to the nl catalog', () => {
    expect(NO_GROUP_GUIDE_LABEL).toBe('Geen begeleider toegewezen');
  });

  it('shows a given empty label for a group without guides', () => {
    expect(formatGroupGuideNames([], 'No guide assigned')).toBe('No guide assigned');
  });

  it('shows the empty label for a group without guides', () => {
    expect(formatGroupGuideNames([])).toBe(NO_GROUP_GUIDE_LABEL);
    expect(formatGroupGuideNames(undefined)).toBe(NO_GROUP_GUIDE_LABEL);
  });
});

describe('groupGuideIds', () => {
  it('returns the ids of the group guides', () => {
    expect(groupGuideIds([AMINA, YUSUF])).toEqual(['g-1', 'g-2']);
    expect(groupGuideIds(null)).toEqual([]);
  });
});

describe('toggleGuideId', () => {
  it('adds a missing id and removes a present one', () => {
    expect(toggleGuideId(['g-1'], 'g-2')).toEqual(['g-1', 'g-2']);
    expect(toggleGuideId(['g-1', 'g-2'], 'g-1')).toEqual(['g-2']);
  });
});

describe('formatTripGuideNames', () => {
  it('is null when no group has a guide', () => {
    expect(formatTripGuideNames([{ guides: [] }, {}])).toBeNull();
    expect(formatTripGuideNames(null)).toBeNull();
  });

  it('falls back to the lead guide when no group has a guide', () => {
    expect(formatTripGuideNames([{ guides: [] }], AMINA)).toBe('Amina Bakker');
    expect(formatTripGuideNames(null, AMINA)).toBe('Amina Bakker');
  });

  it('is null when there is neither a group guide nor a lead guide', () => {
    expect(formatTripGuideNames([{ guides: [] }], null)).toBeNull();
  });

  it('prefers the group guides over the lead guide', () => {
    expect(formatTripGuideNames([{ guides: [YUSUF] }], AMINA)).toBe('Yusuf Demir');
  });

  it('shows the full name of a single guide', () => {
    expect(formatTripGuideNames([{ guides: [AMINA] }, { guides: [] }])).toBe('Amina Bakker');
  });

  it('lists first names of every distinct guide across groups', () => {
    const groups = [{ guides: [AMINA, YUSUF] }, { guides: [YUSUF] }];
    expect(formatTripGuideNames(groups)).toBe('Amina, Yusuf');
  });
});
