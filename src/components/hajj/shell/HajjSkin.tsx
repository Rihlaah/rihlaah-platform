import { GENERIC_SKIN_ID } from '@/lib/utils/hajj-landing-styles';
import { genericHajjTheme } from '@/lib/utils/hajj-theme';
import {
  type CustomHajjTemplate,
  type CustomTemplateOrgInfo,
  resolveCustomHajjTemplate,
} from '@/components/booking/templates/TemplateRegistry';

import { genericHajjFont } from './GenericHajjFont';
import GenericHajjFooter from './GenericHajjFooter';
import GenericHajjHeader from './GenericHajjHeader';

import type { PublicHajjOrganization } from '@/lib/types/hajj';

// The booking page pulls its content up over the header band (-mt-[140px], 380 px from 1024 px) and
// keeps a 16 px gutter around a 7xl box.
const GENERIC_CONTENT_CLASS = 'relative z-10 -mt-[140px] px-4 lg:-mt-[380px]';

export function toTemplateOrg(organization: PublicHajjOrganization): CustomTemplateOrgInfo {
  return {
    companyName: organization.name,
    phone: organization.phone,
    email: organization.email,
    website: null,
    logoUrl: organization.logoUrl,
  };
}

/** The Celebrity Hajj skin when the organization has one, else the generic one. */
export function resolveHajjSkin(organization: PublicHajjOrganization): CustomHajjTemplate {
  return (
    resolveCustomHajjTemplate(organization.checkoutTemplate) ?? {
      skinId: GENERIC_SKIN_ID,
      photos: null,
      heroBandStyle: null,
      fontClassName: genericHajjFont.className,
      contentClassName: GENERIC_CONTENT_CLASS,
      theme: genericHajjTheme(organization),
      Header: GenericHajjHeader,
      Footer: GenericHajjFooter,
    }
  );
}
