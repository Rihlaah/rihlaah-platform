'use client';

import { useTranslations } from 'next-intl';

import type { ReactNode } from 'react';

interface StandardModalProps {
  isOpen: boolean;
  title: string;
  children: ReactNode;
  onClose: () => void;
  showCloseButton?: boolean;
  closeButtonText?: string;
  showCloseX?: boolean;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | 'custom';
  customWidth?: string;
  titleAlign?: 'left' | 'center';
}

const MAX_WIDTH_CLASSES: Record<string, string> = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-xl',
  '2xl': 'max-w-2xl',
  custom: 'max-w-[800px]',
};

function resolveWidthClass(maxWidth: string, customWidth?: string) {
  if (maxWidth === 'custom' && customWidth) {
    return customWidth;
  }
  return MAX_WIDTH_CLASSES[maxWidth] ?? MAX_WIDTH_CLASSES['2xl'];
}

function ModalCloseXButton({ onClose }: { onClose: () => void }) {
  const translate = useTranslations('common.actions');
  return (
    <button
      type="button"
      onClick={onClose}
      aria-label={translate('close')}
      className="absolute end-4 top-4 text-gray-600 transition-colors hover:text-gray-900"
    >
      <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M6 18L18 6M6 6l12 12"
        />
      </svg>
    </button>
  );
}

function ModalFooterButton({ onClose, text }: { onClose: () => void; text: string }) {
  return (
    <div className="flex justify-center gap-4">
      <button
        type="button"
        onClick={onClose}
        className="min-w-[140px] rounded-lg border-2 border-yellow-500 bg-white px-8 py-3 font-medium text-yellow-500 transition-colors hover:bg-yellow-50"
      >
        {text}
      </button>
    </div>
  );
}

export default function StandardModal({
  isOpen,
  title,
  children,
  onClose,
  showCloseButton = true,
  closeButtonText,
  showCloseX = true,
  maxWidth = '2xl',
  customWidth,
  titleAlign = 'center',
}: StandardModalProps) {
  const translate = useTranslations('common.actions');
  if (!isOpen) {
    return null;
  }

  const widthClass = resolveWidthClass(maxWidth, customWidth);
  const titleAlignClass = titleAlign === 'left' ? 'text-start' : 'text-center';

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.2)' }}
      onClick={onClose}
    >
      {/* A modal taller than the window scrolls inside the overlay instead of being cut off. */}
      <div className="flex min-h-full items-center justify-center p-4">
        <div
          className={`rounded-2xl bg-white shadow-xl ${widthClass} relative w-full min-w-0 overflow-x-hidden p-6 break-words sm:p-12`}
          onClick={(e) => e.stopPropagation()}
        >
          {showCloseX && <ModalCloseXButton onClose={onClose} />}

          <h3 className={`text-title mb-8 text-2xl font-semibold ${titleAlignClass}`}>{title}</h3>

          <div className="mb-12">{children}</div>

          {showCloseButton && (
            <ModalFooterButton onClose={onClose} text={closeButtonText ?? translate('close')} />
          )}
        </div>
      </div>
    </div>
  );
}
