import React from 'react'

interface PageTitleProps {
  title: string
  subtitle?: string
  className?: string
}

export default function PageTitle({ title, subtitle, className = '' }: PageTitleProps) {
  return (
    <div className={`mb-6 ${className}`}>
      <h1 className="text-3xl font-bold text-[#F4B201] tracking-tight">
        {title}
      </h1>
      {subtitle && (
        <p className="mt-2 text-base text-gray-600">
          {subtitle}
        </p>
      )}
    </div>
  )
}

