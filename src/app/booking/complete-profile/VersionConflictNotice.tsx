'use client';

export const VERSION_CONFLICT_MESSAGE =
  'De boeking is gewijzigd. Laad de pagina opnieuw om verder te gaan.';

interface VersionConflictNoticeProps {
  buttonColor: string;
}

/** Card #647: the booking changed while the form was open (BOOKING_VERSION_CONFLICT). */
export default function VersionConflictNotice({ buttonColor }: VersionConflictNoticeProps) {
  return (
    <div
      role="alert"
      data-testid="version-conflict-notice"
      className="mb-6 rounded-xl border border-amber-300 bg-amber-50 p-6 shadow-lg"
    >
      <p className="mb-4 text-lg font-medium text-gray-900">{VERSION_CONFLICT_MESSAGE}</p>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="rounded-lg px-6 py-3 font-semibold text-white"
        style={{ backgroundColor: buttonColor }}
      >
        Pagina opnieuw laden
      </button>
    </div>
  );
}
