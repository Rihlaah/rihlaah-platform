import { getOrganizationBranding } from '@/lib/actions/branding';
import { isAppDisabled, throwIfAppDisabled } from '@/lib/auth/app-disabled';
import { sendBrandedPassportExpiryAlert } from '@/lib/email/passport-expiry';
import { rememberBookerLanguage } from '@/lib/i18n/server/booker-language';
import {
  PASSPORT_PHOTO_DOCUMENT_LABEL,
  PASSPORT_PHOTO_DOCUMENT_TYPE,
} from '@/lib/passport-photo/passport-photo-rules';
import { raiseOrgAlert } from '@/lib/services/alerts/raise-org-alert';
import { raisePartialRoomAlertsIfNeeded } from '@/lib/services/booking/partial-room-alert-service';
import { sendPassportUpdateLink } from '@/lib/services/pilgrim/passport-update-link-service';
import {
  checkUserIsActive,
  ensurePublicUser,
  findPilgrimUserRecord,
  provisionPilgrimLogin,
  sendActivationEmail,
  updatePilgrimStatus,
} from '@/lib/services/pilgrim/pilgrim-account-service';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { isPassportValidForTrip, requiredPassportExpiryDate } from '@/lib/utils/passport-validity';

import {
  BookingNotFoundError,
  BookingRefusalError,
  BookingRpcError,
  BookingTokenError,
  BookingValidationError,
} from './booking-errors';
import {
  assertPersonsWithinScope,
  bookingPilgrimIdsOf,
  fetchCompletionTokenScope,
} from './completion-token-scope';
import { SPOKEN_LANGUAGE_RPC_ERRORS } from './spoken-language-rpc-errors';

import type { LocalizedMessage } from './booking-errors';
import type {
  PilgrimCompletionData,
  ProcessCompletionParams,
  ProcessCompletionResult,
} from './booking-types';
import type { CompletionTokenScope } from './completion-token-scope';
import type { EmailBranding } from '@/emails/EmailLayout';
import type { SendPassportUpdateLinkOutcome } from '@/lib/services/pilgrim/passport-update-link-service';

/** Card #663: shown to the main booker for every unusable completion token. */
const TOKEN_UNUSABLE_MESSAGE: LocalizedMessage = {
  key: 'public.completeProfile.api.tokenUnusable',
};

// --- Main entry point ---

export async function processCompletion(
  params: ProcessCompletionParams,
): Promise<ProcessCompletionResult> {
  validateCompletionInput(params);

  const context = await fetchTokenContext(params.token);
  const scope = await assertSubmissionMatchesToken(params);

  const { enrichedPilgrims, rpcResult } = await storeSubmission(params, context).catch(
    async (error: unknown) => {
      await alertIfAppDisabled(error, context);
      throw error;
    },
  );

  await runPostCompletionTasks({
    enrichedPilgrims,
    organizationId: context.organizationId,
    tripId: context.tripId,
    bookingId: rpcResult.booking_id,
    scopedBookingPilgrimIds: scope.isPartial ? scope.bookingPilgrimIds : null,
  });

  return buildCompletionResult(rpcResult);
}

// The logins of the persons and then the booking, in the database.
async function storeSubmission(params: ProcessCompletionParams, context: TokenContext) {
  const enrichedPilgrims = await enrichPilgrimsWithAuth({
    pilgrims: params.pilgrims,
    organizationId: context.organizationId,
  });
  const rpcResult = await callCompletionRpc({
    token: params.token,
    enrichedPilgrims,
    expectedVersion: params.expectedVersion ?? context.bookingVersion,
  });
  return { enrichedPilgrims, rpcResult };
}

// Card #819: the visitor gets the general refusal; the company's staff learn the reason here.
async function alertIfAppDisabled(error: unknown, context: TokenContext): Promise<void> {
  if (!isAppDisabled(error)) {
    return;
  }
  await raiseOrgAlert(getSupabaseAdmin(), {
    organizationId: context.organizationId,
    tripId: context.tripId,
    bookingId: context.bookingId,
    category: 'operational',
    urgency: 'medium',
    title: 'Boekingsgegevens niet opgeslagen',
    message:
      'Een boeker kon de gegevens niet opslaan. De app van dit bedrijf is uitgeschakeld: er kunnen geen personen worden toegevoegd.',
    actionLink: `/dashboard/organisator/boekingen/${context.bookingId}`,
  });
}

// --- Input validation ---

function validateCompletionInput(params: ProcessCompletionParams): void {
  if (!params.token) {
    throw new BookingValidationError('Token is required');
  }
  if (!params.pilgrims?.length) {
    throw new BookingValidationError('Pilgrims array is required and must not be empty');
  }
}

