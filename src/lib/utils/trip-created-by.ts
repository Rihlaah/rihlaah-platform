import { dutchText } from '@/lib/i18n/dutch-text';

import type { Translate } from '@/lib/i18n/translate';

// Shown under the trip name when an admin created the trip while acting as the
// organization (card #511). Null when nothing needs to be said.
export function buildTripCreatedByText(
  createdOnBehalfByAdmin: boolean | null | undefined,
  organizationName: string | null | undefined,
  translate: Translate = dutchText('trips.createdBy'),
): string | null {
  if (!createdOnBehalfByAdmin) {
    return null;
  }
  const organization = organizationName?.trim() || translate('fallbackOrganization');
  return translate('text', { organization });
}
