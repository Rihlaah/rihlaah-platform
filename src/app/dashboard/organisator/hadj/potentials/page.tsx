import { Suspense } from 'react';

import HajjPotentialsPage from '@/components/hajj/potentials/HajjPotentialsPage';

// Card #860: what visitors typed in the Hajj form without sending it. The season, status, search
// term and page live in the URL (`useSearchParams` needs a Suspense boundary).
export default function HajjPotentialsRoute() {
  return (
    <Suspense fallback={null}>
      <HajjPotentialsPage />
    </Suspense>
  );
}
