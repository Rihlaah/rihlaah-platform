'use client';

import { effectiveSpokenLanguages, type SpokenLanguageCode } from '@/lib/spoken-languages';
import { useOrgBookingSettings } from '@/hooks/queries/useSettings';

/**
 * Card #735 (findings): the spoken languages the organisation offers in its booking
 * settings, in display order. Nothing chosen (or not loaded yet) means every language.
 */
export function useOrganizationSpokenLanguages(
  organizationId: string | null | undefined,
): SpokenLanguageCode[] {
  const { data } = useOrgBookingSettings(organizationId ?? '');
  const settings = data as { spoken_languages?: unknown } | undefined;
  return effectiveSpokenLanguages(settings?.spoken_languages, null);
}
