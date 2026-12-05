'use client';

import { type ReactNode, type RefObject, useEffect, useRef } from 'react';

import { FOCUS_RING } from '@/lib/utils/hajj-guide-styles';
import { HEADING_WEIGHT } from '@/lib/utils/hajj-landing-styles';

interface GuideDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  children: ReactNode;
}

// While open: Esc closes, the page behind does not scroll, focus moves into
// the drawer and back to the opener afterwards.
function useDrawerBehavior(isOpen: boolean, onClose: () => void) {
  const closeButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }
    const opener = document.activeElement as HTMLElement | null;
    closeButton.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose();
      }
    }
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('keydown', closeOnEscape);
      document.body.style.overflow = previousOverflow;
      opener?.focus();
    };
  }, [isOpen, onClose]);

  return closeButton;
}

// Mobile "Alle stappen" drawer with a shade.
export default function GuideDrawer({ isOpen, onClose, children }: GuideDrawerProps) {
  const closeButton = useDrawerBehavior(isOpen, onClose);
  if (!isOpen) {
    return null;
  }
  return (
    <div className="fixed inset-0 z-50 md:hidden">
      <button
        type="button"
        aria-label="Stappen sluiten"
        tabIndex={-1}
        onClick={onClose}
        className="absolute inset-0 bg-black/50"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Alle stappen"
        className="absolute inset-y-0 left-0 flex w-[88%] max-w-[360px] flex-col overflow-y-auto bg-white p-4 shadow-2xl"
      >
        <DrawerHeader closeButton={closeButton} onClose={onClose} />
        {children}
      </div>
    </div>
  );
}

function DrawerHeader({
  closeButton,
  onClose,
}: {
  closeButton: RefObject<HTMLButtonElement | null>;
  onClose: () => void;
}) {
  return (
    <div className="mb-3 flex items-center justify-between">
      <p className={`text-lg ${HEADING_WEIGHT} text-[var(--hajj-ink)]`}>Alle stappen</p>
      <button
        ref={closeButton}
        type="button"
        onClick={onClose}
        aria-label="Sluiten"
        className={`${FOCUS_RING} flex h-11 w-11 items-center justify-center rounded-full text-2xl text-[var(--hajj-ink)] hover:bg-[var(--hajj-surface-deep)]`}
      >
        <span aria-hidden="true">×</span>
      </button>
    </div>
  );
}
