import { isEnabledLocale } from '@/lib/i18n/locale-registry';
import { supabase } from '@/lib/supabase/client';

import type { Organization, OrganizationFormData } from '@/lib/types';

// ============================================================
// Organization Repository
// Extracted from lib/database.ts — organizationService
// ============================================================

/**
 * Card #816: only what an organizer may change on their own company. The status, the plan, the fee
 * and the Stripe account are Rihlaah's: the database refuses them (`guard_organizations_profile_columns`).
 */
function buildOrganizationUpdatePayload(
  formData: Partial<OrganizationFormData>,
): Record<string, unknown> {
  return {
    company_name: formData.company_name,
    address: formData.address,
    email: formData.email,
    postal_code: formData.postal_code,
    phone: formData.phone,
    city: formData.city,
    mobile: formData.mobile,
    contact_first_name: formData.contactFirstName,
    contact_last_name: formData.contactLastName,
    contact_mobile: formData.contactMobile,
    contact_email: formData.contactEmail,
    iban: formData.iban,
    vat_number: formData.vatNumber,
    billing_email: formData.billingEmail,
    coc_number: formData.cocNumber,
    default_locale: formData.defaultLocale,
    updated_at: new Date().toISOString(),
  };
}

export const organizationService = {
  async getById(id: string): Promise<Organization> {
    const { data, error } = await supabase.from('organizations').select('*').eq('id', id).single();

    if (error) {
      throw error;
    }

    return data as Organization;
  },

  async update(id: string, formData: Partial<OrganizationFormData>): Promise<Organization> {
    // Card #703: only an enabled language can be an organisation's default.
    if (formData.defaultLocale !== undefined && !isEnabledLocale(formData.defaultLocale)) {
      throw new Error('INVALID_DEFAULT_LOCALE');
    }
    const updateData = buildOrganizationUpdatePayload(formData);

    const { data, error } = await supabase
      .from('organizations')
      .update(updateData)
      .eq('id', id)
      .select()
      .single();

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    return data as Organization;
  },
};
