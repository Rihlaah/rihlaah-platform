// Shown under the trip name when an admin created the trip while acting as the
// organization (card #511). Null when nothing needs to be said.
export function buildTripCreatedByText(
  createdOnBehalfByAdmin: boolean | null | undefined,
  organizationName: string | null | undefined,
): string | null {
  if (!createdOnBehalfByAdmin) {
    return null;
  }
  const organization = organizationName?.trim() || 'de organisatie';
  return `Aangemaakt door Rihlaah-beheer namens ${organization}`;
}
