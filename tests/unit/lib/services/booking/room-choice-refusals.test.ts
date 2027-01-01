import { beforeEach, describe, expect, it, vi } from 'vitest';

import { translatorFor } from '@/lib/i18n/server/translator';
import { processCompletion } from '@/lib/services/booking/booking-completion-service';
import { saveDraft } from '@/lib/services/booking/booking-draft-service';
import { createBookingErrorMapper } from '@/lib/services/booking/booking-error-mapper';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';

// Card #865: the room refusals of the completion and draft RPCs answer a clear
// sentence in the language of the request, and never the database text.

process.env.RESEND_API_KEY = process.env.RESEND_API_KEY || 'test-resend-key';

const HTTP_BAD_REQUEST = 400;

const TOKEN_ROW = {
  booking_id: 'booking-1',
  expires_at: '2999-01-01T00:00:00Z',
  used_at: null,
  bookings: { organization_id: 'org-1', version: 3, trip_id: 'trip-1' },
};

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));

function chain(result: { data: unknown; error: unknown }) {
  const builder: Record<string, unknown> = {};
  for (const method of ['select', 'eq', 'in', 'not', 'limit']) {
    builder[method] = () => builder;
  }
  builder.single = async () => result;
  builder.maybeSingle = async () => result;
  return builder;
}

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: (table: string) =>
      chain({ data: table === 'booking_completion_tokens' ? TOKEN_ROW : null, error: null }),
    rpc,
  }),
}));
vi.mock('@/lib/repositories/secure-document-repository', () => ({ uploadDocument: vi.fn() }));
vi.mock('@/lib/actions/branding', () => ({ getOrganizationBranding: vi.fn() }));
vi.mock('@/lib/services/alerts/raise-org-alert', () => ({ raiseOrgAlert: vi.fn() }));
vi.mock('@/lib/services/pilgrim/passport-update-link-service', () => ({
  sendPassportUpdateLink: vi.fn(),
}));
vi.mock('@/lib/email/passport-expiry', () => ({ sendBrandedPassportExpiryAlert: vi.fn() }));
vi.mock('@/lib/services/pilgrim/pilgrim-account-service', () => ({
  checkUserIsActive: vi.fn(),
  ensurePublicUser: vi.fn(),
  provisionPilgrimLogin: vi.fn(),
  findPilgrimUserRecord: vi.fn(),
  sendActivationEmail: vi.fn(),
  updatePilgrimStatus: vi.fn(),
}));

const PILGRIMS = [{ booking_pilgrim_id: 'bp-1', first_name: 'Amina', last_name: 'Test' }];

const SAVES = {
  submit: () =>
    processCompletion({ token: 'tok', pilgrims: PILGRIMS } as Parameters<
      typeof processCompletion
    >[0]),
  'draft save': () => saveDraft({ token: 'tok', pilgrims: PILGRIMS }),
};

async function answerFor(save: () => Promise<unknown>, marker: string, locale: EnabledLocale) {
  rpc.mockImplementation(async (name: string) =>
    name === 'rpc_booking_completion_view'
      ? { data: { is_partial: false, booking_pilgrim_ids: [] }, error: null }
      : { data: null, error: { message: `${marker}: internal detail`, code: 'P0001' } },
  );
  const failure = await save().catch((thrown: unknown) => thrown);
  const mapError = createBookingErrorMapper({ translate: await translatorFor(locale) });
  const response = mapError(failure, 'test');
  return { status: response.status, ...((await response.json()) as { error: string }) };
}

beforeEach(() => {
  rpc.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe.each(Object.entries(SAVES))('a room refusal on %s', (_name, save) => {
  it.each([
    ['ROOM_CHOICE_FULL', 'Deze kamer is al vol. Kies een andere kamer.'],
    ['ROOM_CHOICE_INVALID', 'Deze kamerkeuze klopt niet meer. Kies opnieuw een kamer.'],
  ])('%s answers a Dutch sentence without the database text', async (marker, sentence) => {
    expect(await answerFor(save, marker, 'nl')).toEqual({
      status: HTTP_BAD_REQUEST,
      code: 'VALIDATION_FAILED',
      error: sentence,
    });
  });

  it.each(['en', 'ar'] as const)('answers in the language of the request (%s)', async (locale) => {
    const translate = await translatorFor(locale);

    const full = await answerFor(save, 'ROOM_CHOICE_FULL', locale);
    const invalid = await answerFor(save, 'ROOM_CHOICE_INVALID', locale);

    expect(full.error).toBe(translate('public.completeProfile.api.roomChoiceFull'));
    expect(invalid.error).toBe(translate('public.completeProfile.api.roomChoiceInvalid'));
    expect(`${full.error}${invalid.error}`).not.toContain('internal detail');
  });
});

describe('the room number of a submit', () => {
  it('reaches the completion RPC through the enrichment', async () => {
    rpc.mockImplementation(async (name: string) =>
      name === 'rpc_booking_completion_view'
        ? { data: { is_partial: false, booking_pilgrim_ids: [] }, error: null }
        : { data: null, error: { message: 'ROOM_CHOICE_FULL' } },
    );
    const chosen = { ...PILGRIMS[0], preferred_roomtype: '2-persoons', preferred_room_number: 2 };

    await processCompletion({ token: 'tok', pilgrims: [chosen] }).catch(() => undefined);

    expect(rpc).toHaveBeenCalledWith(
      'rpc_complete_booking_with_pilgrims',
      expect.objectContaining({
        p_pilgrims_data: [expect.objectContaining({ preferred_room_number: 2 })],
      }),
    );
  });
});
