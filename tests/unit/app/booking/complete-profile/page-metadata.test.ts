import { describe, expect, it, vi } from 'vitest';

import { metadata } from '@/app/booking/complete-profile/page';

vi.mock('@/app/booking/complete-profile/CompleteProfilePage', () => ({ default: () => null }));

// The page behind the mailed link shows passport details.
describe('the profile completion page', () => {
  it('is never indexed and sends no referrer', () => {
    expect(metadata).toMatchObject({
      robots: { index: false, follow: false },
      referrer: 'no-referrer',
    });
  });
});