// A partial token (card #647) completes only its own persons; the backend
// enforces it too (BOOKING_PILGRIM_NOT_IN_TOKEN, count check on the list).
async function assertSubmissionMatchesToken(
  params: ProcessCompletionParams,
): Promise<CompletionTokenScope> {
  const scope = await fetchCompletionTokenScope(params.token);
  assertPersonsWithinScope({
    scope,
    submittedIds: bookingPilgrimIdsOf(params.pilgrims as unknown as Array<Record<string, unknown>>),
    requireAll: true,
  });
  return scope;
}

// --- Token & context ---

interface TokenContext {
  bookingId: string;
  organizationId: string;
  bookingVersion: number | null;
  tripId: string;
}

async function fetchTokenContext(token: string): Promise<TokenContext> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('booking_completion_tokens')
    .select(
      `
      booking_id, expires_at, used_at,
      bookings!inner(organization_id, version, trip_id)
    `,
    )
    .eq('token', token)
    .single();

  if (error || !data) {
    throw new BookingTokenError(TOKEN_UNUSABLE_MESSAGE);
  }
  validateTokenNotUsed(data.used_at);
  validateTokenNotExpired(data.expires_at);

  return extractTokenContext(data);
}

function validateTokenNotUsed(usedAt: string | null): void {
  if (usedAt) {
    throw new BookingTokenError(TOKEN_UNUSABLE_MESSAGE);
  }
}

function validateTokenNotExpired(expiresAt: string): void {
  if (new Date(expiresAt) < new Date()) {
    throw new BookingTokenError(TOKEN_UNUSABLE_MESSAGE);
  }
}

interface RawTokenData {
  booking_id: string;
  bookings: unknown;
}

function extractTokenContext(data: RawTokenData): TokenContext {
  const bookings = data.bookings as Record<string, unknown>;
  const organizationId = bookings?.organization_id as string;

  if (!organizationId) {
    throw new BookingNotFoundError('Booking organization not found');
  }

  return {
    bookingId: data.booking_id,
    organizationId,
    bookingVersion: (bookings?.version as number) || null,
    tripId: (bookings?.trip_id as string) || '',
  };
}

// --- Pilgrim enrichment (auth user creation) ---

export async function enrichPilgrimsWithAuth(input: {
  pilgrims: PilgrimCompletionData[];
  organizationId: string;
}): Promise<PilgrimCompletionData[]> {
  const mainBookerBookingPilgrimId = await findMainBookerBookingPilgrimId(input.pilgrims);

  // Pass 1: create/find auth users and public users for every pilgrim that
  // has an email. Email-less pilgrims come back with auth_user_id = null and
  // no auth account / users row of their own.
  const enrichedPilgrims = await Promise.all(
    input.pilgrims.map((pilgrim) =>
      enrichSinglePilgrim({
        pilgrim,
        organizationId: input.organizationId,
      }),
    ),
  );

  // Pass 2: dependents (use_main_booker_data + no email) inherit the main
  // booker's auth_user_id so they resolve to the same login without an
  // account or users row of their own.
  const mainBookerAuthId = resolveMainBookerAuthId(enrichedPilgrims, mainBookerBookingPilgrimId);
  // Card #703: the booker signed in nowhere, so the language of this request is
  // the only language known of the new login.
  await rememberBookerLanguage(mainBookerAuthId);
  return enrichedPilgrims.map((pilgrim) => applyDependentAuthId(pilgrim, mainBookerAuthId));
}

// Identify the main booker by locating the booking_pilgrims row of type 'main'
// among the submitted pilgrims. Returns null when it cannot be determined.
async function findMainBookerBookingPilgrimId(
  pilgrims: PilgrimCompletionData[],
): Promise<string | null> {
  const bookingPilgrimIds = pilgrims
    .map((pilgrim) => pilgrim.booking_pilgrim_id)
    .filter((id): id is string => Boolean(id));
  if (!bookingPilgrimIds.length) {
    return null;
  }

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('booking_pilgrims')
    .select('id')
    .in('id', bookingPilgrimIds)
    .eq('type', 'main')
    .limit(1)
    .maybeSingle();

  if (error || !data) {
    return null;
  }
  return (data.id as string) || null;
}

function resolveMainBookerAuthId(
  pilgrims: PilgrimCompletionData[],
  mainBookerBookingPilgrimId: string | null,
): string | null {
  if (!mainBookerBookingPilgrimId) {
    return null;
  }
  const mainBooker = pilgrims.find(
    (pilgrim) => pilgrim.booking_pilgrim_id === mainBookerBookingPilgrimId,
  );
  return mainBooker?.auth_user_id ?? null;
}

function isDependentWithoutEmail(pilgrim: PilgrimCompletionData): boolean {
  return Boolean(pilgrim.use_main_booker_data) && !pilgrim.email;
}

function applyDependentAuthId(
  pilgrim: PilgrimCompletionData,
  mainBookerAuthId: string | null,
): PilgrimCompletionData {
  if (!isDependentWithoutEmail(pilgrim)) {
    return pilgrim;
  }
  return { ...pilgrim, auth_user_id: mainBookerAuthId };
}

