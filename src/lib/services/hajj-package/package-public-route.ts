import 'server-only';

import { type NextRequest, NextResponse } from 'next/server';

import { translateNusukMessage } from '@/lib/hajj-photo/nusuk-messages';
import { hajjApiLanguage } from '@/lib/services/hajj-registration/hajj-api-language';
import {
  hajjApiError,
  hajjInternalError,
  readJsonBody,
  refuseWhenHajjRateLimited,
} from '@/lib/services/hajj-registration/hajj-api-responses';

import { packageFieldMessages } from './package-body';
import { HAJJ_ORGANIZATION_HEADER } from './package-request';

import type { HajjPackageOutcome, HajjPackageRefusal } from './package-outcome';
import type { HajjApiLanguage } from '@/lib/services/hajj-registration/hajj-api-language';
import type { z } from 'zod';

// Card #768: the steps every public package route runs in the same order: rate limit, body,
// service, answer. The token is only ever read from the body and is never logged.

const ORGANIZATION_SLUG = /^[a-z0-9-]{1,100}$/i;

const REFUSAL_STATUS: Record<HajjPackageRefusal['code'], number> = {
  NOT_FOUND: 404,
  REGISTRATION_CONVERTED: 409,
  INVALID: 422,
  DUPLICATE: 409,
  INTERNAL: 500,
};

export type ParsedPackageBody<Data> =
  { ok: true; data: Data } | { ok: false; response: NextResponse };

function languageOf(req: NextRequest): HajjApiLanguage {
  const slug = req.headers.get(HAJJ_ORGANIZATION_HEADER) ?? '';
  return hajjApiLanguage(req, ORGANIZATION_SLUG.test(slug) ? slug : '');
}

async function refusalAnswer(
  refusal: HajjPackageRefusal,
  language: HajjApiLanguage,
): Promise<NextResponse> {
  const translate = await language.translator();
  const error = refusal.nusukMessage
    ? translateNusukMessage(refusal.nusukMessage, translate)
    : translate(`package.api.${refusal.reason}`);
  return NextResponse.json(
    { code: refusal.code, error, ...(refusal.field ? { fields: { [refusal.field]: error } } : {}) },
    { status: REFUSAL_STATUS[refusal.code] },
  );
}

async function checkBody<Schema extends z.ZodType>(
  body: unknown,
  schema: Schema,
  language: HajjApiLanguage,
): Promise<ParsedPackageBody<z.output<Schema>>> {
  const parsed = schema.safeParse(body);
  if (parsed.success) {
    return { ok: true, data: parsed.data };
  }
  const fields = packageFieldMessages(parsed.error);
  return { ok: false, response: await hajjApiError('INVALID', language, { fields }) };
}

export async function parsePackageJson<Schema extends z.ZodType>(
  req: NextRequest,
  schema: Schema,
  language: HajjApiLanguage,
) {
  return checkBody(await readJsonBody(req), schema, language);
}

async function readFormFields(req: NextRequest): Promise<unknown> {
  try {
    return Object.fromEntries(await req.formData());
  } catch {
    return null;
  }
}

export async function parsePackageForm<Schema extends z.ZodType>(
  req: NextRequest,
  schema: Schema,
  language: HajjApiLanguage,
) {
  return checkBody(await readFormFields(req), schema, language);
}

interface PublicPackageRoute<Data> {
  name: 'open' | 'save' | 'no-package' | 'upload';
  /** Per visitor address, per 15 minutes. */
  limit: number;
  parse: (req: NextRequest, language: HajjApiLanguage) => Promise<ParsedPackageBody<Data>>;
  run: (data: Data) => Promise<HajjPackageOutcome<object>>;
}

async function answer<Data>(
  route: PublicPackageRoute<Data>,
  req: NextRequest,
  language: HajjApiLanguage,
): Promise<NextResponse> {
  const body = await route.parse(req, language);
  if (!body.ok) {
    return body.response;
  }
  const outcome = await route.run(body.data);
  return outcome.ok ? NextResponse.json(outcome.value) : refusalAnswer(outcome.refusal, language);
}

export function publicPackageRoute<Data>(route: PublicPackageRoute<Data>) {
  return async (req: NextRequest): Promise<NextResponse> => {
    const language = languageOf(req);
    const rule = { bucket: `hajj-package-${route.name}`, limit: route.limit };
    const limited = await refuseWhenHajjRateLimited(req, language, rule);
    if (limited) {
      return limited;
    }
    try {
      return await answer(route, req, language);
    } catch (error) {
      return hajjInternalError(`package ${route.name}`, error, language);
    }
  };
}
