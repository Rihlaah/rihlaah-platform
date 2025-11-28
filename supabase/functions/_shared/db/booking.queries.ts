// Booking Module - Database Query Helpers
// Reusable database queries for booking operations

/**
 * Get organization booking settings
 */
export async function getOrganizationBookingSettings(
  supabase: any,
  organisationId: string,
): Promise<any> {
  const { data, error } = await supabase
    .from("organization_booking_settings")
    .select("*")
    .eq("organisatie_id", organisationId)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to fetch organization booking settings: ${error.message}`);
  }

  return data;
}

/**
 * Get trip booking settings
 */
export async function getTripBookingSettings(
  supabase: any,
  tripId: string,
): Promise<any> {
  const { data, error } = await supabase
    .from("trip_booking_settings")
    .select("*")
    .eq("trip_id", tripId)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to fetch trip booking settings: ${error.message}`);
  }

  return data;
}

/**
 * Get bookable room types for a trip
 */
export async function getBookableRoomTypes(
  supabase: any,
  tripId: string,
): Promise<any[]> {
  // First get trip_accommodations for this trip
  const { data: accommodations, error: accommodationsError } = await supabase
    .from("trip_accommodations")
    .select("accommodation_id")
    .eq("trip_id", tripId);

  if (accommodationsError) {
    throw new Error(`Failed to fetch trip accommodations: ${accommodationsError.message}`);
  }

  if (!accommodations || accommodations.length === 0) {
    return [];
  }

  const accommodationIds = accommodations.map((a: any) => a.accommodation_id);

  // Then get room_type_counts for these accommodations
  const { data: roomTypes, error: roomTypesError } = await supabase
    .from("room_type_counts")
    .select("*")
    .in("accommodation_id", accommodationIds)
    .eq("is_bookable", true);

  if (roomTypesError) {
    throw new Error(`Failed to fetch bookable room types: ${roomTypesError.message}`);
  }

  return roomTypes || [];
}

/**
 * Get booking by ID with all related data
 * Includes version field for optimistic locking
 */
export async function getBookingById(
  supabase: any,
  bookingId: string,
): Promise<any> {
  const { data, error } = await supabase
    .from("bookings")
    .select("*")
    .eq("id", bookingId)
    .single();

  if (error) {
    throw new Error(`Failed to fetch booking: ${error.message}`);
  }

  // Ensure version exists (for backward compatibility with old records)
  if (!data.version) {
    data.version = 1;
  }

  return data;
}

/**
 * Get booking with all related items (pilgrims, payments, etc.)
 */
export async function getBookingWithItems(
  supabase: any,
  bookingId: string,
): Promise<any> {
  const { data: booking, error: bookingError } = await supabase
    .from("bookings")
    .select(`
      *,
      booking_pilgrims (*),
      booking_payments (*),
      booking_notes (*)
    `)
    .eq("id", bookingId)
    .single();

  if (bookingError) {
    throw new Error(`Failed to fetch booking with items: ${bookingError.message}`);
  }

  return booking;
}

/**
 * Get booking by booking number
 */
export async function getBookingByNumber(
  supabase: any,
  bookingNumber: string,
): Promise<any> {
  const { data, error } = await supabase
    .from("bookings")
    .select("*")
    .eq("booking_number", bookingNumber)
    .single();

  if (error) {
    throw new Error(`Failed to fetch booking by number: ${error.message}`);
  }

  return data;
}

/**
 * Update booking payment status
 */
export async function updateBookingPaymentStatus(
  supabase: any,
  bookingId: string,
  paymentStatus: "unpaid" | "awaiting_payment" | "deposit_paid" | "paid" | "failed",
): Promise<void> {
  const { error } = await supabase
    .from("bookings")
    .update({
      payment_status: paymentStatus,
      updated_at: new Date().toISOString(),
    })
    .eq("id", bookingId);

  if (error) {
    throw new Error(`Failed to update booking payment status: ${error.message}`);
  }
}

/**
 * Update booking status
 */
export async function updateBookingStatus(
  supabase: any,
  bookingId: string,
  bookingStatus: "pending" | "confirmed" | "cancelled",
): Promise<void> {
  const { error } = await supabase
    .from("bookings")
    .update({
      booking_status: bookingStatus,
      updated_at: new Date().toISOString(),
    })
    .eq("id", bookingId);

  if (error) {
    throw new Error(`Failed to update booking status: ${error.message}`);
  }
}

/**
 * Create booking payment record
 */
export async function createBookingPayment(
  supabase: any,
  paymentData: {
    booking_id: string;
    amount: number;
    currency: string;
    payment_type: "full" | "deposit" | "remainder";
    stripe_payment_intent_id?: string;
    stripe_checkout_session_id?: string;
    stripe_charge_id?: string;
    stripe_status?: string;
    application_fee_amount?: number;
  },
): Promise<any> {
  const { data, error } = await supabase
    .from("booking_payments")
    .insert(paymentData)
    .select()
    .single();

  if (error) {
    throw new Error(`Failed to create booking payment: ${error.message}`);
  }

  return data;
}

