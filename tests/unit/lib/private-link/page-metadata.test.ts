import { describe, expect, it, vi } from 'vitest';

import { metadata as completeProfileMetadata } from '@/app/booking/complete-profile/page';
import { metadata as updatePassportMetadata } from '@/app/pelgrim/update-passport/page';

vi.mock('@/app/booking/complete-profile/CompleteProfilePage', () => ({ default: () => null }));
vi.mock('@/app/pelgrim/update-passport/UpdatePassportPage', () => ({ default: () => null }));

// The pages behind a mailed link show or take passport details.
describe.each([
  ['the profile completion page', completeProfileMetadata],
  ['the passport update page', updatePassportMetadata],
])('%s', (_name, metadata) => {
  it('is never indexed and sends no referrer', () => {
    expect(metadata).toMatchObject({
      robots: { index: false, follow: false },
      referrer: 'no-referrer',
    });
  });
});
