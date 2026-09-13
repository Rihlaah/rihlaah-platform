'use client';

import { DashboardErrorFallback } from '@/components/errors/DashboardErrorFallback';

// Error boundary for the admin dashboard segment (card #156).
export default function AdminDashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <DashboardErrorFallback error={error} reset={reset} />;
}
