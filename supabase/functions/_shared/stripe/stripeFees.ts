// Stripe Application Fee Calculation
// Calculate platform fees for Stripe Connect

import type { ApplicationFeeCalculationInput } from "../booking/booking.types.ts";

/**
 * Calculate application fee amount
 * Formula: totalAmount * (applicationFeePercentage / 100)
 * 
 * @param input - Application fee calculation input
 * @returns Application fee amount in cents (for Stripe)
 */
export function calculateApplicationFee(
  input: ApplicationFeeCalculationInput,
): number {
  // If percentage is null or 0, return 0
  if (!input.applicationFeePercentage || input.applicationFeePercentage <= 0) {
    return 0;
  }

  // Calculate fee: totalAmount * (percentage / 100)
  const feeInEuros = input.totalAmount * (input.applicationFeePercentage / 100);
  
  // Round to 2 decimal places
  const feeRounded = Math.round(feeInEuros * 100) / 100;
  
  // Convert to cents for Stripe (multiply by 100 and round to integer)
  const feeInCents = Math.round(feeRounded * 100);
  
  return feeInCents;
}

/**
 * Get organization application fee percentage
 * @param supabase - Supabase client
 * @param organisationId - Organisation UUID
 * @returns Application fee percentage (0-100) or null
 */
export async function getOrganisationApplicationFeePercentage(
  supabase: any,
  organisationId: string,
): Promise<number | null> {
  const { data, error } = await supabase
    .from("organisaties")
    .select("application_fee_percentage")
    .eq("id", organisationId)
    .single();

  if (error || !data) {
    console.error("Error fetching application fee percentage:", error);
    return null;
  }

  return data.application_fee_percentage || null;
}