async function enrichSinglePilgrim(input: {
  pilgrim: PilgrimCompletionData;
  organizationId: string;
}): Promise<PilgrimCompletionData> {
  const enriched = { ...input.pilgrim };
  const email = input.pilgrim.email?.trim() || null;

  if (email) {
    await enrichPilgrimWithAuthUser({
      enriched,
      email,
      organizationId: input.organizationId,
    });
  } else {
    enriched.auth_user_id = null;
    enriched.email = undefined;
  }

  enriched.medical_conditions = normalizeMedicalConditions(input.pilgrim.medical_conditions);
  enriched.wheelchair_usage = Boolean(input.pilgrim.wheelchair_usage || false);
  return enriched;
}

function normalizeMedicalConditions(conditions: string[] | string | null | undefined): string[] {
  if (Array.isArray(conditions)) {
    return conditions;
  }
  if (typeof conditions === 'string' && conditions.trim()) {
    return [conditions.trim()];
  }
  return [];
}

async function enrichPilgrimWithAuthUser(input: {
  enriched: PilgrimCompletionData;
  email: string;
  organizationId: string;
}): Promise<void> {
  const login = await provisionPilgrimLogin(input.email, input.organizationId);
  input.enriched.auth_user_id = login.authUserId;
  await ensurePublicUser({
    login,
    email: input.email,
    organizationId: input.organizationId,
    firstName: input.enriched.first_name,
    lastName: input.enriched.last_name,
  });
}

// --- RPC call ---

interface RpcCompletionResult {
  booking_id: string;
  booking_number: string;
  pilgrims_processed: number;
  version: number;
}

async function callCompletionRpc(input: {
  token: string;
  enrichedPilgrims: PilgrimCompletionData[];
  expectedVersion: number | null;
}): Promise<RpcCompletionResult> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.rpc('rpc_complete_booking_with_pilgrims', {
    p_token: input.token,
    p_pilgrims_data: input.enrichedPilgrims,
    p_expected_version: input.expectedVersion,
  });

  if (error) {
    throwIfAppDisabled(error);
    throwCompletionRpcError(error);
  }
  if (!data || data.length === 0) {
    throw new BookingRpcError('No result returned from completion RPC');
  }
  return data[0] as RpcCompletionResult;
}

const PASSPORT_PHOTO_MISSING_IDS = /PASSPORT_PHOTO_MISSING: ([0-9a-z,-]+)/i;

/** Card #605: the trigger names the booking pilgrims without a photo. */
function passportPhotoMissingError(message: string): BookingRefusalError {
  const ids = PASSPORT_PHOTO_MISSING_IDS.exec(message)?.[1]?.split(',').filter(Boolean) ?? [];
  return new BookingRefusalError('PASSPORT_PHOTO_MISSING', { booking_pilgrim_ids: ids });
}

const PILGRIM_COUNT_MESSAGE: LocalizedMessage = {
  key: 'public.completeProfile.api.pilgrimCountMismatch',
};

/** Card #663: every known RPC error as a Dutch sentence for the main booker. */
const COMPLETION_RPC_ERRORS: ReadonlyArray<{ marker: string; build: (message: string) => Error }> =
  [
    { marker: 'PASSPORT_PHOTO_MISSING', build: passportPhotoMissingError },
    ...SPOKEN_LANGUAGE_RPC_ERRORS,
    { marker: 'Token', build: () => new BookingTokenError(TOKEN_UNUSABLE_MESSAGE) },
    // Backend ticket 13 sends the stable code; older backends only "Version mismatch".
    ...['BOOKING_VERSION_CONFLICT', 'Version mismatch'].map((marker) => ({
      marker,
      build: () => new BookingRefusalError('BOOKING_VERSION_CONFLICT'),
    })),
    {
      marker: 'BOOKING_PILGRIM_NOT_IN_TOKEN',
      build: () =>
        new BookingValidationError({ key: 'public.completeProfile.api.personsOutOfScope' }),
    },
    {
      marker: 'BOOKING_EXTRAS_UNASSIGNED',
      build: () => new BookingRefusalError('BOOKING_EXTRAS_UNASSIGNED'),
    },
    ...[
      'BOOKING_PILGRIM_COUNT_MISMATCH',
      'Number of provided pilgrims',
      'Booking pilgrim not found',
    ].map((marker) => ({ marker, build: () => new BookingValidationError(PILGRIM_COUNT_MESSAGE) })),
    {
      marker: 'ROOM_TYPE_BOOKED_MISMATCH',
      build: () =>
        new BookingValidationError({ key: 'public.completeProfile.api.roomTypeMismatch' }),
    },
  ];

interface RpcFailure {
  message?: string;
  code?: string;
}

const ERROR_MARKER = /^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+/;

