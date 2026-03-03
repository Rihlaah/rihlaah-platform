/**
 * Helper functions for managing the current role in sessionStorage
 * Uses sessionStorage (not localStorage) because role selection is only for the current session
 */

export function setCurrentRole(role: string) {
  if (typeof window !== 'undefined') {
    sessionStorage.setItem('current_role', role);
  }
}

export function getCurrentRole(): string | null {
  if (typeof window !== 'undefined') {
    return sessionStorage.getItem('current_role');
  }
  return null;
}

export function clearCurrentRole() {
  if (typeof window !== 'undefined') {
    sessionStorage.removeItem('current_role');
  }
}
