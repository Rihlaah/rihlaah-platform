'use client'

import { useState, useRef, useEffect } from 'react'
import { ChevronDown, Check } from 'lucide-react'

interface MultiSelectOption {
  value: string
  label: string
}

interface MultiSelectProps {
  options: MultiSelectOption[]
  selectedValues: string[]
  onChange: (values: string[]) => void
  placeholder?: string
  singularLabel?: string // Bijv. "reis" voor "1 reis geselecteerd"
  pluralLabel?: string // Bijv. "reizen" voor "2 reizen geselecteerd"
}

export default function MultiSelect({
  options,
  selectedValues,
  onChange,
  placeholder = 'Selecteer opties',
  singularLabel = 'item',
  pluralLabel = 'items',
}: MultiSelectProps) {
  const [isOpen, setIsOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside)
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [isOpen])

  const handleSelectAll = () => {
    onChange([])
  }

  const handleToggleOption = (value: string) => {
    if (selectedValues.includes(value)) {
      // Remove from selection
      onChange(selectedValues.filter(v => v !== value))
    } else {
      // Add to selection
      onChange([...selectedValues, value])
    }
  }

  const getButtonText = () => {
    if (selectedValues.length === 0) {
      return placeholder
    }
    
    if (selectedValues.length === 1) {
      const selectedOption = options.find(opt => opt.value === selectedValues[0])
      return selectedOption?.label || placeholder
    }
    
    return `${selectedValues.length} ${pluralLabel} geselecteerd`
  }

  const isAllSelected = selectedValues.length === 0

  return (
    <div ref={containerRef} className="relative">
      {/* Button */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full px-4 py-2 text-left bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent flex items-center justify-between hover:bg-gray-50 transition-colors"
      >
        <span className="text-gray-700 truncate">{getButtonText()}</span>
        <ChevronDown 
          className={`w-4 h-4 text-gray-500 flex-shrink-0 ml-2 transition-transform ${
            isOpen ? 'transform rotate-180' : ''
          }`}
        />
      </button>

      {/* Dropdown */}
      {isOpen && (
        <div className="absolute z-50 w-full mt-2 bg-white border border-gray-300 rounded-lg shadow-lg max-h-60 overflow-auto">
          {/* Select All Option */}
          <button
            type="button"
            onClick={handleSelectAll}
            className="w-full px-4 py-2 text-left hover:bg-gray-50 flex items-center gap-2 transition-colors"
          >
            <div className={`w-4 h-4 border-2 rounded flex items-center justify-center flex-shrink-0 ${
              isAllSelected 
                ? 'bg-yellow-500 border-yellow-500' 
                : 'border-gray-300'
            }`}>
              {isAllSelected && <Check className="w-3 h-3 text-white" />}
            </div>
            <span className="text-gray-700 font-medium">{placeholder}</span>
          </button>

          {/* Divider */}
          <div className="border-t border-gray-200"></div>

          {/* Options */}
          {options.map((option) => {
            const isSelected = selectedValues.includes(option.value)
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => handleToggleOption(option.value)}
                className="w-full px-4 py-2 text-left hover:bg-gray-50 flex items-center gap-2 transition-colors"
              >
                <div className={`w-4 h-4 border-2 rounded flex items-center justify-center flex-shrink-0 ${
                  isSelected 
                    ? 'bg-yellow-500 border-yellow-500' 
                    : 'border-gray-300'
                }`}>
                  {isSelected && <Check className="w-3 h-3 text-white" />}
                </div>
                <span className="text-gray-700">{option.label}</span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
