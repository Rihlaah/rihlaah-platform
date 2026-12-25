import type { Metadata } from 'next';

/** A page behind a mailed link shows passport details: never indexed, never sent as a referrer. */
export const PRIVATE_LINK_METADATA: Metadata = {
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};
