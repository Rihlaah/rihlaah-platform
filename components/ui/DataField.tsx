import React from 'react'

interface DataFieldProps {
  label: string
  value: string | React.ReactNode
  className?: string
}

export default function DataField({ label, value, className = '' }: DataFieldProps) {
  return (
    <div className={className}>
      <label className="block text-sm font-medium text-gray-500 mb-1">
        {label}
      </label>
      <div className="block text-base text-gray-900 font-medium break-words">
        {value}
      </div>
    </div>
  )
}