/** The marker the backend raised (`SOME_CHECK_FAILED: ...`), else the SQLSTATE. */
function errorReference({ message, code }: RpcFailure): string {
  return ERROR_MARKER.exec(message ?? '')?.[0] ?? (code || 'ONBEKEND');
}

function throwCompletionRpcError(failure: RpcFailure): never {
  const known = COMPLETION_RPC_ERRORS.find((entry) => failure.message?.includes(entry.marker));
  if (known) {
    throw known.build(failure.message ?? '');
  }
  throw new BookingRpcError(
    `Failed to complete booking: ${failure.message || 'Unknown error'}`,
    errorReference(failure),
  );
}

// --- Post-completion tasks ---

interface PostCompletionInput {
  enrichedPilgrims: PilgrimCompletionData[];
  organizationId: string;
  tripId: string;
  bookingId: string;
  /** Partial token (card #647): the only persons the post-completion steps may act on. */
  scopedBookingPilgrimIds?: string[] | null;
}

interface PostCompletionContext {
  input: PostCompletionInput;
  /** The persons the steps act on: everyone, or only the token's persons. */
  bookingPilgrims: BookingPilgrimRecord[];
  /** Main booker's name, taken from the whole booking (dependents are mailed on their behalf). */
  mainBookerName: string | null;
  tripName: string;
  /** The trip as the mails name it; `null` = unknown, the mail writes the stand-in. */
  mailTripName: string | null;
  tripId: string | null;
  tripStartDate: string | null;
  tripEndDate: string | null;
  branding: EmailBranding;
}

async function runPostCompletionTasks(input: PostCompletionInput): Promise<void> {
  const context = await buildPostCompletionContext(input);
  await Promise.all([
    timeTask('wheelchairAlert', () => createWheelchairAlertIfNeeded(input)),
    timeTask('partialRoomAlert', () => runPartialRoomAlertBestEffort(input.bookingId)),
    timeTask('migrateDraftDocuments', () => migrateDraftDocuments(context)),
    timeTask('activatePilgrims', async () => {
      await activatePilgrims(context);
    }),
    timeTask('updateDocVerificationStatus', () => updateDocumentVerificationStatus(context)),
  ]);
}

async function buildPostCompletionContext(
  input: PostCompletionInput,
): Promise<PostCompletionContext> {
  const supabase = getSupabaseAdmin();
  const [bookingData, brandingResult] = await Promise.all([
    fetchBookingWithPilgrims(supabase, input.bookingId),
    getOrganizationBranding(input.organizationId),
  ]);
  return assemblePostCompletionContext({ input, bookingData, brandingResult });
}

interface BrandingResult {
  branding: EmailBranding;
}

interface TripInfo {
  name: string;
  mailName: string | null;
  id: string | null;
  startDate: string | null;
  endDate: string | null;
}

const textOrNull = (value: unknown): string | null => (value as string) || null;

function extractTripInfo(bookingData: Record<string, unknown> | null): TripInfo {
  const trip = bookingData?.trip as Record<string, unknown> | null | undefined;
  const tripName = textOrNull(trip?.trip_name);
  return {
    name: tripName || 'uw reis',
    mailName: tripName,
    id: textOrNull(trip?.id),
    startDate: textOrNull(trip?.start_date),
    endDate: textOrNull(trip?.end_date),
  };
}

function assemblePostCompletionContext(args: {
  input: PostCompletionInput;
  bookingData: Record<string, unknown> | null;
  brandingResult: BrandingResult;
}): PostCompletionContext {
  const tripInfo = extractTripInfo(args.bookingData);
  const everyone = (args.bookingData?.booking_pilgrims as BookingPilgrimRecord[]) || [];
  const scopedIds = args.input.scopedBookingPilgrimIds;
  return {
    input: args.input,
    bookingPilgrims: scopedIds
      ? everyone.filter((entry) => scopedIds.includes(entry.id))
      : everyone,
    mainBookerName: findMainBookerName(everyone),
    tripName: tripInfo.name,
    mailTripName: tripInfo.mailName,
    tripId: tripInfo.id,
    tripStartDate: tripInfo.startDate,
    tripEndDate: tripInfo.endDate,
    branding: args.brandingResult.branding,
  };
}

async function timeTask(label: string, fn: () => Promise<void>): Promise<void> {
  await fn();
}

// --- Wheelchair alert ---

async function createWheelchairAlertIfNeeded(input: PostCompletionInput): Promise<void> {
  const wheelchairPilgrims = input.enrichedPilgrims.filter((pilgrim) => pilgrim.wheelchair_usage);
  if (wheelchairPilgrims.length === 0) {
    return;
  }

  const names = wheelchairPilgrims
    .map((pilgrim) => `${pilgrim.first_name} ${pilgrim.last_name}`.trim())
    .join(', ');

  const supabase = getSupabaseAdmin();
  await raiseOrgAlert(supabase, {
    organizationId: input.organizationId,
    tripId: input.tripId,
    bookingId: input.bookingId,
    category: 'operational',
    urgency: 'medium',
    title: 'Speciale zorg: Rolstoel',
    message: `Rolstoel nodig voor: ${names}. Regel assistentie op locatie.`,
    actionLink: `/dashboard/organisator/boekingen/${input.bookingId}`,
  });
}

