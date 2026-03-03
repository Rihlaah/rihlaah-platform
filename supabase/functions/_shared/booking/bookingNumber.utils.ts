// Booking Module - Booking Number Generation Utilities

import type { BookingNumber } from './booking.types.ts';

/**
 * Generate booking number for an organisation
 * Format: BOOKING-{trip.reiscode}-{increment}
 *
 * Increment is global per organisation (not per trip)
 * Example:
 * - BOOKING-UM2025-001
 * - BOOKING-HAJJ2025-002
 * - BOOKING-RAMADAN2026-003
 *
 * This function uses an atomic transaction to ensure:
 * - Thread-safe increment
 * - No duplicate booking numbers
 * - Automatic sequence creation if missing
 *
 * @param supabaseClient - Supabase client with service role
 * @param organisationId - Organisation UUID
 * @param tripCode - Trip reiscode from trips table
 * @returns Generated booking number
 * @throws Error if organisationId or tripCode is invalid
 * @throws Error if sequence cannot be created or updated
 */
export async function generateBookingNumberForOrganisation(
  supabaseClient: any,
  organisationId: string,
  tripCode: string,
): Promise<BookingNumber> {
  // Validate inputs
  if (!organisationId || typeof organisationId !== 'string') {
    throw new Error('organisationId is required and must be a string');
  }

  if (!tripCode || typeof tripCode !== 'string' || tripCode.trim().length === 0) {
    throw new Error('tripCode is required and must be a non-empty string');
  }

  // Sanitize tripCode (remove any invalid characters for booking number)
  const sanitizedTripCode = tripCode
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');

  if (sanitizedTripCode.length === 0) {
    throw new Error(
      `Invalid tripCode: "${tripCode}" - must contain at least one alphanumeric character`,
    );
  }

  try {
    // Use RPC function for atomic increment
    // This ensures thread-safe increment even with concurrent requests
    const { data, error } = await supabaseClient.rpc('increment_booking_number', {
      p_organisatie_id: organisationId,
    });

    if (error) {
      // If sequence doesn't exist, try to create it and retry
      if (error.code === 'P0001' || error.message?.includes('sequence')) {
        // Create sequence if it doesn't exist
        const { error: insertError } = await supabaseClient
          .from('organisation_sequences')
          .insert({
            organisatie_id: organisationId,
            current_booking_number: 0,
          })
          .select()
          .single();

        if (insertError && insertError.code !== '23505') {
          // 23505 = unique violation (already exists), which is fine
          throw new Error(`Failed to create organisation sequence: ${insertError.message}`);
        }

        // Retry increment
        const { data: retryData, error: retryError } = await supabaseClient.rpc(
          'increment_booking_number',
          {
            p_organisatie_id: organisationId,
          },
        );

        if (retryError) {
          throw new Error(`Failed to increment booking number: ${retryError.message}`);
        }

        const increment = retryData;
        return formatBookingNumber(sanitizedTripCode, increment);
      }

      throw new Error(`Failed to increment booking number: ${error.message}`);
    }

    const increment = data;
    return formatBookingNumber(sanitizedTripCode, increment);
  } catch (error) {
    throw new Error(`Booking number generation failed: ${error.message}`);
  }
}

/**
 * Format booking number as BOOKING-{tripCode}-{increment}
 * Increment is zero-padded to 3 digits (001, 002, ..., 999, 1000, etc.)
 *
 * @param tripCode - Sanitized trip code
 * @param increment - Booking number increment (from sequence)
 * @returns Formatted booking number
 */
function formatBookingNumber(tripCode: string, increment: number): BookingNumber {
  // Zero-pad increment to at least 3 digits, but allow longer if needed
  const paddedIncrement = increment.toString().padStart(3, '0');
  return `BOOKING-${tripCode}-${paddedIncrement}`;
}
