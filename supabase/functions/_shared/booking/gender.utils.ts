// Booking Module - Gender Normalization Utilities
// Normalizes gender input to database-compatible values

/**
 * Normalizes gender input to "man" or "vrouw"
 *
 * Accepts:
 * - "man", "Man", "MAN", "m", "M", "male", "Male", "MALE"
 * - "vrouw", "Vrouw", "VROUW", "v", "V", "female", "Female", "FEMALE", "f", "F"
 *
 * @param input - Gender input string (case-insensitive)
 * @returns Normalized gender: "man" or "vrouw"
 * @throws Error if input is empty, null, or invalid
 */
export function normalizeGender(input: string | null | undefined): 'man' | 'vrouw' {
  if (!input) {
    throw new Error('Gender is required and cannot be null or empty');
  }

  const value = input.toLowerCase().trim();

  // Map to "man"
  if (['man', 'm', 'male'].includes(value)) {
    return 'man';
  }

  // Map to "vrouw"
  if (['vrouw', 'v', 'female', 'f'].includes(value)) {
    return 'vrouw';
  }

  throw new Error(
    `Invalid gender value: "${input}". Must be one of: man, vrouw, m, v, male, female`,
  );
}