// --- Partial-room alert (card #652) ---

/** A failing room check must never fail complete-profile. */
async function runPartialRoomAlertBestEffort(bookingId: string): Promise<void> {
  try {
    await raisePartialRoomAlertsIfNeeded(bookingId);
  } catch (error) {
    console.error(`partial-room alert task failed for booking ${bookingId}`, error);
  }
}

// --- Draft document migration ---

// Each draft upload of complete-profile becomes a pilgrim document after
// completion: the passport copy as `passport`, the passport photo of card
// #605 as `pasfoto` (named "Pasfoto Voornaam Achternaam" in the organizer's document list).
interface DraftDocumentKind {
  urlColumn: 'passport_document_url' | 'passport_photo_url';
  documentType: string;
  documentName: (draftFileName: string, pilgrimFullName: string) => string;
}

const DRAFT_DOCUMENT_KINDS: readonly DraftDocumentKind[] = [
  {
    urlColumn: 'passport_document_url',
    documentType: 'passport',
    documentName: (draftFileName) => draftFileName,
  },
  {
    urlColumn: 'passport_photo_url',
    documentType: PASSPORT_PHOTO_DOCUMENT_TYPE,
    documentName: (_draftFileName, pilgrimFullName) =>
      `${PASSPORT_PHOTO_DOCUMENT_LABEL} ${pilgrimFullName}`,
  },
];

async function migrateDraftDocuments(context: PostCompletionContext): Promise<void> {
  const candidates = collectPilgrimsWithDraftDocuments(context.bookingPilgrims);
  if (!candidates.length) {
    return;
  }

  const supabase = getSupabaseAdmin();
  await Promise.all(candidates.map((draft) => migrateSingleDraftDocument(supabase, draft)));
}

interface PilgrimDraftDocument {
  id: string;
  pilgrim_id: string;
  draftUrl: string;
  pilgrimFullName: string;
  kind: DraftDocumentKind;
}

function draftDocumentsOf(bp: BookingPilgrimRecord): PilgrimDraftDocument[] {
  const pilgrimId = bp.pilgrim_id;
  if (!pilgrimId) {
    return [];
  }
  return DRAFT_DOCUMENT_KINDS.flatMap((kind) => {
    const draftUrl = bp[kind.urlColumn];
    if (!draftUrl) {
      return [];
    }
    const pilgrimFullName = `${bp.first_name} ${bp.last_name}`.trim();
    return [{ id: bp.id, pilgrim_id: pilgrimId, draftUrl, pilgrimFullName, kind }];
  });
}

function collectPilgrimsWithDraftDocuments(
  bookingPilgrims: BookingPilgrimRecord[],
): PilgrimDraftDocument[] {
  return bookingPilgrims.flatMap(draftDocumentsOf);
}

async function migrateSingleDraftDocument(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  draft: PilgrimDraftDocument,
): Promise<void> {
  const draftPath = extractDraftPath(draft.draftUrl);
  if (!draftPath) {
    return;
  }

  const finalPath = buildFinalDocumentPath({
    pilgrimId: draft.pilgrim_id,
    draftPath,
  });

  const moved = await moveDraftToFinal({ supabase, draftPath, finalPath });
  if (!moved) {
    return;
  }

  const recordCreated = await createPilgrimDocumentRecord({
    supabase,
    pilgrimId: draft.pilgrim_id,
    fileName: draft.kind.documentName(
      draftPath.split('/').pop() || `passport_${Date.now()}.pdf`,
      draft.pilgrimFullName,
    ),
    documentUrl: getFinalDocumentUrl(supabase, finalPath),
    documentType: draft.kind.documentType,
  });
  if (!recordCreated) {
    return;
  }

  await clearPilgrimDraftUrl(supabase, draft);
}

async function moveDraftToFinal(input: {
  supabase: ReturnType<typeof getSupabaseAdmin>;
  draftPath: string;
  finalPath: string;
}): Promise<boolean> {
  const { error } = await input.supabase.storage
    .from('pilgrim-documents')
    .move(input.draftPath, input.finalPath);

  if (error) {
    return false;
  }
  return true;
}

function extractDraftPath(url: string): string | null {
  const parts = url.split('/pilgrim-documents/');
  if (parts.length < 2) {
    return null;
  }
  const path = parts[1];
  return path.startsWith('drafts/') ? path : null;
}

