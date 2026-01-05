import React from 'react'

interface SectionTitleProps {
  title: string
  className?: string
}

export default function SectionTitle({ title, className = '' }: SectionTitleProps) {
  return (
    <h2 className={`text-lg font-semibold text-gray-900 mb-4 ${className}`}>
      {title}
    </h2>
  )
}

