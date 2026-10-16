'use client';

interface BulkActionBarProps {
  count: number;
  onRequest: () => void;
  onCancel: () => void;
}

/** Shown while cards of a trip are selected: bulk "Zet op aangevraagd". */
export default function BulkActionBar({ count, onRequest, onCancel }: BulkActionBarProps) {
  return (
    <div
      role="region"
      aria-label="Bulkacties"
      className="mb-3 flex flex-wrap items-center gap-3 rounded-lg border border-yellow-200 bg-yellow-50 px-4 py-2 text-sm"
    >
      <span className="font-medium text-gray-900">{count} geselecteerd</span>
      <button
        type="button"
        onClick={onRequest}
        className="rounded-lg bg-yellow-400 px-3 py-1.5 font-medium text-gray-900 hover:bg-yellow-500"
      >
        Zet op aangevraagd
      </button>
      <button
        type="button"
        onClick={onCancel}
        className="rounded-lg px-3 py-1.5 font-medium text-gray-700 hover:bg-yellow-100"
      >
        Annuleren
      </button>
    </div>
  );
}
