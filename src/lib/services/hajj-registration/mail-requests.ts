import 'server-only';

import { NextResponse } from 'next/server';

import { sendHajjProgressLink } from '@/lib/email/hajj-progress-link';
import { addHajjPriceSubscription } from '@/lib/repositories/hajj-price-subscription-repository';
import { raiseOrgAlert } from '@/lib/services/alerts/raise-org-alert';
import { getOrganizationBranding } from '@/lib/services/branding/branding-service';
import { seasonDisplayLabel } from '@/lib/services/hajj/season-display-label';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { normalizeHajjFeatures } from '@/lib/types/hajj-season-features';
import {
  hajjPriceUpdatesSchema,
  hajjProgressLinkSchema,
} from '@/lib/validations/hajj-mail-request.schema';

import { hajjApiError } from './hajj-api-responses';
import { isHoneypotFilled } from './honeypot';

import type { HajjApiLanguage } from './hajj-api-language';
import type { PublicHajjApiSeason } from './public-season-gate';

// Card #763: the link for another device (feature `device`) and the price updates (feature
// `updates`). Both exist only while the season has the feature on; otherwise they read as unknown.

export interface HajjMailRequest {
  gate: PublicHajjApiSeason;
  body: unknown;
  language: HajjApiLanguage;
}

const sent = () => NextResponse.json({ ok: true });

async function invalidEmail(language: HajjApiLanguage): Promise<NextResponse> {
  const translate = await language.translator();
  const message = translate('validation.emailInvalid');
  return hajjApiError('INVALID', language, { message, fields: { email: message } });
}

function labelOf({ season }: PublicHajjApiSeason): string {
  return seasonDisplayLabel(season.label, season.expected_start_date);
}

/** Mails `<season page>#verder=<progress>`. The caller gives the page; a visitor can never choose it. */
export async function answerProgressLink(
  request: HajjMailRequest & { seasonUrl: string },
): Promise<NextResponse> {
  const { gate, body, language } = request;
  if (!normalizeHajjFeatures(gate.season.features).device) {
    return hajjApiError('NOT_FOUND', language);
  }
  if (isHoneypotFilled(body)) {
    return sent();
  }
  const parsed = hajjProgressLinkSchema.safeParse(body);
  if (!parsed.success) {
    return invalidEmail(language);
  }
  const { branding } = await getOrganizationBranding(gate.organization.id);
  const result = await sendHajjProgressLink({
    to: parsed.data.email,
    organizationId: gate.organization.id,
    props: {
      branding,
      seasonLabel: labelOf(gate),
      progressUrl: `${request.seasonUrl}#verder=${parsed.data.progress}`,
    },
  });
  return result.success ? sent() : hajjApiError('INTERNAL', language);
}

async function tellOrganizer(gate: PublicHajjApiSeason, email: string): Promise<void> {
  await raiseOrgAlert(getSupabaseAdmin(), {
    organizationId: gate.organization.id,
    category: 'operational',
    urgency: 'info',
    title: 'Bericht gevraagd over de hadj-prijzen',
    message: `${labelOf(gate)} · ${email}`,
  });
}

/** Keeps the address for the organizer. An address that is already known gets the same answer. */
export async function answerPriceUpdates(request: HajjMailRequest): Promise<NextResponse> {
  const { gate, body, language } = request;
  if (!normalizeHajjFeatures(gate.season.features).updates) {
    return hajjApiError('NOT_FOUND', language);
  }
  if (isHoneypotFilled(body)) {
    return sent();
  }
  const parsed = hajjPriceUpdatesSchema.safeParse(body);
  if (!parsed.success) {
    return invalidEmail(language);
  }
  const { email } = parsed.data;
  const isNew = await addHajjPriceSubscription({
    organizationId: gate.organization.id,
    seasonId: gate.season.id,
    email,
  });
  if (isNew) {
    await tellOrganizer(gate, email);
  }
  return sent();
}
