'use client';

import { CHH_COLORS, CHH_CONTAINER } from './CelebrityHolidaysHadjTheme';

export type DemoTab = 'booking' | 'info' | 'photos' | 'faq';

interface CelebrityHolidaysHadjTabsProps {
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

// Reference tab title (card #203): 20px / 500 / 0.01em, 10px bottom padding
// and a 5px bottom border -- gold on the active tab, transparent otherwise.
// The bar itself has no rule underneath it. 16px / lh 24 on mobile (#234).
function CelebrityHolidaysHadjTabButton({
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
      className={`shrink-0 border-b-[5px] pb-[10px] text-[16px] leading-[24px] font-medium tracking-[0.01em] whitespace-nowrap transition-colors md:text-[20px] md:leading-[1.5] ${
        isActive ? 'text-[#231F20]' : 'text-[#6A6965] hover:text-[#231F20]'
      }`}
      style={{ borderColor: isActive ? CHH_COLORS.gold : 'transparent' }}
    >
      {config.label}
    </button>
  );
}

export default function CelebrityHolidaysHadjTabs({
  activeTab,
  setActiveTab,
}: CelebrityHolidaysHadjTabsProps) {
  // The tab bar sits 90px below the product section on the reference (70px
  // on mobile), with 35px (15px on mobile) between the tabs.
  return (
    <div id="prijzen-en-boeken" className="pt-[70px] lg:pt-[90px]">
      <div className={CHH_CONTAINER}>
        <nav className="flex gap-[15px] overflow-x-auto md:gap-[35px]" aria-label="Tabbladen">
          {TAB_CONFIG.map((config) => (
            <CelebrityHolidaysHadjTabButton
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
