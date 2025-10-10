'use client'

import React from 'react'

interface SelectOption {
  value: string
  label: string
}

interface SelectFieldProps {
  value: string
  onChange: (value: string) => void
  options: SelectOption[]
  placeholder?: string
  className?: string
  disabled?: boolean
  required?: boolean
}

export default function SelectField({
  value,
  onChange,
  options,
  placeholder,
  className = '',
  disabled = false,
  required = false
}: SelectFieldProps) {
  const baseClasses = "px-3 py-2 border border-yellow-400 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-yellow-400 transition-colors"
  const disabledClasses = disabled ? "bg-gray-100 cursor-not-allowed opacity-60" : ""
  
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      disabled={disabled}
      required={required}
      className={`${baseClasses} ${disabledClasses} ${className}`}
    >
      {placeholder && (
        <option value="">{placeholder}</option>
      )}
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  )
}
