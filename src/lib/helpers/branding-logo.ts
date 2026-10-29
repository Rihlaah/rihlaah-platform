interface LogoFields {
  branding_logo_url?: string | null;
}

/**
 * The logo the branding form currently shows. An explicit `null` in the form
 * means "removed", which must win over the saved logo.
 */
export function resolveCurrentLogoUrl(
  editFormData: LogoFields,
  savedSettings: LogoFields | null,
): string | null {
  if ('branding_logo_url' in editFormData) {
    return editFormData.branding_logo_url ?? null;
  }
  return savedSettings?.branding_logo_url ?? null;
}
