import { z } from 'zod';

import { HAJJ_FEATURE_QUESTIONS } from '@/lib/types/hajj-season-features';
import { siteHajjPackagesSchema } from '@/lib/validations/sites-v1-hajj-packages-response.schema';

// Card #756: the Hajj answers of the site API. Like sites-v1-response.schema.ts: every answer
// is mapped field by field and parsed here before it is sent; unknown keys are stripped, no
// database id leaves the platform.

const text = z.string();
const nullableText = z.string().nullable();
const registrationState = z.enum(['not_yet_open', 'open', 'closed']);
const documentRequirement = z.enum(['required', 'optional', 'hidden']);

export const siteHajjSeasonSummarySchema = z.object({
  slug: text,
  label: text,
  hijri_year: z.number().int(),
  expected_start_date: text,
  expected_end_date: text,
  registration_opens_at: nullableText,
  registration_closes_at: nullableText,
  registration_state: registrationState,
});

export const siteHajjSeasonListResponseSchema = z.object({
  seasons: z.array(siteHajjSeasonSummarySchema),
});

const stepSchema = z.object({
  key: text,
  number: z.number().int(),
  phase: z.number().int(),
  title: text,
  place: z.enum(['organization', 'nusuk', 'wait']),
  duration_label: nullableText,
  nusuk_label: nullableText,
  intro: text,
  how: z.array(text),
  needs: z.array(z.object({ term: text, text })),
  nusuk_requirements: z.array(text),
  notes: z.array(text),
  video_url: nullableText,
  cta: z
    .object({
      label: text,
      target: z.enum(['photo_tool', 'status', 'url']),
      url: nullableText,
    })
    .nullable(),
  next_label: nullableText,
});

const contentSchema = z.object({
  hero_title: text,
  hero_intro: text,
  hero_body: text,
  trust: z.object({
    title: text,
    intro: text,
    items: z.array(z.object({ title: text, subtitle: nullableText, text })),
  }),
  price: z.object({ title: text, text }),
  phases: z.array(text),
  guide_title: text,
  guide_intro: text,
  faq: z.array(z.object({ question: text, answer: text })),
  ritual_guide_url: nullableText,
  // Card #763: shown while the season feature `team` is on; empty lists when nothing is filled in.
  team: z.object({
    guides: z.array(
      z.object({ name: text, role: text, text, languages: text, photo: nullableText }),
    ),
    reviews: z.array(z.object({ quote: text, author: text })),
  }),
  // The organiser's own days (null = the six default days) and own questions.
  days: z.array(z.object({ place: text, text })).nullable(),
  custom_questions: z.array(
    z.object({ id: text, label: text, kind: z.enum(['text', 'yes_no']), required: z.boolean() }),
  ),
});

// Card #763: the optional features of the season, all booleans plus the asked questions.
const siteHajjFeaturesSchema = z.object({
  dates: z.boolean(),
  other: z.boolean(),
  updates: z.boolean(),
  device: z.boolean(),
  team: z.boolean(),
  packages: z.boolean(),
  questions: z.array(z.enum(HAJJ_FEATURE_QUESTIONS)),
});

export const siteHajjSeasonResponseSchema = z.object({
  organization: z.object({
    name: text,
    email: nullableText,
    phone: nullableText,
    template: nullableText,
  }),
  season: siteHajjSeasonSummarySchema.extend({
    min_age: z.number().int().nullable(),
    max_persons: z.number().int(),
    privacy_url: nullableText,
    whatsapp_number: nullableText,
    community_url: nullableText,
    saudi_partner_names: z.array(text),
    passport_copy_requirement: documentRequirement,
    photo_requirement: documentRequirement,
    features: siteHajjFeaturesSchema,
  }),
  content: contentSchema,
  steps: z.array(stepSchema),
  base_path: text,
  season_url: nullableText,
  // Null while the section is not shown on the page.
  packages: siteHajjPackagesSchema,
});

export const siteHajjDraftResponseSchema = z.object({ draft_id: text, draft_token: text });
