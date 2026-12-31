import { z } from 'zod';

import { HAJJ_OVERVIEW_CURRENCY } from '@/lib/types/hajj-packages-overview';
import { HAJJ_ROOM_TYPES } from '@/lib/validations/hajj-package.schema';

// The `packages` key of a Hajj season in the site API. The package id is the only database id
// that leaves the platform: the client websites use it for their anchors.

const text = z.string();
const nullableText = z.string().nullable();
const nullableNumber = z.number().nullable();
const roomType = z.enum(HAJJ_ROOM_TYPES);

const legSchema = z
  .object({
    departure_city: nullableText,
    departure_iata: nullableText,
    departure_time: nullableText,
    arrival_city: nullableText,
    arrival_iata: nullableText,
    arrival_time: nullableText,
    arrival_day_offset: z.number().int(),
  })
  .nullable();

const staySchema = z.object({
  city: text,
  hotel_name: text,
  stars: nullableNumber,
  image_url: nullableText,
  distance_to_mosque_meters: nullableNumber,
  check_in_date: nullableText,
  check_out_date: nullableText,
});

const flightSchema = z.object({
  airline: text,
  airline_iata: nullableText,
  airline_image_url: nullableText,
  flight_price: nullableNumber,
  note: nullableText,
  outbound: legSchema,
  return: legSchema,
  // Only the room types with a price.
  prices: z.partialRecord(roomType, z.number()),
});

export const siteHajjPackagesSchema = z
  .object({
    currency: z.literal(HAJJ_OVERVIEW_CURRENCY),
    room_types: z.array(roomType),
    items: z.array(
      z.object({
        id: text,
        name: text,
        category: nullableText,
        start_date: nullableText,
        end_date: nullableText,
        stays: z.array(staySchema),
        flights: z.array(flightSchema),
      }),
    ),
  })
  .nullable();
