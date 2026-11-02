// Demo Travels checkout template (demotravel.nl look).
// Not related to the Celebrity Holidays Hadj `CelebrityHolidaysHadj*` files under templates/.

import { DTS_COLORS, DTS_FONT_SIZES } from './DemoTravelsTheme';
import { telHref } from './DemoTravelsUi';

import type { CustomTemplateOrgInfo } from '@/components/booking/templates/TemplateRegistry';
import type { ReactNode } from 'react';

function FooterLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} className="no-underline hover:underline" style={{ color: DTS_COLORS.navy }}>
      {children}
    </a>
  );
}

// "© <year> <companyName>" left, the organization's e-mail and phone right.
export default function DemoTravelsFooter({ org }: { org: CustomTemplateOrgInfo }) {
  return (
    <footer
      className="mt-auto flex flex-wrap items-center justify-between gap-3 px-4 py-5 sm:px-12 sm:py-8"
      style={{ borderTop: `1px solid ${DTS_COLORS.divider}`, fontSize: DTS_FONT_SIZES.small }}
    >
      <span style={{ color: DTS_COLORS.muted }}>
        © {new Date().getFullYear()} {org.companyName}
      </span>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        {org.email && <FooterLink href={`mailto:${org.email}`}>{org.email}</FooterLink>}
        {org.phone && <FooterLink href={telHref(org.phone)}>{org.phone}</FooterLink>}
      </div>
    </footer>
  );
}
