interface BookingErrorAlertProps {
  message: string;
  onRetry: () => void;
  onDismiss: () => void;
  className?: string;
  // Card #297: "Bevestigen en betalen" when the pilgrim must confirm a new total.
  retryLabel?: string;
}

// Persistent error shown under the "Boeken" button when starting the booking
// or its checkout fails (card #319). It stays until the pilgrim retries or
// dismisses it, unlike a toast.
export default function BookingErrorAlert({
  message,
  onRetry,
  onDismiss,
  className = '',
  retryLabel = 'Opnieuw proberen',
}: BookingErrorAlertProps) {
  return (
    <div
      role="alert"
      className={`rounded-lg border border-red-200 bg-red-50 p-4 text-red-800 ${className}`}
    >
      <p className="text-base font-medium">{message}</p>
      <div className="mt-3 flex gap-3">
        <button
          type="button"
          onClick={onRetry}
          className="rounded-md bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-red-800"
        >
          {retryLabel}
        </button>
        <button
          type="button"
          onClick={onDismiss}
          className="rounded-md px-4 py-2 text-sm font-semibold text-red-800 underline"
        >
          Sluiten
        </button>
      </div>
    </div>
  );
}
