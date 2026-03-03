'use client';

import { useState, useTransition } from 'react';

import { updatePilgrimDocumentStatus } from '@/lib/actions/pilgrims';

interface DocumentStatusSelectProps {
  pilgrimId: string;
  currentStatus: 'Compleet' | 'Incompleet' | null | undefined;
}

export default function DocumentStatusSelect({
  pilgrimId,
  currentStatus,
}: DocumentStatusSelectProps) {
  const [isPending, startTransition] = useTransition();
  const [status, setStatus] = useState<'Compleet' | 'Incompleet'>(currentStatus || 'Incompleet');
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleChange = (newStatus: 'Compleet' | 'Incompleet') => {
    // Optimistic update
    const previousStatus = status;
    setStatus(newStatus);
    setMessage(null);

    startTransition(async () => {
      const result = await updatePilgrimDocumentStatus(pilgrimId, newStatus);

      if (result.success) {
        setMessage({ type: 'success', text: result.message });
        // Clear success message after 3 seconds
        setTimeout(() => setMessage(null), 3000);
      } else {
        // Revert on error
        setStatus(previousStatus);
        setMessage({ type: 'error', text: result.message });
      }
    });
  };

  return (
    <div className="space-y-1">
      <div className="flex items-center gap-2">
        <select
          value={status}
          onChange={(e) => handleChange(e.target.value as 'Compleet' | 'Incompleet')}
          disabled={isPending}
          className={`rounded-md border px-3 py-1.5 text-sm transition-colors focus:border-transparent focus:ring-2 focus:ring-yellow-400 focus:outline-none ${isPending ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'} ${
            status === 'Compleet'
              ? 'border-green-200 bg-green-50 text-green-800'
              : 'border-red-200 bg-red-50 text-red-800'
          } `}
        >
          <option value="Incompleet">Incompleet</option>
          <option value="Compleet">Compleet</option>
        </select>

        {isPending && (
          <svg
            className="h-4 w-4 animate-spin text-gray-500"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
          >
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            ></circle>
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
            ></path>
          </svg>
        )}
      </div>

      {message && (
        <p className={`text-xs ${message.type === 'success' ? 'text-green-600' : 'text-red-600'}`}>
          {message.text}
        </p>
      )}
    </div>
  );
}
