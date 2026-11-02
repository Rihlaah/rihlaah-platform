import type { AdminGrantSummary } from '@/lib/types';

interface AdminGrantBadgeProps {
  adminGrant: AdminGrantSummary;
  onEndActAs: () => void;
}

export default function AdminGrantBadge({ adminGrant, onEndActAs }: AdminGrantBadgeProps) {
  return (
    <span
      title="Je werkt als organisator van deze organisatie; notities worden als 'Administrator' getoond."
      className="inline-flex items-center gap-2 rounded-full bg-gray-100 py-1 pr-1 pl-3 text-xs font-medium text-gray-700"
    >
      <span>Rihlaah-beheerder &middot; {adminGrant.companyName}</span>
      <button
        type="button"
        onClick={onEndActAs}
        className="rounded-full bg-white px-2 py-0.5 text-xs font-medium text-gray-800 hover:bg-gray-200"
      >
        Act-as beëindigen
      </button>
    </span>
  );
}
