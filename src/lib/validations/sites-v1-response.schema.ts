import { z } from 'zod';

// Card #756: every site API answer is built by an explicit mapper and parsed
// with one of these schemas before it is sent. z.object strips unknown keys,
// so an internal column can never reach a client site. Money is integer euro
// cents in fields ending in `_cents`.

const text = z.string();
const nullableText = z.string().nullable();
const cents = z.number().int();
const date = z.string().nullable();

export const siteConfigResponseSchema = z.object({
  site: z.object({ id: text, name: text, integration_mode: z.literal('api') }),
  organization: z.object({
    name: text,
    slug: nullableText,
    default_locale: nullableText,
    email: nullableText,
    phone: nullableText,
    hajj_enabled: z.boolean(),
  }),
  branding: z.object({
    logo_url: nullableText,
    header_image_url: nullableText,
    favicon_url: nullableText,
    background_color: text,
    header_background_color: text,
    secondary_color: text,
    text_color: text,
    button_color: nullableText,
  }),
  analytics: z.object({
    ga4_measurement_id: nullableText,
    gtm_container_id: nullableText,
    meta_pixel_id: nullableText,
  }),
  payment: z.object({
    processor: z.enum(['stripe', 'mollie']).nullable(),
    online_ready: z.boolean(),
  }),
  /** The page our mails link to; null = the platform's own page. */
  complete_profile: z.object({ url: nullableText }),
});

export const siteTripSummarySchema = z.object({
  id: text,
  slug: text,
  name: text,
  start_date: date,
  end_date: date,
  duration_days: z.number().int().nullable(),
  description: nullableText,
  cover_image_urls: z.array(text),
  cover_image_url: nullableText,
  video_url: nullableText,
  from_price_cents: cents.nullable(),
  is_sold_out: z.boolean(),
});

const flightSummarySchema = z.object({
  departure_date: date,
  departure_city: nullableText,
  departure_iata: nullableText,
  arrival_city: nullableText,
  arrival_iata: nullableText,
  connection_type: z.enum(['direct', 'met_overstap']).nullable(),
  stopover_cities: z.array(text),
  airline: nullableText,
  airline_iata: nullableText,
  airline_image_url: nullableText,
});

const siteTextSchema = z.object({ label: text, value: text });

const siteTripCardSchema = siteTripSummarySchema.extend({
  booking_open: z.boolean(),
  has_departed: z.boolean(),
  gallery_image_urls: z.array(text),
  promotion_label: nullableText,
  texts: z.array(siteTextSchema),
  flights: z.object({
    outbound: flightSummarySchema.nullable(),
    return: flightSummarySchema.nullable(),
  }),
});

export const siteTripListResponseSchema = z.object({ trips: z.array(siteTripCardSchema) });

const personTypeSchema = z.object({
  name: text,
  label_singular: nullableText,
  description: nullableText,
  active: z.boolean(),
  category: nullableText,
  min_age: z.number().nullable(),
  max_age: z.number().nullable(),
  room_places: z.number().int(),
  price_rule: z.object({
    kind: z.enum(['none', 'fixed', 'discount']),
    amount_cents: cents.nullable(),
  }),
});

const roomTypeSchema = z.object({
  room_type_count_id: text,
  name: text,
  price_per_person_cents: cents,
  places: z.number().int(),
  description_1: nullableText,
  description_2: nullableText,
  description_3: nullableText,
  image_url: nullableText,
});

const extraSchema = z.object({
  code: text,
  name: text,
  description: nullableText,
  image_url: nullableText,
  description_1: nullableText,
  description_2: nullableText,
  description_3: nullableText,
  category: nullableText,
  price_type: z.enum(['per_person', 'per_booking']),
  unit_price_cents: cents,
  max_quantity: z.number().int().nullable(),
  is_default_selected: z.boolean(),
});

const flightSchema = z.object({
  direction: z.enum(['outbound', 'return']),
  leg_order: z.number().int().nullable(),
  connection_type: nullableText,
  airline: nullableText,
  airline_iata: nullableText,
  airline_image_url: nullableText,
  flight_number: nullableText,
  departure_date: date,
  departure_time: nullableText,
  departure_time_zone: nullableText,
  departure_airport: nullableText,
  departure_city: nullableText,
  departure_iata: nullableText,
  arrival_time: nullableText,
  arrival_time_zone: nullableText,
  arrival_airport: nullableText,
  arrival_city: nullableText,
  arrival_iata: nullableText,
});

const transportSchema = z.object({
  route_name: nullableText,
  transport_type: nullableText,
  date,
  time: nullableText,
  time_zone: nullableText,
});

const activitySchema = z.object({
  name: nullableText,
  description: nullableText,
  activity_type: nullableText,
  date,
  time: nullableText,
  time_zone: nullableText,
});

const accommodationSchema = z.object({
  city: nullableText,
  hotel_name: nullableText,
  check_in_date: date,
  first_night_date: date,
  check_out_date: date,
  nights: z.number().int().nullable(),
  check_in_time: nullableText,
  check_out_time: nullableText,
  time_zone: nullableText,
});

export const siteTripDetailResponseSchema = z.object({
  trip: siteTripSummarySchema
    .omit({ from_price_cents: true })
    .extend({ texts: z.array(siteTextSchema) }),
  person_types: z.array(personTypeSchema),
  room_types: z.array(roomTypeSchema),
  extras: z.array(extraSchema),
  deposit: z.object({ enabled: z.boolean(), percentage: z.number().nullable() }),
  payment_methods: z.array(z.enum(['ideal', 'bancontact', 'creditcard', 'online', 'cash'])),
  promotion: z.object({
    label: nullableText,
    text_fields: z.array(text),
  }),
  faq: z.array(z.object({ question: text, answer_html: text, category: nullableText })),
  gallery_image_urls: z.array(text),
  long_info_html: nullableText,
  accommodations: z.array(accommodationSchema),
  itinerary: z.object({
    flights: z.array(flightSchema),
    transport: z.array(transportSchema),
    activities: z.array(activitySchema),
  }),
});

const discountOutcomeSchema = z.union([
  z.object({ code_id: text, amount_cents: cents }),
  z.object({
    refusal: z.enum(['DISCOUNT_INVALID', 'DISCOUNT_EXPIRED', 'DISCOUNT_EXHAUSTED']),
    message: text,
  }),
]);

export const siteQuoteResponseSchema = z.object({
  currency: z.literal('EUR'),
  rooms_cents: cents,
  persons_cents: cents,
  persons_discount_cents: cents,
  extras_cents: cents,
  subtotal_cents: cents,
  promo_discount_cents: cents,
  total_cents: cents,
  deposit_cents: cents.nullable(),
  discount: discountOutcomeSchema.nullable(),
});

export const siteBookingResponseSchema = z.object({
  booking: z.object({
    id: text,
    booking_number: text,
    payment_status: text,
    booking_status: text,
  }),
  result_proof: text,
});

export const siteCheckoutResponseSchema = z.object({
  url: nullableText,
  session_id: text,
});

export const siteResultResponseSchema = z.object({
  state: z.enum(['paid', 'cash_received', 'processing', 'cancelled']),
  purchase_event_due: z.boolean(),
  booking: z.object({
    id: text,
    booking_number: text,
    booking_status: nullableText,
    payment_status: nullableText,
    payment_method: nullableText,
    payment_provider: nullableText,
    travelers_count: z.number().int(),
    total_cents: cents,
    deposit_cents: cents.nullable(),
    paid_cents: cents,
    open_cents: cents,
  }),
  trip: z.object({
    name: text,
    slug: nullableText,
    start_date: date,
    end_date: date,
  }),
});
