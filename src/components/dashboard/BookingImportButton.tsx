'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { Upload } from 'lucide-react';

import { isDevEnv } from '@/lib/helpers/env';
import BookingImportModal from '@/components/modals/BookingImportModal';

interface BookingImportButtonProps {
  onImportComplete: () => void;
}

export default function BookingImportButton({ onImportComplete }: BookingImportButtonProps) {
  const translate = useTranslations('bookings.list.import');
  const [isModalOpen, setIsModalOpen] = useState(false);

  if (!isDevEnv()) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setIsModalOpen(true)}
        className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-yellow-400 px-4 py-2 font-medium whitespace-nowrap text-black transition-colors hover:bg-yellow-500"
      >
        <Upload className="h-4 w-4" />
        {translate('button')}
      </button>
      <BookingImportModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onImportComplete={() => {
          setIsModalOpen(false);
          onImportComplete();
        }}
      />
    </>
  );
}
