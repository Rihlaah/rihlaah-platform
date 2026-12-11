import { Suspense } from 'react';

import HajjAnalyticsPage from '@/components/hajj/analytics/HajjAnalyticsPage';

// Card #687: the organiser's Hajj analytics. Season and period live in the URL (`useSearchParams`
// needs a Suspense boundary).
export default function HajjAnalyticsRoutePage() {
  return (
    <Suspense fallback={null}>
      <HajjAnalyticsPage />
    </Suspense>
  );
}
