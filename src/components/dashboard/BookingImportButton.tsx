'use client';

import { useState } from 'react';

import { Upload } from 'lucide-react';

import { isDevOrStagingEnv } from '@/lib/helpers/env';
import BookingImportModal from '@/components/modals/BookingImportModal';

interface BookingImportButtonProps {
  onImportComplete: () => void;
}

export default function BookingImportButton({ onImportComplete }: BookingImportButtonProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);

  if (!isDevOrStagingEnv()) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setIsModalOpen(true)}
        className="inline-flex items-center gap-2 rounded-lg bg-yellow-400 px-4 py-2 font-medium text-black transition-colors hover:bg-yellow-500"
      >
        <Upload className="h-4 w-4" />
        CSV import (dev)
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
