import { z } from 'zod';

import { dateStringSchema, dutchNameSchema, phoneSchema } from './common.schema';

export const updatePilgrimSchema = z
  .object({
    voornaam: dutchNameSchema.optional(),
    achternaam: dutchNameSchema.optional(),
    geboortedatum: dateStringSchema.optional(),
    nationaliteit: z.string().optional(),
    geslacht: z.enum(['man', 'vrouw']).optional(),
    voorkeurstaal: z.string().optional(),
    profielfoto_url: z.string().url().optional(),
    mobiel: phoneSchema,
    adres: z.string().optional(),
    postcode: z.string().optional(),
    woonplaats: z.string().optional(),
    noodcontact_relatie: z.string().optional(),
    noodcontact_naam: z.string().optional(),
    noodcontact_mobiel: phoneSchema,
    paspoortnummer: z.string().optional(),
    paspoort_vervaldatum: dateStringSchema.optional(),
    visum_status: z.enum(['Geldig', 'Verlopen', 'Aangevraagd', 'Nog aanvragen']).optional(),
    visum_vervaldatum: dateStringSchema.optional(),
    medische_aandoeningen: z.string().optional(),
    rolstoel: z.boolean().optional(),
  })
  .passthrough();

export type UpdatePilgrimInput = z.infer<typeof updatePilgrimSchema>;