/**
 * Update booking payment record
 */
export async function updateBookingPayment(
  supabase: any,
  paymentId: string,
  updates: {
    stripe_payment_intent_id?: string;
    stripe_checkout_session_id?: string;
    stripe_charge_id?: string;
    stripe_status?: string;
    amount?: number;
    application_fee_amount?: number;
  },
): Promise<void> {
  const { error } = await supabase
    .from("booking_payments")
    .update(updates)
    .eq("id", paymentId);

  if (error) {
    throw new Error(`Failed to update booking payment: ${error.message}`);
  }
}

/**
 * Get organisation with Stripe account info
 */
export async function getOrganisationWithStripe(
  supabase: any,
  organisationId: string,
): Promise<any> {
  const { data, error } = await supabase
    .from("organisaties")
    .select("id, bedrijfsnaam, stripe_account_id, application_fee_percentage")
    .eq("id", organisationId)
    .single();

  if (error) {
    throw new Error(`Failed to fetch organisation: ${error.message}`);
  }

  return data;
}

/**
 * Check if a Stripe event has already been processed
 * Used for idempotency in webhook handling
 * 
 * @param supabase - Supabase client
 * @param eventId - Stripe event ID
 * @returns true if event has been processed, false otherwise
 */
export async function hasStripeEventBeenProcessed(
  supabase: any,
  eventId: string,
): Promise<boolean> {
  const { data, error } = await supabase
    .from("stripe_event_log")
    .select("id")
    .eq("id", eventId)
    .maybeSingle();

  if (error) {
    // If table doesn't exist or other error, log but don't throw
    // (allows graceful degradation)
    console.error("Error checking stripe event log:", error);
    return false;
  }

  return data !== null;
}

/**
 * Mark a Stripe event as processed
 * Used for idempotency in webhook handling
 * 
 * @param supabase - Supabase client
 * @param eventId - Stripe event ID
 * @param bookingId - Booking ID (optional, nullable)
 * @param eventType - Stripe event type (e.g., "checkout.session.completed")
 */
export async function markStripeEventAsProcessed(
  supabase: any,
  eventId: string,
  bookingId: string | null,
  eventType: string,
): Promise<void> {
  const { error } = await supabase
    .from("stripe_event_log")
    .insert({
      id: eventId,
      booking_id: bookingId,
      event_type: eventType,
      received_at: new Date().toISOString(),
      processed_at: new Date().toISOString(),
    });

  if (error) {
    // Check if it's a duplicate key error (idempotency check passed)
    if (error.code === "23505") {
      // Primary key violation - event already exists
      // This is expected in race conditions, log but don't throw
      console.log(`Stripe event ${eventId} already logged (race condition)`);
      return;
    }

    // Other errors should be logged
    console.error("Error marking stripe event as processed:", error);
    // Don't throw - idempotency logging is non-critical
  }
}

/**
 * Get room type counts by IDs
 * Used for price calculation validation
 */
export async function getRoomTypeCountsByIds(
  supabase: any,
  roomTypeCountIds: string[],
): Promise<any[]> {
  if (!roomTypeCountIds || roomTypeCountIds.length === 0) {
    return [];
  }

  const { data, error } = await supabase
    .from("room_type_counts")
    .select("id, room_type, price_per_person, is_bookable, count, price_label")
    .in("id", roomTypeCountIds);

  if (error) {
    throw new Error(`Failed to fetch room type counts: ${error.message}`);
  }

  return data || [];
}

/**
 * Get extras config from merged booking settings
 * Returns the applicable extras config (trip override or org default)
 */
export async function getExtrasConfig(
  supabase: any,
  organisationId: string,
  tripId: string,
): Promise<any[]> {
  // Get organization booking settings
  const orgSettings = await getOrganizationBookingSettings(supabase, organisationId);

  // Get trip booking settings
  const tripSettings = await getTripBookingSettings(supabase, tripId);

  // Extract extras config (trip override takes precedence)
  const extrasConfig = tripSettings?.extras_config_override ?? orgSettings?.extras_config ?? [];

  // Validate that extras_config is an array
  if (!Array.isArray(extrasConfig)) {
    return [];
  }

  return extrasConfig;
}

/**
 * Get trip with validation
 * Validates that trip exists and belongs to organisation
 */
export async function getTripWithValidation(
  supabase: any,
  tripId: string,
  organisationId: string,
): Promise<any> {
  const { data, error } = await supabase
    .from("trips")
    .select("id, reisnaam, reiscode, organisatie_id, startdatum, einddatum")
    .eq("id", tripId)
    .single();

  if (error || !data) {
    throw new Error(`Trip not found: ${tripId}`);
  }

  // Validate that trip belongs to organisation
  if (data.organisatie_id !== organisationId) {
    throw new Error(`Trip ${tripId} does not belong to organisation ${organisationId}`);
  }

  return data;
}

