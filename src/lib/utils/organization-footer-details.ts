// Address and registration numbers a checkout template may print in its footer.
// Shared by every page that builds the template's `org` (booking, success,
// cancel, not-found) so they select and map the same columns.

export const ORGANIZATION_FOOTER_COLUMNS = 'address, postal_code, city, coc_number, vat_number';

export interface OrganizationFooterRow {
  address?: string | null;
  postal_code?: string | null;
  city?: string | null;
  coc_number?: string | null;
  vat_number?: string | null;
}

export interface OrganizationFooterDetails {
  address: string | null;
  postalCode: string | null;
  city: string | null;
  cocNumber: string | null;
  vatNumber: string | null;
}

function valueOrNull(value: string | null | undefined): string | null {
  return value || null;
}

export function toOrganizationFooterDetails(
  row: OrganizationFooterRow | null | undefined,
): OrganizationFooterDetails {
  return {
    address: valueOrNull(row?.address),
    postalCode: valueOrNull(row?.postal_code),
    city: valueOrNull(row?.city),
    cocNumber: valueOrNull(row?.coc_number),
    vatNumber: valueOrNull(row?.vat_number),
  };
}