function buildFinalDocumentPath(input: { pilgrimId: string; draftPath: string }): string {
  const fileName = input.draftPath.split('/').pop() || `passport_${Date.now()}.pdf`;
  return `${input.pilgrimId}_${Date.now()}_${fileName}`;
}

function getFinalDocumentUrl(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  finalPath: string,
): string {
  const { data } = supabase.storage.from('pilgrim-documents').getPublicUrl(finalPath);
  return data.publicUrl;
}

async function createPilgrimDocumentRecord(input: {
  supabase: ReturnType<typeof getSupabaseAdmin>;
  pilgrimId: string;
  fileName: string;
  documentUrl: string;
  documentType: string;
}): Promise<boolean> {
  const { error } = await input.supabase
    .from('pilgrim_documents')
    .insert({
      pilgrim_id: input.pilgrimId,
      document_name: input.fileName,
      document_url: input.documentUrl,
      document_type: input.documentType,
      upload_date: new Date().toISOString(),
    })
    .select()
    .single();

  if (error) {
    await input.supabase.storage
      .from('pilgrim-documents')
      .remove([input.documentUrl.split('/pilgrim-documents/').pop() || '']);
    return false;
  }
  return true;
}

async function clearPilgrimDraftUrl(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  draft: PilgrimDraftDocument,
): Promise<void> {
  await supabase
    .from('booking_pilgrims')
    .update({ [draft.kind.urlColumn]: null })
    .eq('id', draft.id);
}

// --- Pilgrim activation ---

async function activatePilgrims(
  context: PostCompletionContext,
): Promise<PilgrimActivationStatus[]> {
  if (!context.bookingPilgrims.length) {
    return [];
  }

  const mainBookerName = context.mainBookerName;
  return Promise.all(
    context.bookingPilgrims.map((pilgrim) =>
      processSinglePilgrimActivation({
        pilgrim,
        dependentOfMainBooker: isDependentPilgrim(pilgrim) ? mainBookerName : null,
        organizationId: context.input.organizationId,
        bookingId: context.input.bookingId,
        tripName: context.tripName,
        mailTripName: context.mailTripName,
        tripStartDate: context.tripStartDate,
        tripEndDate: context.tripEndDate,
        tripId: context.tripId,
        branding: context.branding,
      }),
    ),
  );
}

function buildFullName(pilgrim: { first_name: string | null; last_name: string | null }): string {
  return `${pilgrim.first_name || ''} ${pilgrim.last_name || ''}`.trim();
}

function findMainBookerName(pilgrims: BookingPilgrimRecord[]): string | null {
  const mainBooker = pilgrims.find((pilgrim) => pilgrim.type === 'main');
  return mainBooker ? buildFullName(mainBooker) || null : null;
}

// A dependent travels on the main booker's details: no own e-mail address,
// so the main booker receives the passport mail on their behalf.
function isDependentPilgrim(pilgrim: BookingPilgrimRecord): boolean {
  return pilgrim.type !== 'main' && !resolvePilgrimEmail(pilgrim);
}

/** What became of one booked pilgrim's activation. */
type PilgrimActivationStatus = 'activated' | 'skipped' | 'account_pages_missing';

export interface BookingActivationCounts {
  activated: number;
  skipped: number;
  /** Card #819: active, but no mail went out: the app of the login has no account pages. */
  accountPagesMissing: number;
}

// Standalone entry point for triggering activation emails for an entire
// booking outside the self-service completion flow (admin manual-booking
// wizard, Card #282). Reuses the same context-building and per-pilgrim
// activation logic as the completion flow above.
export async function activatePilgrimsForBooking(input: {
  bookingId: string;
  organizationId: string;
}): Promise<BookingActivationCounts> {
  const context = await buildPostCompletionContext({ ...input, enrichedPilgrims: [], tripId: '' });
  const statuses = await activatePilgrims(context);
  const countOf = (wanted: PilgrimActivationStatus) =>
    statuses.filter((status) => status === wanted).length;
  return {
    activated: countOf('activated'),
    skipped: countOf('skipped'),
    accountPagesMissing: countOf('account_pages_missing'),
  };
}

interface BookingPilgrimRecord {
  id: string;
  type: string;
  first_name: string;
  last_name: string;
  email: string | null;
  pilgrim_id: string | null;
  passport_document_url: string | null;
  passport_photo_url: string | null;
  pilgrims: { email: string | null; passport_expiry_date: string | null } | null;
}

async function fetchBookingWithPilgrims(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  bookingId: string,
): Promise<Record<string, unknown> | null> {
  const { data, error } = await supabase
    .from('bookings')
    .select(
      `
      id, trip_id,
      trip:trips!left(id, trip_name, start_date, end_date),
      booking_pilgrims!inner(
        id, type, first_name, last_name, email, pilgrim_id, passport_document_url, passport_photo_url,
        pilgrims!left(email, passport_expiry_date)
      )
    `,
    )
    .eq('id', bookingId)
    .single();

  if (error) {
    return null;
  }
  return data as Record<string, unknown>;
}

