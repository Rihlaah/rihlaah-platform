// Booking Module - Token Generation Utilities
// For after-booking flow (completion tokens)

import type { BookingCompletionToken } from "./booking.types.ts";

/**
 * Generate a secure random token for booking completion
 * Token should be 32+ characters, non-guessable
 * 
 * @returns Random token string (URL-safe base64, 32+ characters)
 */
export function generateBookingCompletionToken(): BookingCompletionToken {
  // Generate 32 random bytes
  const randomBytes = new Uint8Array(32);
  crypto.getRandomValues(randomBytes);
  
  // Convert to base64url (URL-safe base64)
  // Replace + with -, / with _, and remove padding =
  const base64 = btoa(String.fromCharCode(...randomBytes));
  const token = base64
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=/g, "");
  
  return token;
}

/**
 * Get expiry date for booking completion token
 * Default: 14 days from now (as per prompt requirements)
 * 
 * @returns Expiry date as ISO string
 */
export function getBookingCompletionExpiryDate(): string {
  const now = new Date();
  const expiryDate = new Date(now);
  expiryDate.setDate(expiryDate.getDate() + 14); // 14 days from now
  return expiryDate.toISOString();
}

