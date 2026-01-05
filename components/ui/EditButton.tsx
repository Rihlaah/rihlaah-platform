import React from 'react'
import { cn } from '@/lib/utils'

interface EditButtonProps {
  onClick: () => void
  className?: string
  size?: 'sm' | 'md' | 'lg'
}

const sizeClasses = {
  sm: 'w-4 h-4',
  md: 'w-[20px] h-[25px]',
  lg: 'w-8 h-8'
}

export default function EditButton({ onClick, className, size = 'md' }: EditButtonProps) {
  return (
    <button
      onClick={onClick}
      className={cn("hover:opacity-80 transition-opacity", className)}
      aria-label="Bewerken"
    >
      <img 
        src="/Edit_icon.png" 
        alt="Bewerken" 
        className={sizeClasses[size]}
      />
    </button>
  )
}

