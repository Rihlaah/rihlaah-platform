// Storage helpers for managing current organisation selection
// Uses localStorage to persist organisation choice across sessions

const STORAGE_KEY = 'current_organisatie_id';

/**
 * Get the currently selected organisation ID from storage
 * @returns The organisation ID or null if not set
 */
export function getCurrentOrganisatieId(): string | null {
  if (typeof window === 'undefined') {
    return null;
  }

  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch (error) {
    console.error('Error reading current organisatie ID from storage:', error);
    return null;
  }
}

/**
 * Set the currently selected organisation ID in storage
 * @param organisatieId The organisation ID to store
 */
export function setCurrentOrganisatieId(organisatieId: string): void {
  if (typeof window === 'undefined') {
    return;
  }

  try {
    localStorage.setItem(STORAGE_KEY, organisatieId);
  } catch (error) {
    console.error('Error saving current organisatie ID to storage:', error);
  }
}

/**
 * Clear the currently selected organisation ID from storage
 */
export function clearCurrentOrganisatieId(): void {
  if (typeof window === 'undefined') {
    return;
  }

  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch (error) {
    console.error('Error clearing current organisatie ID from storage:', error);
  }
}
