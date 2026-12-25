import type { Metadata } from 'next';

export { default } from '@/app/booking/complete-profile/CompleteProfilePage';

// The page behind a mailed link shows passport details: never indexed, never sent on as a referrer.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};
