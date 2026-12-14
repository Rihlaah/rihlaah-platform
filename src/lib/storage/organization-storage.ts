// Storage helpers for managing current organization selection
// Uses localStorage to persist organization choice across sessions

const STORAGE_KEY = 'current_organization_id';

/**
 * Get the currently selected organization ID from storage
 * @returns The organization ID or null if not set
 */
export function getCurrentOrganizationId(): string | null {
  if (typeof window === 'undefined') {
    return null;
  }

  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

/**
 * Set the currently selected organization ID in storage
 * @param organizationId The organization ID to store
 */
export function setCurrentOrganizationId(organizationId: string): void {
  if (typeof window === 'undefined') {
    return;
  }

  try {
    localStorage.setItem(STORAGE_KEY, organizationId);
  } catch {
    // intentionally ignored
  }
}

/**
 * Clear the currently selected organization ID from storage
 */
export function clearCurrentOrganizationId(): void {
  if (typeof window === 'undefined') {
    return;
  }

  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // intentionally ignored
  }
}

/**
 * Adds this tab's organization as `organization_id` to an edge-function URL.
 * A user who organizes for two organizations has a users row in each, so the
 * backend cannot tell which one the tab means without it.
 */
export function withSelectedOrganization(url: string): string {
  const organizationId = getCurrentOrganizationId();
  if (!organizationId) {
    return url;
  }
  const scoped = new URL(url);
  scoped.searchParams.set('organization_id', organizationId);
  return scoped.toString();
}
