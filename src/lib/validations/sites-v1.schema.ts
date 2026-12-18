import { z } from 'zod';

import { uuidSchema } from './common.schema';

// Card #756: request bodies of the site API (/api/sites/v1). Strict objects:
// an unknown key (an organization id, a price) is refused, never ignored.
// The organization always comes from the site key.

const MAX_SLUG_LENGTH = 200;
const MAX_TEXT_LENGTH = 200;
const MAX_LONG_TEXT_LENGTH = 500;
const MAX_CODE_LENGTH = 64;
const MAX_SELECTION_LINES = 50;
const MAX_TRAVELERS_PER_TYPE = 99;
const MAX_TRAVELER_TYPES = 20;
const MAX_EVENTS = 20;
const MAX_METADATA_KEYS = 20;
const MAX_METADATA_KEY_LENGTH = 64;
const MAX_URL_LENGTH = 2048;
const MAX_PROOF_LENGTH = 512;

export const siteTripSlugSchema = z.string().trim().min(1).max(MAX_SLUG_LENGTH);

const travelersSchema = z
  .record(
    z.string().min(1).max(MAX_TEXT_LENGTH),
    z.number().int().min(0).max(MAX_TRAVELERS_PER_TYPE),
  )
  .refine((value) => Object.keys(value).length <= MAX_TRAVELER_TYPES, {
    message: `At most ${MAX_TRAVELER_TYPES} person types`,
  });

const roomSelectionSchema = z
  .array(
    z
      .object({
        room_type_count_id: uuidSchema,
        quantity: z.number().int().positive().max(MAX_TRAVELERS_PER_TYPE),
        occupancy: z.number().int().positive().max(MAX_TRAVELERS_PER_TYPE).optional(),
      })
      .strict(),
  )
  .min(1)
  .max(MAX_SELECTION_LINES);

const extrasSelectionSchema = z
  .array(
    z
      .object({
        extra_code: z.string().min(1).max(MAX_TEXT_LENGTH),
        quantity: z.number().int().min(0).max(MAX_TRAVELERS_PER_TYPE),
      })
      .strict(),
  )
  .max(MAX_SELECTION_LINES);

export const sitePaymentMethodSchema = z.enum(['full', 'deposit']);
const paymentProviderSchema = z.enum(['ideal', 'bancontact', 'creditcard', 'online', 'cash']);

export const siteQuoteSchema = z
  .object({
    travelers: travelersSchema,
    room_selection: roomSelectionSchema,
    extras_selection: extrasSelectionSchema.optional(),
    payment_method: sitePaymentMethodSchema,
    payment_provider: paymentProviderSchema.optional(),
    discount_code: z.string().trim().min(1).max(MAX_CODE_LENGTH).optional(),
  })
  .strict();

export type SiteQuoteRequest = z.infer<typeof siteQuoteSchema>;

const optionalText = z.string().trim().max(MAX_TEXT_LENGTH).optional();

const siteMainBookerSchema = z
  .object({
    first_name: z.string().trim().min(1).max(MAX_TEXT_LENGTH),
    last_name: z.string().trim().min(1).max(MAX_TEXT_LENGTH),
    email: z.email().max(MAX_TEXT_LENGTH),
    phone: optionalText,
    gender: z.enum(['male', 'female']).optional(),
    date_of_birth: z.iso.date().optional(),
    address: optionalText,
    postal_code: optionalText,
    city: optionalText,
    country: optionalText,
  })
  .strict();

export const siteBookingSchema = z
  .object({
    trip_slug: siteTripSlugSchema,
    main_booker: siteMainBookerSchema,
    travelers: travelersSchema,
    room_selection: roomSelectionSchema,
    extras_selection: extrasSelectionSchema.optional(),
    payment_method: sitePaymentMethodSchema,
    payment_provider: paymentProviderSchema,
    discount_code_id: uuidSchema.nullable().optional(),
    expected_total_cents: z.number().int().min(0),
    currency: z.literal(['EUR', 'eur']).optional(),
  })
  .strict();

export type SiteBookingRequest = z.infer<typeof siteBookingSchema>;

export const siteCheckoutSchema = z
  .object({
    payment_method: sitePaymentMethodSchema,
    return_base_url: z.string().min(1).max(MAX_URL_LENGTH),
    // The result_proof of POST /bookings (security review L2): only the site that made the
    // booking can open its payment page.
    result_proof: z.string().min(1).max(MAX_PROOF_LENGTH),
  })
  .strict();

