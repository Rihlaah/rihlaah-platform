import type { ReactNode } from 'react';

// Pasfoto and passport copy side by side once the block itself is wide enough (28rem: from a tablet
// in landscape with the step list beside it), stacked on a phone. A slot with an open crop or
// check screen spans both columns (PhotoSlot).
export default function PhotoPair({ children }: { children: ReactNode }) {
  return (
    <div className="@container">
      <div className="grid gap-4 @md:grid-cols-2" data-testid="hajj-photo-pair">
        {children}
      </div>
    </div>
  );
}
