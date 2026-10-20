'use client';

import Link from 'next/link';

import OrganizerHeader from '@/components/layout/OrganizerHeader';

interface RecordNotFoundProps {
  /** Which organizer menu entry to highlight, e.g. `reizen`. */
  currentPage: string;
  title: string;
  message: string;
  backLabel: string;
  backHref: string;
}

/** Dutch "not found" screen for a missing, malformed or foreign record id. */
export default function RecordNotFound({
  currentPage,
  title,
  message,
  backLabel,
  backHref,
}: RecordNotFoundProps) {
  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader currentPage={currentPage} />
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-gray-900">{title}</h1>
          <p className="mt-2 text-gray-600">{message}</p>
          <Link
            href={backHref}
            className="mt-4 inline-block rounded-lg bg-yellow-400 px-4 py-2 text-gray-800 transition-colors hover:bg-yellow-500"
          >
            {backLabel}
          </Link>
        </div>
      </div>
    </div>
  );
}