interface PilgrimActivationInput {
  pilgrim: BookingPilgrimRecord;
  /** Main booker's name when the pilgrim is a dependent without an own e-mail. */
  dependentOfMainBooker: string | null;
  organizationId: string;
  bookingId: string;
  tripName: string;
  mailTripName: string | null;
  tripStartDate: string | null;
  tripEndDate: string | null;
  tripId: string | null;
  branding: EmailBranding;
}

async function processSinglePilgrimActivation(
  input: PilgrimActivationInput,
): Promise<PilgrimActivationStatus> {
  if (!input.pilgrim.pilgrim_id) {
    return 'skipped';
  }

  const email = resolvePilgrimEmail(input.pilgrim);
  if (!email) {
    // No account to activate, but the passport and visa checks still apply.
    await raiseDocumentAlerts(input);
    return 'skipped';
  }

  const userRecord = await findPilgrimUserRecord({
    pilgrimId: input.pilgrim.pilgrim_id,
    organizationId: input.organizationId,
  });
  if (!userRecord) {
    return 'skipped';
  }

  await updatePilgrimStatus(userRecord.id, input.organizationId);
  const isActive = await checkUserIsActive(userRecord.id);

  const statusTask = isActive
    ? mailActivation(input, userRecord.id, email)
    : Promise.resolve<PilgrimActivationStatus>('skipped');

  const [status] = await Promise.all([statusTask, raiseDocumentAlerts(input)]);
  return status;
}

async function mailActivation(
  input: PilgrimActivationInput,
  userId: string,
  email: string,
): Promise<PilgrimActivationStatus> {
  const outcome = await sendActivationEmail({
    userId,
    email,
    firstName: input.pilgrim.first_name,
    tripName: input.mailTripName,
    tripStartDate: input.tripStartDate,
    tripEndDate: input.tripEndDate,
    organizationId: input.organizationId,
    branding: input.branding,
  });
  if (outcome !== 'no_account_pages') {
    return 'activated';
  }
  await alertNoAccountPages(input);
  return 'account_pages_missing';
}

// Card #819: the completion is a visitor's, so the company's staff learn of the missing mail here.
async function alertNoAccountPages(input: PilgrimActivationInput): Promise<void> {
  const name = buildFullName(input.pilgrim) || 'een pelgrim';
  await raiseOrgAlert(getSupabaseAdmin(), {
    organizationId: input.organizationId,
    tripId: input.tripId,
    bookingId: input.bookingId,
    pilgrimId: input.pilgrim.pilgrim_id,
    category: 'operational',
    urgency: 'medium',
    title: 'Geen activatiemail verstuurd',
    message: `Er is geen activatiemail verstuurd aan ${name}: geen accountpagina's ingesteld voor deze app.`,
    actionLink: `/dashboard/organisator/pelgrims/${input.pilgrim.pilgrim_id}`,
  });
}

async function raiseDocumentAlerts(input: PilgrimActivationInput): Promise<void> {
  await Promise.all([maybeCreatePassportExpiryAlert(input), createVisaAlertForPilgrim(input)]);
}

async function maybeCreatePassportExpiryAlert(input: PilgrimActivationInput): Promise<void> {
  if (!input.tripStartDate || !input.pilgrim.pilgrim_id) {
    return;
  }
  const expiryDate = input.pilgrim.pilgrims?.passport_expiry_date;
  if (!expiryDate) {
    return;
  }
  const isValid = isPassportValidForTrip({
    passportExpiryDate: expiryDate,
    tripStartDate: input.tripStartDate,
  });
  if (isValid) {
    return;
  }
  const pilgrimName = `${input.pilgrim.first_name || ''} ${input.pilgrim.last_name || ''}`.trim();
  if (!pilgrimName) {
    return;
  }
  const supabase = getSupabaseAdmin();
  await createPassportExpiryAlert({
    supabase,
    organizationId: input.organizationId,
    tripId: input.tripId || '',
    bookingId: input.bookingId,
    pilgrimId: input.pilgrim.pilgrim_id,
    pilgrimName,
    mainBookerName: input.dependentOfMainBooker,
    tripName: input.tripName,
  });

  await deliverPassportExpiryNotice({ input, pilgrimName, expiryDate });
}

async function trySendPassportUpdateLink(
  input: PilgrimActivationInput,
): Promise<SendPassportUpdateLinkOutcome | null> {
  if (!input.pilgrim.pilgrim_id) {
    return null;
  }
  try {
    return await sendPassportUpdateLink({
      pilgrimId: input.pilgrim.pilgrim_id,
      tripId: input.tripId || null,
    });
  } catch (error) {
    console.error('[booking-completion] passport update link failed:', error);
    return null;
  }
}

