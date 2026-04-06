'use server';

import { getOrganizationBranding as getOrganizationBrandingFromService } from '@/lib/services/branding/branding-service';

export async function getOrganizationBranding(organizationId: string) {
  return getOrganizationBrandingFromService(organizationId);
}
