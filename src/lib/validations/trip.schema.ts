import { z } from 'zod';

import { TRIP_TYPES, UMRAH_TRIP_TYPE } from '@/lib/utils/trip-type';

import { dateStringSchema, uuidSchema } from './common.schema';

export const tripFormDataSchema = z.object({
  trip_name: z.string().min(1, 'TripName is verplicht'),
  trip_code: z.string().min(1, 'TripCode is verplicht'),
  day_count: z.number().int().positive(),
  type: z.enum(TRIP_TYPES).default(UMRAH_TRIP_TYPE),
  status: z.enum(['planned', 'on_trip', 'archived']).optional().default('planned'),
  start_date: dateStringSchema,
  end_date: dateStringSchema,
  description: z.string().optional(),
  lead_guide_id: uuidSchema.nullable().optional(),
  city_count: z.number().int().positive().optional(),
  room_count_mode: z.enum(['from_bookings', 'fixed']).optional(),
});

export type TripFormDataInput = z.infer<typeof tripFormDataSchema>;

export const createTripSchema = z.object({
  organizationId: uuidSchema,
  formData: tripFormDataSchema,
});

export type CreateTripInput = z.infer<typeof createTripSchema>;
