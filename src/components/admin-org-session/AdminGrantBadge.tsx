import type { AdminGrantSummary } from '@/lib/types';

interface AdminGrantBadgeProps {
  adminGrant: AdminGrantSummary;
}

export default function AdminGrantBadge({ adminGrant }: AdminGrantBadgeProps) {
  return (
    <span
      title="Je werkt als organisator van deze organisatie; notities worden als 'Administrator' getoond."
      className="inline-flex items-center rounded-full bg-gray-100 px-3 py-1 text-xs font-medium text-gray-700"
    >
      Rihlaah-beheerder &middot; {adminGrant.companyName}
    </span>
  );
}
