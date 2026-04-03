import { z } from 'zod';

import { uuidSchema } from './common.schema';

export const mainBookerSchema = z
  .object({
    voornaam: z.string().optional(),
    achternaam: z.string().optional(),
    first_name: z.string().optional(),
    last_name: z.string().optional(),
    geboortedatum: z.string().optional(),
    birthdate: z.string().nullable().optional(),
    aanhef: z.enum(['heer', 'mevrouw']).optional(),
    gender: z.string().optional(),
    emailadres: z.string().optional(),
    email: z.string().optional(),
    telefoon: z.string().optional(),
    phone: z.string().nullable().optional(),
    adres: z.string().optional(),
    address: z.string().nullable().optional(),
    postcode: z.string().nullable().optional(),
    plaats: z.string().optional(),
    city: z.string().nullable().optional(),
    land: z.string().optional(),
    country: z.string().nullable().optional(),
  })
  .refine(
    (data) =>
      (data.voornaam || data.first_name) &&
      (data.achternaam || data.last_name) &&
      (data.emailadres || data.email),
    { message: 'Main booker requires name and email' },
  );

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

export const createBookingSchema = z.object({
  trip_id: uuidSchema,
  organisation_id: uuidSchema,
  main_booker: mainBookerSchema,
  travelers: z.record(z.string(), z.number()).optional(),
  room_selection: z.array(roomSelectionItemSchema).min(1, 'Room selection is required'),
  extras_selection: z.array(extrasSelectionItemSchema).optional(),
  calculated_amounts: z.object({}).passthrough(),
  payment_method: z.string().min(1),
  payment_provider: z.string().optional(),
  pilgrims_count: z.number().int().positive().optional(),
  discount_code_id: uuidSchema.nullable().optional(),
  discount_amount: z.number().min(0).optional(),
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
