'use client';

import { DT_COLORS } from './DemoTravelTheme';

export type DemoTab = 'booking' | 'info' | 'photos' | 'faq';

interface DemoTravelTabsProps {
  activeTab: DemoTab;
  setActiveTab: (tab: DemoTab) => void;
}

interface TabConfig {
  key: DemoTab;
  label: string;
}

const TAB_CONFIG: TabConfig[] = [
  { key: 'booking', label: 'Prijzen en boeken' },
  { key: 'info', label: 'Reisinformatie' },
  { key: 'photos', label: "Foto's & video's" },
  { key: 'faq', label: 'Veelgestelde vragen' },
];

function DemoTravelTabButton({
  config,
  isActive,
  onSelect,
}: {
  config: TabConfig;
  isActive: boolean;
  onSelect: (tab: DemoTab) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(config.key)}
      className={`shrink-0 border-b-[3px] px-1 py-4 text-sm whitespace-nowrap transition-colors sm:text-base ${
        isActive ? 'font-bold' : 'font-medium text-gray-500 hover:text-gray-700'
      }`}
      style={{
        color: isActive ? DT_COLORS.dark : undefined,
        borderColor: isActive ? DT_COLORS.gold : 'transparent',
      }}
    >
      {config.label}
    </button>
  );
}

export default function DemoTravelTabs({ activeTab, setActiveTab }: DemoTravelTabsProps) {
  return (
    <div id="prijzen-en-boeken">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <nav
          className="flex gap-4 overflow-x-auto border-b border-gray-200 sm:gap-8"
          aria-label="Tabbladen"
        >
          {TAB_CONFIG.map((config) => (
            <DemoTravelTabButton
              key={config.key}
              config={config}
              isActive={activeTab === config.key}
              onSelect={setActiveTab}
            />
          ))}
        </nav>
      </div>
    </div>
  );
}
