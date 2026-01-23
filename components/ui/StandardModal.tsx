'use client'

import { ReactNode } from 'react'

interface StandardModalProps {
  isOpen: boolean
  title: string
  children: ReactNode
  onClose: () => void
  showCloseButton?: boolean
  closeButtonText?: string
  showCloseX?: boolean
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | 'custom'
  customWidth?: string
  titleAlign?: 'left' | 'center'
}

export default function StandardModal({
  isOpen,
  title,
  children,
  onClose,
  showCloseButton = true,
  closeButtonText = 'Sluiten',
  showCloseX = true,
  maxWidth = '2xl',
  customWidth,
  titleAlign = 'center'
}: StandardModalProps) {
  if (!isOpen) return null

  const maxWidthClasses = {
    sm: 'max-w-sm',
    md: 'max-w-md', 
    lg: 'max-w-lg',
    xl: 'max-w-xl',
    '2xl': 'max-w-2xl',
    custom: 'max-w-[800px]' // Fixed width for note modal
  }

  return (
    <div 
      className="fixed inset-0 flex items-center justify-center z-50" 
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.2)' }}
      onClick={onClose}
    >
      <div 
        className={`bg-white rounded-2xl shadow-xl ${maxWidth === 'custom' && customWidth ? customWidth : maxWidthClasses[maxWidth]} w-full mx-4 p-12 relative`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close Button (X) */}
        {showCloseX && (
          <button
            onClick={onClose}
            className="absolute top-4 right-4 text-gray-400 hover:text-gray-600 transition-colors"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        )}
        
        {/* Title */}
        <h3 className={`text-2xl font-semibold text-yellow-500 mb-8 ${titleAlign === 'left' ? 'text-left' : 'text-center'}`}>
          {title}
        </h3>
        
        {/* Content */}
        <div className="mb-12">
          {children}
        </div>
        
        {/* Close Button (Bottom) - Only show if showCloseButton is true */}
        {showCloseButton && (
          <div className="flex justify-center space-x-4">
            <button
              onClick={onClose}
              className="px-8 py-3 text-yellow-500 bg-white border-2 border-yellow-500 rounded-lg hover:bg-yellow-50 font-medium transition-colors min-w-[140px]"
            >
              {closeButtonText}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
