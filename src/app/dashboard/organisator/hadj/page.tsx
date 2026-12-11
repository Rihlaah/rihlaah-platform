import { Suspense } from 'react';

import HajjRegistrationsPage from '@/components/hajj/dashboard/HajjRegistrationsPage';

// Card #683: the organiser's Hajj registrations. The season, search term and page live in the
// URL (`useSearchParams` needs a Suspense boundary).
export default function HajjDashboardPage() {
  return (
    <Suspense fallback={null}>
      <HajjRegistrationsPage />
    </Suspense>
  );
}
