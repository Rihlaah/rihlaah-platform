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
  } catch (error) {
    console.error('Error reading current organization ID from storage:', error);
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
  } catch (error) {
    console.error('Error saving current organization ID to storage:', error);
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
  } catch (error) {
    console.error('Error clearing current organization ID from storage:', error);
  }
}
