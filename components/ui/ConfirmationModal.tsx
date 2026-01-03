'use client'

import { useState } from 'react'
import StandardModal from './StandardModal'

interface ConfirmationModalProps {
  isOpen: boolean
  title: string
  message: string
  confirmButtonText?: string
  cancelButtonText?: string
  onConfirm: () => void
  onCancel: () => void
  isLoading?: boolean
  requireTextInput?: boolean
  confirmationText?: string
  destructive?: boolean // If true, confirm button will be red/destructive style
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
  destructive = false
}: ConfirmationModalProps) {
  const [inputValue, setInputValue] = useState('')
  const [showInputError, setShowInputError] = useState(false)

  const handleConfirm = () => {
    if (requireTextInput) {
      if (inputValue.toLowerCase() !== confirmationText?.toLowerCase()) {
        setShowInputError(true)
        return
      }
      setShowInputError(false)
    }
    onConfirm()
    setInputValue('')
  }

  const handleCancel = () => {
    setInputValue('')
    setShowInputError(false)
    onCancel()
  }

  return (
    <StandardModal
      isOpen={isOpen}
      title={title}
      onClose={handleCancel}
      showCloseButton={false}
    >
      <div className="text-center">
        <p className="text-gray-800 text-lg-custom mb-8">
          {message}
        </p>
        
        {requireTextInput && (
          <div className="mb-8">
            <input
              type="text"
              value={inputValue}
              onChange={(e) => {
                setInputValue(e.target.value)
                setShowInputError(false)
              }}
              placeholder={`Typ "${confirmationText}" om te bevestigen`}
              className={`w-full p-3 border rounded-lg text-center text-lg-custom ${
                showInputError 
                  ? 'border-red-500 bg-red-50' 
                  : 'border-gray-300 focus:border-yellow-500 focus:ring-1 focus:ring-yellow-500'
              }`}
            />
            {showInputError && (
              <p className="text-red-500 text-lg-custom mt-2">
                Voer exact "{confirmationText}" in om te bevestigen
              </p>
            )}
          </div>
        )}
        
        <div className="flex justify-center space-x-4">
          <button
            onClick={handleCancel}
            disabled={isLoading}
            className="px-8 py-3 text-yellow-500 bg-white border-2 border-yellow-500 rounded-lg hover:bg-yellow-50 disabled:opacity-50 font-medium transition-colors min-w-[140px]"
          >
            {cancelButtonText}
          </button>
          <button
            onClick={handleConfirm}
            disabled={isLoading || (requireTextInput && inputValue.toLowerCase() !== confirmationText?.toLowerCase())}
            className={`px-8 py-3 rounded-lg disabled:opacity-50 font-medium transition-colors min-w-[140px] ${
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
  )
}