// The self-service link replaces the plain alert email. When no link could be
// sent (no recipient, no failing trip, unknown pilgrim, or an unexpected
// failure) the pilgrim still gets the alert email they got before.
async function deliverPassportExpiryNotice(params: {
  input: PilgrimActivationInput;
  pilgrimName: string;
  expiryDate: string;
}): Promise<void> {
  const outcome = await trySendPassportUpdateLink(params.input);
  if (outcome && (outcome.sent || outcome.reason === 'active_token_exists')) {
    return;
  }
  await sendPassportExpiryEmail(params);
}

function formatDateNL(iso: string): string {
  return new Intl.DateTimeFormat('nl-NL', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(iso));
}

async function sendPassportExpiryEmail(params: {
  input: PilgrimActivationInput;
  pilgrimName: string;
  expiryDate: string;
}): Promise<void> {
  const { input, pilgrimName, expiryDate } = params;
  const email = resolvePilgrimEmail(input.pilgrim);
  if (!email || !input.tripStartDate) {
    return;
  }
  const requiredDate = requiredPassportExpiryDate(input.tripStartDate);
  await sendBrandedPassportExpiryAlert({
    to: email,
    pilgrimName,
    tripName: input.mailTripName,
    passportExpiryDate: formatDateNL(expiryDate),
    requiredExpiryDate: formatDateNL(requiredDate.toISOString()),
    passportExpiryDateValue: expiryDate,
    requiredExpiryDateValue: requiredDate.toISOString(),
    branding: input.branding,
    bookingId: input.bookingId,
    organizationId: input.organizationId,
  });
}

async function createVisaAlertForPilgrim(input: PilgrimActivationInput): Promise<void> {
  if (!input.pilgrim.pilgrim_id) {
    return;
  }
  const fullName = `${input.pilgrim.first_name || ''} ${input.pilgrim.last_name || ''}`.trim();
  if (!fullName) {
    return;
  }
  const supabase = getSupabaseAdmin();
  await raiseOrgAlert(supabase, {
    organizationId: input.organizationId,
    tripId: input.tripId,
    bookingId: input.bookingId,
    pilgrimId: input.pilgrim.pilgrim_id,
    category: 'operational',
    urgency: 'medium',
    title: 'Visum aanvraag starten',
    message: `Gegevens compleet voor pelgrim ${fullName}. Start de visumprocedure.`,
    actionLink: `/dashboard/organisator/pelgrims/${input.pilgrim.pilgrim_id}`,
  });
}

function resolvePilgrimEmail(pilgrim: BookingPilgrimRecord): string | null {
  const raw = ((pilgrim.pilgrims as Record<string, unknown>)?.email as string) || pilgrim.email;
  return raw?.trim() || null;
}

// --- Passport expiry check ---

async function createPassportExpiryAlert(input: {
  supabase: ReturnType<typeof getSupabaseAdmin>;
  organizationId: string;
  tripId: string;
  bookingId: string;
  pilgrimId: string;
  pilgrimName: string;
  mainBookerName: string | null;
  tripName: string;
}): Promise<void> {
  const subject = describeAlertPilgrim(input.pilgrimName, input.mainBookerName);
  await raiseOrgAlert(input.supabase, {
    organizationId: input.organizationId,
    tripId: input.tripId,
    bookingId: input.bookingId,
    pilgrimId: input.pilgrimId,
    category: 'documentation',
    urgency: 'high',
    title: 'Paspoort risico (Early Warning)',
    message: `Pelgrim ${subject} heeft zojuist gegevens ingevuld. Het paspoort verloopt echter binnen 6 maanden na vertrek van reis: ${input.tripName}.`,
    actionLink: `/dashboard/organisator/pelgrims/${input.pilgrimId}`,
  });
}

function describeAlertPilgrim(pilgrimName: string, mainBookerName: string | null): string {
  return mainBookerName
    ? `${pilgrimName} (meereiziger van hoofdboeker ${mainBookerName})`
    : pilgrimName;
}

// --- Document verification status ---

async function updateDocumentVerificationStatus(context: PostCompletionContext): Promise<void> {
  const pilgrimIds = context.bookingPilgrims
    .map((bp) => bp.pilgrim_id)
    .filter((id): id is string => Boolean(id));
  if (!pilgrimIds.length) {
    return;
  }

  const supabase = getSupabaseAdmin();
  await supabase
    .from('pilgrims')
    .update({
      document_verification_status: 'Complete',
      updated_at: new Date().toISOString(),
    })
    .in('id', pilgrimIds);
}

// --- Result builder ---

function buildCompletionResult(rpcResult: RpcCompletionResult): ProcessCompletionResult {
  return {
    ok: true,
    message: 'Booking completed successfully',
    booking_id: rpcResult.booking_id,
    booking_number: rpcResult.booking_number,
    pilgrims_processed: rpcResult.pilgrims_processed,
    version: rpcResult.version,
  };
}
