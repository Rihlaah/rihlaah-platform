'use client'

import React from 'react'

interface PageContainerProps {
  children: React.ReactNode
  className?: string
  as?: 'div' | 'main' | 'section'
}

export default function PageContainer({ 
  children, 
  className = '',
  as: Component = 'div'
}: PageContainerProps) {
  const baseClasses = 'max-w-screen-2xl mx-auto px-4 sm:px-6 lg:px-8 py-8'
  const combinedClasses = className 
    ? `${baseClasses} ${className}` 
    : baseClasses

  return (
    <Component className={combinedClasses}>
      {children}
    </Component>
  )
}

