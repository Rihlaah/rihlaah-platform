import ActivationPage from './ActivationPage';

import type { Metadata } from 'next';

// The token sits in the query string: no Referer may carry it to the next
// page (/login) or elsewhere, and the page must never be indexed.
export const metadata: Metadata = {
  title: 'Account activeren | Rihlaah',
  referrer: 'no-referrer',
  robots: { index: false, follow: false },
};

export default function Page() {
  return <ActivationPage />;
}
