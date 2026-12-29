'use client';

// Card #763: the frame of the Demo Travel site around its Hajj page on the platform.

import { brandNameOf } from '@/lib/services/hajj-demo-travel/platform-page-data';
import { HAJJ_NAV_PATH } from '@/lib/utils/demo-travel-site-links';
import DemoTravelsShell from '@/components/booking/templates-demo-travels/DemoTravelsShell';

import type { PublicHajjOrganization } from '@/lib/types/hajj';
import type { ReactNode } from 'react';

// A mobile number as the site writes it: 06 12 34 56 78.
function readablePhone(phone: string | null): string | null {
  return phone?.replace(/^(06)(\d{2})(\d{2})(\d{2})(\d{2})$/, '$1 $2 $3 $4 $5') ?? null;
}

interface DemoTravelHajjShellProps {
  organization: PublicHajjOrganization;
  children: ReactNode;
}

export default function DemoTravelHajjShell({ organization, children }: DemoTravelHajjShellProps) {
  const { name, phone, email, business } = organization;
  return (
    <DemoTravelsShell
      org={{
        ...business,
        companyName: brandNameOf(name),
        phone: readablePhone(phone),
        email,
        website: null,
        // The site shows its wordmark, not an uploaded logo.
        logoUrl: null,
      }}
      currentPath={HAJJ_NAV_PATH}
    >
      {children}
    </DemoTravelsShell>
  );
}
