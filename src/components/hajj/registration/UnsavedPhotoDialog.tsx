'use client';

import { type KeyboardEvent, useEffect, useId, useRef } from 'react';

import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '@/lib/utils/hajj-guide-styles';
import { CARD_TITLE_PERSON } from '@/lib/utils/hajj-landing-styles';
import { useHajjCopy } from '@/components/hajj/shell/HajjCopy';

interface UnsavedPhotoDialogProps {
  onBack: () => void;
  onSend: () => void;
}

// The keyboard stays between the two buttons; Escape is "Terug".
function useDialogKeys(onBack: () => void) {
  const first = useRef<HTMLButtonElement>(null);
  const last = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    first.current?.focus();
  }, []);
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      onBack();
      return;
    }
    const edge = event.shiftKey ? first.current : last.current;
    if (event.key === 'Tab' && document.activeElement === edge) {
      event.preventDefault();
      (event.shiftKey ? last.current : first.current)?.focus();
    }
  };
  return { first, last, onKeyDown };
}

/** Card #861: asked before a registration goes out without a photo that was chosen. */
export default function UnsavedPhotoDialog({ onBack, onSend }: UnsavedPhotoDialogProps) {
  const copy = useHajjCopy();
  const titleId = useId();
  const { first, last, onKeyDown } = useDialogKeys(onBack);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={onKeyDown}
        className="flex w-full max-w-md flex-col gap-6 rounded-2xl bg-white p-6 text-start shadow-2xl [[data-hajj-skin=celebrity]_&]:rounded-[10px]"
      >
        <p id={titleId} className={CARD_TITLE_PERSON}>
          {copy('registration.documents.unsaved.question')}
        </p>
        <div className="flex flex-wrap justify-end gap-3">
          <button ref={first} type="button" className={SECONDARY_BUTTON} onClick={onBack}>
            {copy('registration.documents.unsaved.back')}
          </button>
          <button ref={last} type="button" className={PRIMARY_BUTTON} onClick={onSend}>
            {copy('registration.documents.unsaved.send')}
          </button>
        </div>
      </div>
    </div>
  );
}
