'use server'

import { createClient } from '@supabase/supabase-js'
import type { DiscountCode, DiscountCodeTrip } from '@/lib/types'

// Initialize Supabase admin client (service role for server actions)
// This bypasses RLS so anonymous users can validate discount codes
const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  }
)

export interface ValidateDiscountResult {
  success: boolean
  message?: string // Error message or success message ("Korting toegepast: -€50")
  discountAmount: number
  codeId?: string // The ID of the code to save in the booking later
  codeType?: 'fixed' | 'percentage' // For UI display
}

/**
 * Validates a discount code for a specific booking and calculates the discount amount.
 * 
 * @param code - The discount code string (case insensitive)
 * @param organisatieId - The organization ID
 * @param tripId - The trip ID
 * @param totalAmount - Current total amount of the booking
 * @param paxCount - Number of travelers
 * @returns Validation result with discount amount or error message
 */
export async function validateDiscountCode(
  code: string,
  organisatieId: string,
  tripId: string,
  totalAmount: number,
  paxCount: number
): Promise<ValidateDiscountResult> {
  try {
    console.log('[validateDiscountCode] Starting validation:', {
      code,
      organisatieId,
      tripId,
      totalAmount,
      paxCount,
    })

    // Step 1: Normalize code to uppercase for case-insensitive search
    const normalizedCode = code.trim().toUpperCase()

    if (!normalizedCode) {
      return {
        success: false,
        message: 'Code ongeldig.',
        discountAmount: 0,
      }
    }

    // Step 2: Fetch discount code from database
    const { data: discountCode, error: fetchError } = await supabaseAdmin
      .from('discount_codes')
      .select(`
        *,
        discount_code_trips (
          trip_id
        )
      `)
      .eq('organisatie_id', organisatieId)
      .ilike('code', normalizedCode) // Case-insensitive search
      .single()

    if (fetchError || !discountCode) {
      console.log('[validateDiscountCode] Code not found:', fetchError)
      return {
        success: false,
        message: 'Code ongeldig.',
        discountAmount: 0,
      }
    }

    console.log('[validateDiscountCode] Code found:', discountCode.id)

    // Step 3: Validation checks
    const now = new Date()

    // Check if code is active (not expired and not started yet)
    if (discountCode.starts_at) {
      const startsAt = new Date(discountCode.starts_at)
      if (startsAt > now) {
        return {
          success: false,
          message: 'Code is nog niet geldig.',
          discountAmount: 0,
        }
      }
    }

    if (discountCode.expires_at) {
      const expiresAt = new Date(discountCode.expires_at)
      if (expiresAt < now) {
        return {
          success: false,
          message: 'Code is verlopen.',
          discountAmount: 0,
        }
      }
    }

    // Check max uses
    if (discountCode.max_uses !== null && discountCode.used_count >= discountCode.max_uses) {
      return {
        success: false,
        message: 'Het limiet van deze code is bereikt.',
        discountAmount: 0,
      }
    }

    // Check minimum booking amount
    if (discountCode.min_booking_amount !== null && totalAmount < discountCode.min_booking_amount) {
      const minAmountFormatted = new Intl.NumberFormat('nl-NL', {
        style: 'currency',
        currency: 'EUR',
      }).format(discountCode.min_booking_amount)

      return {
        success: false,
        message: `Minimale besteding van ${minAmountFormatted} vereist.`,
        discountAmount: 0,
      }
    }

    // Check trip validity
    if (!discountCode.applies_to_all_trips) {
      // Get trip IDs from the junction table
      const tripIds = (discountCode.discount_code_trips as DiscountCodeTrip[] | null)?.map(
        (dct) => dct.trip_id
      ) || []

      if (!tripIds.includes(tripId)) {
        return {
          success: false,
          message: 'Code niet geldig voor deze reis.',
          discountAmount: 0,
        }
      }
    }

    // Step 4: Calculate discount amount
    let discountAmount = 0

    if (discountCode.discount_type === 'fixed') {
      // Fixed amount discount
      if (discountCode.discount_scope === 'total') {
        // Fixed amount off total
        discountAmount = discountCode.value
      } else {
        // Fixed amount per person
        discountAmount = discountCode.value * paxCount
      }
    } else {
      // Percentage discount
      // Note: Percentage is always calculated on total amount
      // The scope ('total' vs 'per_pax') doesn't change the calculation for percentage
      discountAmount = totalAmount * (discountCode.value / 100)
    }

    // Ensure discount doesn't exceed total amount (no negative amounts)
    discountAmount = Math.min(discountAmount, totalAmount)

    // Round to 2 decimal places
    discountAmount = Math.round(discountAmount * 100) / 100

    // Format discount amount for success message
    const discountFormatted = new Intl.NumberFormat('nl-NL', {
      style: 'currency',
      currency: 'EUR',
    }).format(discountAmount)

    console.log('[validateDiscountCode] Validation successful:', {
      codeId: discountCode.id,
      discountAmount,
      discountType: discountCode.discount_type,
    })

    return {
      success: true,
      message: `Korting toegepast: -${discountFormatted}`,
      discountAmount,
      codeId: discountCode.id,
      codeType: discountCode.discount_type,
    }
  } catch (error: any) {
    console.error('[validateDiscountCode] Unexpected error:', error)
    return {
      success: false,
      message: 'Er is een fout opgetreden bij het valideren van de code.',
      discountAmount: 0,
    }
  }
}

