'use client';

import { useState } from 'react';

import StandardModal from './StandardModal';

interface ConfirmationModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmButtonText?: string;
  cancelButtonText?: string;
  onConfirm: () => void;
  onCancel: () => void;
  isLoading?: boolean;
  requireTextInput?: boolean;
  confirmationText?: string;
  destructive?: boolean; // If true, confirm button will be red/destructive style
}

export default function ConfirmationModal({
  isOpen,
  title,
  message,
  confirmButtonText = 'Bevestigen',
  cancelButtonText = 'Annuleren',
  onConfirm,
  onCancel,
  isLoading = false,
  requireTextInput = false,
  confirmationText = '',
  destructive = false,
}: ConfirmationModalProps) {
  const [inputValue, setInputValue] = useState('');
  const [showInputError, setShowInputError] = useState(false);

  const handleConfirm = () => {
    if (requireTextInput) {
      if (inputValue.toLowerCase() !== confirmationText?.toLowerCase()) {
        setShowInputError(true);
        return;
      }
      setShowInputError(false);
    }
    onConfirm();
    setInputValue('');
  };

  const handleCancel = () => {
    setInputValue('');
    setShowInputError(false);
    onCancel();
  };

  return (
    <StandardModal isOpen={isOpen} title={title} onClose={handleCancel} showCloseButton={false}>
      <div className="text-center">
        <p className="text-lg-custom mb-8 text-gray-800">{message}</p>

        {requireTextInput && (
          <div className="mb-8">
            <input
              type="text"
              value={inputValue}
              onChange={(e) => {
                setInputValue(e.target.value);
                setShowInputError(false);
              }}
              placeholder={`Typ "${confirmationText}" om te bevestigen`}
              className={`text-lg-custom w-full rounded-lg border p-3 text-center ${
                showInputError
                  ? 'border-red-500 bg-red-50'
                  : 'border-gray-300 focus:border-yellow-500 focus:ring-1 focus:ring-yellow-500'
              }`}
            />
            {showInputError && (
              <p className="text-lg-custom mt-2 text-red-500">
                Voer exact &quot;{confirmationText}&quot; in om te bevestigen
              </p>
            )}
          </div>
        )}

        <div className="flex justify-center space-x-4">
          <button
            onClick={handleCancel}
            disabled={isLoading}
            className="min-w-[140px] rounded-lg border-2 border-yellow-500 bg-white px-8 py-3 font-medium text-yellow-500 transition-colors hover:bg-yellow-50 disabled:opacity-50"
          >
            {cancelButtonText}
          </button>
          <button
            onClick={handleConfirm}
            disabled={
              isLoading ||
              (requireTextInput && inputValue.toLowerCase() !== confirmationText?.toLowerCase())
            }
            className={`min-w-[140px] rounded-lg px-8 py-3 font-medium transition-colors disabled:opacity-50 ${
              destructive
                ? 'bg-red-600 text-white hover:bg-red-700'
                : 'bg-yellow-500 text-white hover:bg-yellow-600'
            }`}
          >
            {isLoading ? 'Bezig...' : confirmButtonText}
          </button>
        </div>
      </div>
    </StandardModal>
  );
}
