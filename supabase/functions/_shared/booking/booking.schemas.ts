// Booking Module - Validation Schemas
// Zod schemas for input validation

import { z } from 'https://deno.land/x/zod@v3.22.4/mod.ts';

// =====================================================
// Room Selection Schema
// =====================================================

export const BookingRoomSelectionItemSchema = z.object({
  room_type_count_id: z.string().uuid('room_type_count_id must be a valid UUID'),
  room_type_label: z.string().min(1, 'room_type_label cannot be empty').trim(),
  quantity: z
    .number()
    .int('quantity must be an integer')
    .positive('quantity must be positive')
    .min(1, 'quantity must be at least 1'),
  occupancy: z
    .number()
    .int('occupancy must be an integer')
    .positive('occupancy must be positive')
    .min(1, 'occupancy must be at least 1'),
});

export const BookingRoomSelectionSchema = z
  .array(BookingRoomSelectionItemSchema)
  .min(1, 'At least one room must be selected')
  .refine(
    (rooms) => rooms.every((room) => room.quantity > 0),
    'All room quantities must be positive',
  );

// =====================================================
// Extras Selection Schema
// =====================================================

export const BookingExtraSelectionItemSchema = z.object({
  extra_code: z.string().min(1, 'extra_code cannot be empty').trim(),
  name: z.string().min(1, 'name cannot be empty').trim(),
  unit_price: z
    .number()
    .nonnegative('unit_price must be non-negative')
    .min(0, 'unit_price must be at least 0'),
  price_type: z.enum(['per_person', 'per_booking'], {
    errorMap: () => ({ message: "price_type must be either 'per_person' or 'per_booking'" }),
  }),
  quantity: z
    .number()
    .int('quantity must be an integer')
    .positive('quantity must be positive')
    .min(1, 'quantity must be at least 1'),
  total_price: z
    .number()
    .nonnegative('total_price must be non-negative')
    .min(0, 'total_price must be at least 0'),
});

export const BookingExtraSelectionSchema = z
  .array(BookingExtraSelectionItemSchema)
  .optional()
  .refine(
    (extras) => !extras || extras.length === 0 || extras.every((extra) => extra.quantity > 0),
    'All extra quantities must be positive',
  );

// =====================================================
// Booking Calculate Input Schema
// =====================================================

export const BookingCalculateInputSchema = z
  .object({
    trip_id: z.string().uuid('trip_id must be a valid UUID'),
    organisation_id: z.string().uuid('organisation_id must be a valid UUID'),
    room_selection: BookingRoomSelectionSchema,
    extras_selection: BookingExtraSelectionSchema.optional(),
    pilgrims_count: z
      .number()
      .int('pilgrims_count must be an integer')
      .positive('pilgrims_count must be positive')
      .min(1, 'pilgrims_count must be at least 1'),
    payment_method: z.enum(['full', 'deposit'], {
      errorMap: () => ({ message: "payment_method must be either 'full' or 'deposit'" }),
    }),
  })
  .refine(
    (data) => {
      // Validate that pilgrims_count matches sum of room_selection quantities
      const totalPilgrims = data.room_selection.reduce((sum, room) => sum + room.quantity, 0);
      return totalPilgrims === data.pilgrims_count;
    },
    {
      message: 'pilgrims_count must equal the sum of all room_selection quantities',
      path: ['pilgrims_count'],
    },
  )
  .refine(
    (data) => {
      // Validate that room_selection is not empty
      return data.room_selection.length > 0;
    },
    {
      message: 'At least one room must be selected',
      path: ['room_selection'],
    },
  );

// =====================================================
// Booking Create Input Schema
// =====================================================

export const MainBookerSchema = z.object({
  gender: z.string().min(1, 'Gender is required'),
  first_name: z.string().min(1),
  last_name: z.string().min(1),
  email: z.string().email(),
  phone: z.string().optional(),
  birthdate: z.string().optional(),
  address: z.string().optional(),
  postcode: z.string().optional(),
  city: z.string().optional(),
  country: z.string().optional(),
});

export const BookingCreateInputSchema = z.object({
  trip_id: z.string().uuid(),
  organisation_id: z.string().uuid(),
  room_selection: BookingRoomSelectionSchema,
  extras_selection: BookingExtraSelectionSchema.optional(),
  pilgrims_count: z.number().int().positive(),
  payment_method: z.enum(['full', 'deposit']),
  payment_provider: z.string().optional().nullable(), // NIEUW: 'ideal', 'bancontact', 'creditcard', 'cash', etc.
  main_booker: MainBookerSchema,
});

