'use client';

import { useTranslations } from 'next-intl';

interface LoadErrorPanelProps {
  message: string;
  onRetry: () => void;
}

/** A failed page load: the reason and a way to try again without reloading the browser. */
export default function LoadErrorPanel({ message, onRetry }: LoadErrorPanelProps) {
  const translate = useTranslations('common');
  return (
    <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4">
      <p className="text-red-800">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-4 rounded-lg bg-yellow-400 px-4 py-2 text-gray-800 transition-colors hover:bg-yellow-500"
      >
        {translate('actions.retry')}
      </button>
    </div>
  );
}
