import { z } from 'zod';

import { dateStringSchema, uuidSchema } from './common.schema';

export const tripFormDataSchema = z.object({
  reisnaam: z.string().min(1, 'Reisnaam is verplicht'),
  reiscode: z.string().min(1, 'Reiscode is verplicht'),
  aantal_dagen: z.number().int().positive(),
  status: z.enum(['gepland', 'op_reis', 'gearchiveerd']).optional().default('gepland'),
  startdatum: dateStringSchema,
  einddatum: dateStringSchema,
  beschrijving: z.string().optional(),
  begeleider_id: uuidSchema.nullable().optional(),
  aantal_steden: z.number().int().positive().optional(),
});

export type TripFormDataInput = z.infer<typeof tripFormDataSchema>;

export const createTripSchema = z.object({
  organisatieId: uuidSchema,
  formData: tripFormDataSchema,
});

export type CreateTripInput = z.infer<typeof createTripSchema>;
