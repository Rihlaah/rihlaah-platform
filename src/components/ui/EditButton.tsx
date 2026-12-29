import React from 'react';
import Image from 'next/image';
import { useTranslations } from 'next-intl';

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
  const translate = useTranslations('common.actions');
  return (
    <button
      onClick={onClick}
      className={cn('transition-opacity hover:opacity-80', className)}
      aria-label={translate('edit')}
    >
      <Image
        src="/icons/Edit_icon.png"
        alt={translate('edit')}
        width={32}
        height={32}
        className={sizeClasses[size]}
      />
    </button>
  );
}
