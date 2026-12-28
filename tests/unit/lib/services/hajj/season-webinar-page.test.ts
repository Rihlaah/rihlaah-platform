import { describe, expect, it } from 'vitest';

import { findWebinarPageUrl } from '@/lib/services/hajj/season-webinar-page';

describe('findWebinarPageUrl', () => {
  it('gives the webinar page on the website of Celebrity Hajj for its 2027 season', () => {
    expect(findWebinarPageUrl('celebrity-hajj', 'hadj-2027')).toBe(
      'https://celebrityhajj.nl/webinars/',
    );
  });

  it.each([
    ['another season', 'celebrity-hajj', 'hadj-2028'],
    ['another organization', 'demo-travel', 'hadj-2027'],
  ])('gives nothing for %s', (_case, orgSlug, seasonSlug) => {
    expect(findWebinarPageUrl(orgSlug, seasonSlug)).toBeNull();
  });
});
