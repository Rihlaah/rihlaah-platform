// Shapes for the admin-acts-as-organizer grant (card #281). Mirrors the DB
// contract: current_admin_org_session() / start_admin_org_session() rows.

export interface AdminOrgGrant {
  sessionId: string;
  organizationId: string;
  companyName: string;
  // Only current_admin_org_session() rows carry this; start_admin_org_session()
  // does not return it (the caller already knows the session just started).
  startedAt?: string;
  expiresAt: string;
}

export interface AdminPickerOrganization {
  id: string;
  companyName: string;
  status: string;
}
