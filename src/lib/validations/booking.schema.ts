import { z } from 'zod';

import { uuidSchema } from './common.schema';

export const mainBookerSchema = z
  .object({
    first_name: z.string().optional(),
    last_name: z.string().optional(),
    date_of_birth: z.string().optional(),
    birthdate: z.string().nullable().optional(),
    aanhef: z.enum(['heer', 'mevrouw']).optional(),
    gender: z.string().optional(),
    emailadres: z.string().optional(),
    email: z.string().optional(),
    phone: z.string().nullable().optional(),
    address: z.string().nullable().optional(),
    postal_code: z.string().nullable().optional(),
    city: z.string().nullable().optional(),
    land: z.string().optional(),
    country: z.string().nullable().optional(),
  })
  .refine((data) => data.first_name && data.last_name && (data.emailadres || data.email), {
    message: 'Main booker requires name and email',
  });

export type MainBookerInput = z.infer<typeof mainBookerSchema>;

export const roomSelectionItemSchema = z.object({
  room_type_count_id: uuidSchema,
  room_type_label: z.string().optional(),
  quantity: z.number().int().positive(),
  occupancy: z.number().int().positive().optional(),
});

export const extrasSelectionItemSchema = z.object({
  extra_code: z.string().optional(),
  name: z.string().optional(),
  code: z.string().optional(),
  quantity: z.number().int().min(0),
});

const MAX_CURRENCY_LENGTH = 10;

export const createBookingSchema = z.object({
  trip_id: uuidSchema,
  organization_id: uuidSchema,
  main_booker: mainBookerSchema,
  travelers: z.record(z.string(), z.number()).optional(),
  room_selection: z.array(roomSelectionItemSchema).min(1, 'Room selection is required'),
  extras_selection: z.array(extrasSelectionItemSchema).optional(),
  calculated_amounts: z.object({}).passthrough(),
  payment_method: z.string().min(1),
  payment_provider: z.string().optional(),
  pilgrims_count: z.number().int().positive().optional(),
  discount_code_id: uuidSchema.nullable().optional(),
  // Card #297 (#478): the total the page displayed, in cents; the server
  // refuses with PRICE_CHANGED when its own total differs.
  expected_total_cents: z.number().int().min(0).nullable().optional(),
  // Card #297 (PLAT-220): the server always books in EUR; anything else is
  // refused with INVALID_CURRENCY. A client discount amount or total is not
  // part of the schema (zod strips it): the server prices the discount.
  currency: z.string().max(MAX_CURRENCY_LENGTH).nullable().optional(),
});

export type CreateBookingInput = z.infer<typeof createBookingSchema>;

export const saveDraftSchema = z.object({
  token: z.string().min(1, 'Token is required'),
  pilgrims: z.array(z.object({}).passthrough()).min(1, 'Pilgrims data is required'),
});

export type SaveDraftInput = z.infer<typeof saveDraftSchema>;

export const checkoutSchema = z.object({
  payment_method: z.enum(['full', 'deposit']).optional(),
});

export type CheckoutInput = z.infer<typeof checkoutSchema>;

// Card #270: the booking-failed retry page's payment-method picker. Values
// match the canonical radio keys CelebrityHolidaysHadjPayment.tsx's PAYMENT_METHODS use.
export const updatePaymentMethodSchema = z.object({
  payment_provider: z.enum(['ideal', 'bancontact', 'creditcard', 'online', 'cash']),
});

export type UpdatePaymentMethodInput = z.infer<typeof updatePaymentMethodSchema>;
