import { describe, expect, it } from 'vitest';

import {
  hajjFeaturesToJson,
  NO_HAJJ_FEATURES,
  normalizeHajjFeatures,
} from '@/lib/types/hajj-season-features';

describe('hajj season features', () => {
  it('reads an empty or odd value as everything off', () => {
    expect(normalizeHajjFeatures({})).toEqual(NO_HAJJ_FEATURES);
    expect(normalizeHajjFeatures(null)).toEqual(NO_HAJJ_FEATURES);
    expect(normalizeHajjFeatures({ dates: 'yes', questions: 'nusuk' })).toEqual(NO_HAJJ_FEATURES);
  });

  it('keeps only known questions, in a fixed order', () => {
    const features = normalizeHajjFeatures({ questions: ['call_me', 'blood', 'nusuk'] });
    expect(features.questions).toEqual(['nusuk', 'call_me']);
  });

  it('stores only what is on, so a season with nothing on stays an empty object', () => {
    expect(hajjFeaturesToJson(NO_HAJJ_FEATURES)).toEqual({});
    expect(hajjFeaturesToJson({ ...NO_HAJJ_FEATURES, dates: true, questions: ['nusuk'] })).toEqual({
      dates: true,
      questions: ['nusuk'],
    });
  });
});
