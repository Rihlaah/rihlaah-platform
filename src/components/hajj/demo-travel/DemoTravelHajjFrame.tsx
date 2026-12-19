'use client';

import '@/components/booking/templates-demo-travels/demo-travel-site.css';
import './demo-travel-hajj.css';

import { DEMO_TRAVEL_FONT_VARIABLES } from '@/components/booking/templates-demo-travels/DemoTravelsFonts';
import DemoTravelsFooter from '@/components/booking/templates-demo-travels/DemoTravelsFooter';
import DemoTravelsHeader from '@/components/booking/templates-demo-travels/DemoTravelsHeader';
import { DemoTravelsIconSprite } from '@/components/booking/templates-demo-travels/DemoTravelsIcons';

import type { CustomTemplateOrgInfo } from '@/components/booking/templates/TemplateRegistry';

// Card #763: the Demo Travel site header and footer around the Hajj pages of the platform (the
// reverse-proxied page). The Hajj page is light only, so the theme stays on "light" here and the
// dark-mode switch is hidden by demo-travel-hajj.css.

const LIGHT_SITE = { linkBase: '', isDark: false, setTheme: () => undefined };

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div className={`dts-root dts-hajj ${DEMO_TRAVEL_FONT_VARIABLES}`} data-theme="light">
      {children}
    </div>
  );
}

export function DemoTravelHajjHeader({ org }: { org: CustomTemplateOrgInfo }) {
  return (
    <Frame>
      <DemoTravelsIconSprite />
      <DemoTravelsHeader org={org} site={LIGHT_SITE} />
    </Frame>
  );
}

export function DemoTravelHajjFooter({ org }: { org: CustomTemplateOrgInfo }) {
  return (
    <Frame>
      <DemoTravelsFooter org={org} site={LIGHT_SITE} />
    </Frame>
  );
}