export type SiteCheckoutRequest = z.infer<typeof siteCheckoutSchema>;

const proofValue = z.string().min(1).max(MAX_PROOF_LENGTH);

/** Exactly one proof that the caller is the booker (the existing four, `proof` for the cookie). */
export const siteResultQuerySchema = z
  .object({
    proof: proofValue.optional(),
    session_id: proofValue.optional(),
    token: proofValue.optional(),
    payment_id: proofValue.optional(),
  })
  .strict()
  .refine((query) => Object.values(query).filter(Boolean).length === 1, {
    message: 'Send exactly one of proof, session_id, token, payment_id',
  });

export type SiteResultQuery = z.infer<typeof siteResultQuerySchema>;

// The values of booking_analytics_events.event_type / device_type (CHECK constraints).
export const SITE_BOOKING_EVENT_TYPES = [
  'view_page',
  'interaction_start',
  'interaction_persons',
  'interaction_rooms',
  'interaction_extras',
  'interaction_payment_schedule',
  'step_1_completed',
  'interaction_details_form',
  'interaction_payment_method',
  'step2_details',
  'click_book',
  'purchase_attempt',
  'purchase_completed',
] as const;

const metadataSchema = z
  .record(
    z.string().min(1).max(MAX_METADATA_KEY_LENGTH),
    z.union([z.string().max(MAX_LONG_TEXT_LENGTH), z.number(), z.boolean(), z.null()]),
  )
  .refine((value) => Object.keys(value).length <= MAX_METADATA_KEYS, {
    message: `At most ${MAX_METADATA_KEYS} metadata keys`,
  });

export const siteEventsSchema = z
  .object({
    trip_slug: siteTripSlugSchema,
    session_id: uuidSchema,
    device_type: z.enum(['mobile', 'desktop', 'tablet']),
    events: z
      .array(
        z
          .object({ type: z.enum(SITE_BOOKING_EVENT_TYPES), metadata: metadataSchema.optional() })
          .strict(),
      )
      .min(1)
      .max(MAX_EVENTS),
  })
  .strict();

export type SiteEventsRequest = z.infer<typeof siteEventsSchema>;

// Card #757: POST /messages — a form of the client site emailed to the organization.
const MAX_FORM_TITLE_LENGTH = 120;
const MAX_FIELD_LABEL_LENGTH = 100;
const MAX_FIELD_VALUE_LENGTH = 5000;
const MAX_MESSAGE_FIELDS = 30;
const MAX_MESSAGE_URL_LENGTH = 500;
const MAX_STYLE_NAME_LENGTH = 80;
const HEX_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;

const httpsUrlSchema = z.url({ protocol: /^https$/ }).max(MAX_MESSAGE_URL_LENGTH);
const hexColorSchema = z.string().regex(HEX_COLOR_PATTERN, 'Must be a #rrggbb colour');

const siteMessageStyleSchema = z
  .object({
    name: z.string().trim().min(1).max(MAX_STYLE_NAME_LENGTH),
    logo_url: httpsUrlSchema.optional(),
    colors: z
      .object({
        background: hexColorSchema.optional(),
        accent: hexColorSchema.optional(),
        text: hexColorSchema.optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

export const SITE_MESSAGE_FORMS = ['contact', 'visit', 'vacancy', 'other'] as const;

export const siteMessageSchema = z
  .object({
    form: z.enum(SITE_MESSAGE_FORMS),
    form_title: z.string().trim().min(1).max(MAX_FORM_TITLE_LENGTH),
    page_url: httpsUrlSchema.optional(),
    reply_to: z.email().max(MAX_TEXT_LENGTH).optional(),
    visitor_name: z.string().trim().min(1).max(MAX_FORM_TITLE_LENGTH).optional(),
    fields: z
      .array(
        z
          .object({
            label: z.string().trim().min(1).max(MAX_FIELD_LABEL_LENGTH),
            value: z.string().max(MAX_FIELD_VALUE_LENGTH),
          })
          .strict(),
      )
      .min(1)
      .max(MAX_MESSAGE_FIELDS),
    style: siteMessageStyleSchema.optional(),
  })
  .strict();

export type SiteMessageRequest = z.infer<typeof siteMessageSchema>;
