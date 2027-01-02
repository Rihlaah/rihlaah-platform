import type { ExportCheckWarnings } from '@/lib/exports/export-warnings';

/** Warnings from a `mode=check` response: per pilgrim, plus trip-level ones. */
export default function ExportWarningsList({ check }: { check: ExportCheckWarnings }) {
  const { pilgrim_warnings: pilgrimWarnings, trip_warnings: tripWarnings } = check;
  return (
    <div
      className="max-h-64 space-y-3 overflow-y-auto rounded-lg border border-yellow-300 bg-yellow-50 p-4"
      data-testid="export-warnings"
    >
      {tripWarnings.length > 0 && (
        <ul className="list-disc space-y-1 pl-5 text-sm text-gray-800">
          {tripWarnings.map((warning) => (
            <li key={warning.type}>{warning.message}</li>
          ))}
        </ul>
      )}
      {pilgrimWarnings.map((group) => (
        <div key={group.pilgrim_id ?? group.guide_id}>
          <p className="text-sm font-semibold text-gray-900">
            <bdi>{group.name}</bdi>
          </p>
          <ul className="list-disc space-y-1 pl-5 text-sm text-gray-800">
            {group.warnings.map((warning) => (
              <li key={warning.type}>{warning.message}</li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