// =====================================================
// Booking Checkout Input Schema
// =====================================================

export const BookingCheckoutInputSchema = z.object({
  booking_id: z.string().uuid(),
  payment_method: z.enum(['full', 'deposit']),
});

// =====================================================
// Booking Complete Input Schema
// =====================================================

export const PilgrimDataSchema = z.object({
  booking_pilgrim_id: z.string().uuid(),
  first_name: z.string().min(1),
  last_name: z.string().min(1),
  birthdate: z.string().optional(),
  gender: z.string().min(1, 'Gender is required'),
  nationaliteit: z.string().optional(),
  paspoortnummer: z.string().optional(),
  paspoort_vervaldatum: z.string().optional(),
  visum_status: z.string().optional(),
  noodcontact_naam: z.string().optional(),
  noodcontact_mobiel: z.string().optional(),
  noodcontact_relatie: z.string().optional(),
  voorkeursmethode_contact: z.string().optional(),
});

export const BookingCompleteInputSchema = z.object({
  token: z.string().min(1),
  pilgrims: z.array(PilgrimDataSchema),
});

// =====================================================
// Organization Booking Settings Schema
// =====================================================

export const DefaultRoomConfigItemSchema = z.object({
  name: z.string().min(1, 'name is required'),
  description_1: z.string().optional().nullable(),
  description_2: z.string().optional().nullable(),
  description_3: z.string().optional().nullable(),
  image_url: z.string().optional().nullable(), // Allow any string, not just URLs (in case of validation issues)
});

export const OrganizationBookingSettingsInputSchema = z.object({
  branding_logo_url: z.string().url().optional().nullable(),
  branding_header_image_url: z.string().url().optional().nullable(),
  branding_primary_color: z.string().optional().nullable(),
  branding_secondary_color: z.string().optional().nullable(),
  branding_background_color: z.string().optional().nullable(),
  branding_header_background_color: z.string().optional().nullable(),
  branding_button_color: z.string().optional().nullable(),
  branding_text_color: z.string().optional().nullable(),
  welcome_text: z.string().optional().nullable(),
  persons_config: z.any().optional().nullable(), // JSONB
  roomtypes_config: z.any().optional().nullable(), // JSONB
  extras_config: z.any().optional().nullable(), // JSONB
  deposit_enabled_default: z.boolean().optional(),
  deposit_percentage_default: z.number().int().min(0).max(100).optional().nullable(),
  payment_providers_default: z.any().optional().nullable(), // JSONB
  modal_config: z.any().optional().nullable(), // JSONB
  longinfo_default: z.string().optional().nullable(),
  faq_default: z.any().optional().nullable(), // JSONB
  default_room_config: z.array(DefaultRoomConfigItemSchema).optional().nullable(), // JSONB array
});

// =====================================================
// Trip Booking Settings Schema
// =====================================================

export const RoomTypeUpdateSchema = z.object({
  id: z.string().uuid('room_type_count_id must be a valid UUID'),
  price_per_person: z
    .number()
    .nonnegative('price_per_person must be non-negative')
    .optional()
    .nullable(),
  is_bookable: z.boolean().optional(),
  description_1: z.string().optional().nullable(),
  description_2: z.string().optional().nullable(),
  description_3: z.string().optional().nullable(),
});

export const TripBookingSettingsInputSchema = z.object({
  // Trip booking settings fields
  use_organisation_branding: z.boolean().optional(),
  persons_config_override: z.any().optional().nullable(), // JSONB
  roomtypes_config_override: z.any().optional().nullable(), // JSONB
  extras_config_override: z.any().optional().nullable(), // JSONB
  deposit_enabled: z.boolean().optional(),
  deposit_percentage: z.number().int().min(0).max(100).optional().nullable(),
  payment_providers: z.any().optional().nullable(), // JSONB
  modal_config_override: z.any().optional().nullable(), // JSONB
  longinfo_override: z.string().optional().nullable(),
  faq: z.any().optional().nullable(), // JSONB
  enable_booking_url: z.boolean().optional(),
  trip_is_bookable: z.boolean().optional(),
  is_sold_out: z.boolean().optional(),
  // Room types array for updating room_type_counts
  room_types: z.array(RoomTypeUpdateSchema).optional(),
});
