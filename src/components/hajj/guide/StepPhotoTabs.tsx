'use client';

import { type ReactNode, useState } from 'react';

import { FOCUS_RING } from '@/lib/utils/hajj-guide-styles';

interface StepPhotoTabsProps {
  photoToolSlot: ReactNode;
  standaloneHref: string;
  children: ReactNode;
}

type TabKey = 'explanation' | 'photos';

// Step 2 with the photo tool: "Uitleg | Foto's klaarmaken". The tool stays
// mounted while the other tab is shown, so a half-made photo is not lost.
export default function StepPhotoTabs({
  photoToolSlot,
  standaloneHref,
  children,
}: StepPhotoTabsProps) {
  const [tab, setTab] = useState<TabKey>('explanation');
  return (
    <div className="flex flex-col gap-5">
      <div role="tablist" aria-label="Stap 2" className="flex gap-2">
        <TabButton id="explanation" label="Uitleg" active={tab} onSelect={setTab} />
        <TabButton id="photos" label="Foto’s klaarmaken" active={tab} onSelect={setTab} />
      </div>
      <div role="tabpanel" id="guide-tab-explanation" hidden={tab !== 'explanation'}>
        {children}
      </div>
      <div
        role="tabpanel"
        id="guide-tab-photos"
        hidden={tab !== 'photos'}
        className="flex flex-col gap-3"
      >
        <a
          href={standaloneHref}
          target="_blank"
          rel="noopener noreferrer"
          className={`${FOCUS_RING} self-end text-sm font-medium text-[var(--hajj-accent-dark)] underline`}
        >
          Apart openen ↗
        </a>
        {photoToolSlot}
      </div>
    </div>
  );
}

interface TabButtonProps {
  id: TabKey;
  label: string;
  active: TabKey;
  onSelect: (tab: TabKey) => void;
}

function TabButton({ id, label, active, onSelect }: TabButtonProps) {
  const isActive = active === id;
  return (
    <button
      type="button"
      role="tab"
      aria-selected={isActive}
      aria-controls={`guide-tab-${id}`}
      onClick={() => onSelect(id)}
      className={`${FOCUS_RING} min-h-11 rounded-full px-5 py-2 text-[15px] font-bold ${
        isActive
          ? 'bg-[var(--hajj-ink)] text-white'
          : 'bg-[var(--hajj-surface-deep)] text-[var(--hajj-ink)]'
      }`}
    >
      {label}
    </button>
  );
}
