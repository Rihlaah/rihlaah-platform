// Demo Travels checkout template (demotravel.nl look).
// Not related to the Celebrity Holidays Hadj `CelebrityHolidaysHadj*` files under templates/.

import { DEMO_TRAVELS_FONT_VARIABLES } from './DemoTravelsFonts';
import DemoTravelsFooter from './DemoTravelsFooter';
import DemoTravelsHeader from './DemoTravelsHeader';
import {
  DTS_COLORS,
  DTS_CONTENT_MAX_WIDTH,
  DTS_FONT_FAMILIES,
  DTS_FONT_SIZES,
  DTS_PAGE_HAZE,
} from './DemoTravelsTheme';

import type { CustomTemplateOrgInfo } from '@/components/booking/templates/TemplateRegistry';
import type { ReactNode } from 'react';

interface DemoTravelsShellProps {
  org: CustomTemplateOrgInfo;
  children: ReactNode;
  // narrow = the 760px success/cancel column, wide = the checkout grid.
  contentWidth?: keyof typeof DTS_CONTENT_MAX_WIDTH;
}

// Fixed (non-scrolling) so the haze stays put behind the content, like the
// blurred backdrop in the reference screenshot.
function PageHaze() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10"
      style={{ backgroundImage: DTS_PAGE_HAZE }}
    />
  );
}

// Page frame shared by every Demo Travels page: cream base + haze, header,
// a centred content column and the footer.
export default function DemoTravelsShell({
  org,
  children,
  contentWidth = 'narrow',
}: DemoTravelsShellProps) {
  return (
    <div
      className={`relative isolate flex min-h-screen flex-col antialiased ${DEMO_TRAVELS_FONT_VARIABLES}`}
      style={{
        background: DTS_COLORS.background,
        color: DTS_COLORS.navy,
        fontFamily: DTS_FONT_FAMILIES.body,
        fontSize: DTS_FONT_SIZES.body,
        lineHeight: 1.55,
      }}
    >
      <PageHaze />
      <DemoTravelsHeader org={org} />
      <main className="flex flex-1 flex-col">
        <div
          className="mx-auto w-full px-4 pt-8 pb-12 sm:px-12 sm:pt-10 sm:pb-20"
          style={{ maxWidth: DTS_CONTENT_MAX_WIDTH[contentWidth] }}
        >
          {children}
        </div>
      </main>
      <DemoTravelsFooter org={org} />
    </div>
  );
}
