import React from 'react'
import Image from 'next/image'

interface LogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl' | '2xl'
  showTagline?: boolean
  className?: string
}

export default function Logo({ size = 'md', showTagline = true, className = '' }: LogoProps) {
  const sizeClasses = {
    sm: 'w-24 h-12',
    md: 'w-32 h-16',
    lg: 'w-40 h-20',
    xl: 'w-48 h-24',
    '2xl': 'w-64 h-32'
  }

  return (
    <div className={`${className}`}>
      <Image
        src="/Rihlah logo_met ondertitel_v4.png"
        alt="Rihlaah Logo"
        width={192}
        height={96}
        className={`${sizeClasses[size]} object-contain`}
        style={{ width: 'auto', height: 'auto' }}
        priority
      />
    </div>
  )
}
