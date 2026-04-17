import React from 'react';
import Image from 'next/image';

import { cn } from '@/lib/helpers/utils';

interface EditButtonProps {
  onClick: () => void;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}

const sizeClasses = {
  sm: 'w-4 h-4',
  md: 'w-[20px] h-[25px]',
  lg: 'w-8 h-8',
};

export default function EditButton({ onClick, className, size = 'md' }: EditButtonProps) {
  return (
    <button
      onClick={onClick}
      className={cn('transition-opacity hover:opacity-80', className)}
      aria-label="Bewerken"
    >
      <Image
        src="/icons/Edit_icon.png"
        alt="Bewerken"
        width={32}
        height={32}
        className={sizeClasses[size]}
      />
    </button>
  );
}
