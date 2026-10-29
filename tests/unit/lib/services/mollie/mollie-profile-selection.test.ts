import { describe, expect, it } from 'vitest';

import { selectMollieProfile } from '@/lib/services/mollie/mollie-profile-selection';

const TEST_PROFILE = { id: 'pfl_test', mode: 'test', website: 'https://example.org' };
const LIVE_PROFILE = { id: 'pfl_live', mode: 'live', website: 'https://other.example' };
const ORG_PROFILE = { id: 'pfl_org', mode: 'test', website: 'https://www.umrah-travel.nl' };

describe('selectMollieProfile', () => {
  it('returns null when the account has no profile', () => {
    expect(selectMollieProfile([], 'umrah-travel')).toEqual({ profile: null, ambiguous: false });
  });

  it('takes the only profile', () => {
    expect(selectMollieProfile([TEST_PROFILE], 'umrah-travel')).toEqual({
      profile: TEST_PROFILE,
      ambiguous: false,
    });
  });

  it('prefers the profile whose website matches the organization slug', () => {
    expect(selectMollieProfile([TEST_PROFILE, LIVE_PROFILE, ORG_PROFILE], 'umrah-travel')).toEqual({
      profile: ORG_PROFILE,
      ambiguous: false,
    });
  });

  it('falls back to the first live-mode profile and flags it', () => {
    expect(selectMollieProfile([TEST_PROFILE, LIVE_PROFILE], 'umrah-travel')).toEqual({
      profile: LIVE_PROFILE,
      ambiguous: true,
    });
  });

  it('falls back to the first profile when none is live', () => {
    const second = { id: 'pfl_second', mode: 'test', website: null };
    expect(selectMollieProfile([TEST_PROFILE, second], null)).toEqual({
      profile: TEST_PROFILE,
      ambiguous: true,
    });
  });

  it('ignores a too-short slug and an unparsable website', () => {
    const broken = { id: 'pfl_broken', mode: 'test', website: 'http://' };
    expect(selectMollieProfile([broken, TEST_PROFILE], 'ex')).toEqual({
      profile: broken,
      ambiguous: true,
    });
  });
});
