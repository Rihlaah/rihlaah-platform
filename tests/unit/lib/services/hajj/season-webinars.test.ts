import { describe, expect, it } from 'vitest';

import {
  findSeasonWebinars,
  type HajjWebinar,
  webinarHeading,
  webinarsPath,
} from '@/lib/services/hajj/season-webinars';

function webinar(overrides: Partial<HajjWebinar>): HajjWebinar {
  return {
    orgSlug: 'org-a',
    seasonSlug: 'hadj-2027',
    title: 'Webinar',
    date: '2026-12-27',
    videoUrl: 'https://example.test/video.mp4',
    ...overrides,
  };
}

describe('findSeasonWebinars', () => {
  it('matches on both the organization and the season', () => {
    const list = [
      webinar({ title: 'match' }),
      webinar({ title: 'other organization', orgSlug: 'org-b' }),
      webinar({ title: 'other season', seasonSlug: 'hadj-2028' }),
    ];
    expect(findSeasonWebinars('org-a', 'hadj-2027', list).map(({ title }) => title)).toEqual([
      'match',
    ]);
  });

  it('puts the newest webinar first', () => {
    const list = [
      webinar({ date: '2026-12-27' }),
      webinar({ date: '2027-01-10' }),
      webinar({ date: '2026-11-30' }),
    ];
    expect(findSeasonWebinars('org-a', 'hadj-2027', list).map(({ date }) => date)).toEqual([
      '2027-01-10',
      '2026-12-27',
      '2026-11-30',
    ]);
  });

  it('has the Celebrity Hajj webinar of 2027, on a public and unsigned MP4 address', () => {
    const [published] = findSeasonWebinars('celebrity-hajj', 'hadj-2027');
    expect(webinarHeading(published)).toBe('Webinar hadj 2027 - 27-12-2026');
    expect(published.videoUrl).toMatch(
      /^https:\/\/[a-z]+\.supabase\.co\/storage\/v1\/object\/public\/webinars\/.+\.mp4$/,
    );
  });

  it('has nothing for another organization', () => {
    expect(findSeasonWebinars('demo-travel', 'hadj-2027')).toEqual([]);
  });
});

describe('webinarsPath', () => {
  it('sits under the public address of the season', () => {
    expect(webinarsPath('/hadj/hadj-2027')).toBe('/hadj/hadj-2027/webinars');
  });
});
