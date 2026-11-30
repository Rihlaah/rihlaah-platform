import { describe, expect, it } from 'vitest';

import {
  isStep1Complete,
  toLeadGuideId,
} from '@/app/dashboard/organisator/reizen/nieuw/step1-fields';

const GUIDE_ID = '11111111-1111-4111-8111-111111111111';

function step1(overrides: Partial<Parameters<typeof isStep1Complete>[0]> = {}) {
  return {
    trip_name: 'Umrah december',
    start_date: '2099-12-01',
    end_date: '2099-12-14',
    lead_guide_id: '',
    city_count: 2,
    ...overrides,
  };
}

// Card #604: the guide ("Begeleider") is optional in step 1.
describe('isStep1Complete', () => {
  it('is complete without a guide', () => {
    expect(isStep1Complete(step1())).toBe(true);
  });

  it('is complete with a guide', () => {
    expect(isStep1Complete(step1({ lead_guide_id: GUIDE_ID }))).toBe(true);
  });

  it('still requires the trip name', () => {
    expect(isStep1Complete(step1({ trip_name: '  ' }))).toBe(false);
  });

  it('still requires both dates', () => {
    expect(isStep1Complete(step1({ start_date: '' }))).toBe(false);
    expect(isStep1Complete(step1({ end_date: '' }))).toBe(false);
  });
});

describe('toLeadGuideId', () => {
  it('sends null for "Selecteer begeleider"', () => {
    expect(toLeadGuideId('')).toBeNull();
  });

  it('sends the selected guide id', () => {
    expect(toLeadGuideId(GUIDE_ID)).toBe(GUIDE_ID);
  });
});
