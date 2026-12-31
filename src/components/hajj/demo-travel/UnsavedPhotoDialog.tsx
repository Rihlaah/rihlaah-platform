'use client';

// Card #861: asked before a registration goes out without a photo that was chosen.

import { useId } from 'react';

import { useTwoButtonDialog } from '@/hooks/hajj-photo/useTwoButtonDialog';

export function UnsavedPhotoDialog(props: { onBack: () => void; onSend: () => void }) {
  const titleId = useId();
  const { first, last, onKeyDown } = useTwoButtonDialog(props.onBack);
  return (
    <div className="h-ask">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="h-ask__box"
        onKeyDown={onKeyDown}
      >
        <p id={titleId} className="h-ask__question">
          Je foto is nog niet opgeslagen. Toch versturen zonder foto?
        </p>
        <div className="h-ask__actions">
          <button ref={first} type="button" className="btn btn--secondary" onClick={props.onBack}>
            Terug
          </button>
          <button ref={last} type="button" className="btn btn--primary" onClick={props.onSend}>
            Versturen zonder foto
          </button>
        </div>
      </div>
    </div>
  );
}
