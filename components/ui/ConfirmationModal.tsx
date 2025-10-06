'use client'

import React from 'react'

interface ConfirmationModalProps {
  isOpen: boolean
  title: string
  message: string
  confirmationText: string
  onConfirm: () => void
  onCancel: () => void
  confirmButtonText?: string
  cancelButtonText?: string
  isLoading?: boolean
}

export default function ConfirmationModal({
  isOpen,
  title,
  message,
  confirmationText,
  onConfirm,
  onCancel,
  confirmButtonText = 'Verwijderen',
  cancelButtonText = 'Annuleren',
  isLoading = false
}: ConfirmationModalProps) {
  const [inputValue, setInputValue] = React.useState('')

  React.useEffect(() => {
    if (isOpen) {
      setInputValue('')
    }
  }, [isOpen])

  if (!isOpen) return null

  const isConfirmEnabled = inputValue === confirmationText

  return (
    <div className="fixed inset-0 bg-gray-600 bg-opacity-75 flex items-center justify-center z-50">
      <div className="bg-white p-6 rounded-lg shadow-xl max-w-md w-full mx-4">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">{title}</h3>
        <p className="text-sm text-gray-500 mb-4">
          {message}
        </p>
        <input
          type="text"
          className="border border-gray-300 rounded-md p-2 w-full mb-4"
          placeholder={`Typ '${confirmationText}' om te bevestigen`}
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
        />
        <div className="flex justify-end space-x-3">
          <button
            onClick={onCancel}
            className="bg-gray-200 text-gray-700 font-bold py-2 px-4 rounded-md hover:bg-gray-300 transition-colors"
          >
            {cancelButtonText}
          </button>
          <button
            onClick={onConfirm}
            disabled={!isConfirmEnabled || isLoading}
            className="bg-red-600 hover:bg-red-700 text-white font-bold py-2 px-4 rounded-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isLoading ? 'Verwijderen...' : confirmButtonText}
          </button>
        </div>
      </div>
    </div>
  )
}
