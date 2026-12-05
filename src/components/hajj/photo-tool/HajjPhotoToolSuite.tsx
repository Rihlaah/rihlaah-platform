'use client';

import { useState } from 'react';

import { NUSUK_PHOTO_PRIVACY_NOTE } from '@/lib/hajj-photo/nusuk-photo-rules';
import { MUTED } from '@/lib/hajj-photo/photo-tool-classes';

import HajjPhotoTool from './HajjPhotoTool';

import type { NusukPhotoKind } from '@/lib/hajj-photo/nusuk-photo-rules';

const TABS: Array<{ kind: NusukPhotoKind; label: string }> = [
  { kind: 'pasfoto', label: 'Pasfoto' },
  { kind: 'passport', label: 'Paspoort' },
];

/** Both tools behind two tabs, download only: nothing is uploaded or stored. */
export default function HajjPhotoToolSuite() {
  const [active, setActive] = useState<NusukPhotoKind>('pasfoto');
  return (
    <div className="flex flex-col gap-4" data-testid="hajj-photo-tool-suite">
      <p className={`text-sm ${MUTED}`}>{NUSUK_PHOTO_PRIVACY_NOTE}</p>
      <div role="tablist" aria-label="Soort foto" className="flex gap-2">
        {TABS.map((tab) => {
          const selected = tab.kind === active;
          return (
            <button
              key={tab.kind}
              type="button"
              role="tab"
              id={`photo-tab-${tab.kind}`}
              aria-selected={selected}
              aria-controls={`photo-panel-${tab.kind}`}
              onClick={() => setActive(tab.kind)}
              className={`min-h-11 flex-1 rounded-[10px] border px-4 py-2 font-medium sm:flex-none ${
                selected
                  ? 'border-transparent bg-[color:var(--hajj-accent,#1f2937)] text-[color:var(--hajj-accent-text,#ffffff)]'
                  : 'border-[color:var(--hajj-line,#d1d5db)] bg-[color:var(--hajj-surface,#ffffff)] text-[color:var(--hajj-ink,#1f2937)]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
      <div role="tabpanel" id={`photo-panel-${active}`} aria-labelledby={`photo-tab-${active}`}>
        <HajjPhotoTool key={active} kind={active} showDownload />
      </div>
    </div>
  );
}
