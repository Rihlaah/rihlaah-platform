import { GENERIC_SKIN_ID } from '@/lib/utils/hajj-landing-styles';
import { genericHajjTheme } from '@/lib/utils/hajj-theme';
import {
  type CustomHajjTemplate,
  type CustomTemplateOrgInfo,
  resolveCustomHajjTemplate,
} from '@/components/booking/templates/TemplateRegistry';

import GenericHajjFooter from './GenericHajjFooter';
import GenericHajjHeader from './GenericHajjHeader';

import type { PublicHajjOrganization } from '@/lib/types/hajj';

const GENERIC_FONT_CLASS = '';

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
      guideBackgroundStyle: null,
      fontClassName: GENERIC_FONT_CLASS,
      theme: genericHajjTheme(organization),
      Header: GenericHajjHeader,
      Footer: GenericHajjFooter,
    }
  );
}
