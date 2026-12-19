// Demo Travel checkout template (the Noor look of test.demotravel.nl).
// Not related to the Celebrity Holidays Hadj `CelebrityHolidaysHadj*` files under templates/.

import Image from 'next/image';

import {
  DTS_BUTTON_STYLE,
  DTS_COLORS,
  DTS_FONT_FAMILIES,
  DTS_SECONDARY_PILL_CLASS,
  DTS_SHADOWS,
} from './DemoTravelsTheme';
import { PhoneIcon, telHref } from './DemoTravelsUi';

import type { CustomTemplateOrgInfo } from '@/components/booking/templates/TemplateRegistry';

// The demotravel.nl wordmark style (Oswald 700, first word gold) applied to
// the organization's own name when no logo has been uploaded.
function Wordmark({ companyName }: { companyName: string }) {
  const [firstWord, ...otherWords] = companyName.trim().split(/\s+/);
  const hasOtherWords = otherWords.length > 0;
  return (
    <span
      className="block truncate"
      style={{
        fontFamily: DTS_FONT_FAMILIES.wordmark,
        fontWeight: 700,
        fontSize: 20,
        letterSpacing: '0.03em',
        textTransform: 'uppercase',
      }}
    >
      <span style={{ color: hasOtherWords ? DTS_COLORS.gold : DTS_COLORS.navy }}>{firstWord}</span>
      {hasOtherWords && <span style={{ color: DTS_COLORS.navy }}> {otherWords.join(' ')}</span>}
    </span>
  );
}

function OrgBrand({ org }: { org: CustomTemplateOrgInfo }) {
  if (!org.logoUrl) {
    return <Wordmark companyName={org.companyName} />;
  }
  return (
    <Image
      src={org.logoUrl}
      alt={org.companyName}
      width={180}
      height={45}
      className="h-[45px] w-auto max-w-[180px] object-contain object-left"
    />
  );
}

function PhonePill({ phone }: { phone: string }) {
  return (
    <a
      href={telHref(phone)}
      className={`${DTS_SECONDARY_PILL_CLASS} shrink-0 whitespace-nowrap`}
      style={DTS_BUTTON_STYLE}
    >
      <PhoneIcon />
      {phone}
    </a>
  );
}

// Logo (or wordmark) left, phone pill right, in Noor's floating pill bar. No site
// navigation: the organization's data has no website to link to.
export default function DemoTravelHeader({ org }: { org: CustomTemplateOrgInfo }) {
  return (
    <header className="sticky top-3 z-20 mx-auto mt-3 w-[min(100%-2rem,1240px)]">
      <div
        className="flex min-h-16 items-center justify-between gap-4 rounded-full py-2 pr-2.5 pl-4 backdrop-blur-md sm:pl-6"
        style={{ background: DTS_COLORS.headerGlass, boxShadow: DTS_SHADOWS.medium }}
      >
        <div className="min-w-0">
          <OrgBrand org={org} />
        </div>
        {org.phone && <PhonePill phone={org.phone} />}
      </div>
    </header>
  );
}
