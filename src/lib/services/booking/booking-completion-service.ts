import { getOrganizationBranding } from '@/lib/actions/branding';
import { sendBrandedActivationEmail } from '@/lib/email';
import { sendBrandedPassportExpiryAlert } from '@/lib/email/passport-expiry';
import { sendPassportUpdateLink } from '@/lib/services/pilgrim/passport-update-link-service';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { formatDateDutch } from '@/lib/utils/date-utils';

import {
  BookingConflictError,
  BookingNotFoundError,
  BookingRpcError,
  BookingTokenError,
  BookingValidationError,
} from './booking-errors';

import type {
  PilgrimCompletionData,
  ProcessCompletionParams,
  ProcessCompletionResult,
} from './booking-types';
import type { EmailBranding } from '@/emails/EmailLayout';
import type { SendPassportUpdateLinkOutcome } from '@/lib/services/pilgrim/passport-update-link-service';

// --- Main entry point ---

export async function processCompletion(
  params: ProcessCompletionParams,
): Promise<ProcessCompletionResult> {
  validateCompletionInput(params);

  const context = await fetchTokenContext(params.token);

  const enrichedPilgrims = await enrichPilgrimsWithAuth({
    pilgrims: params.pilgrims,
    organizationId: context.organizationId,
  });

  const rpcResult = await callCompletionRpc({
    token: params.token,
    enrichedPilgrims,
    expectedVersion: context.bookingVersion,
  });

  await runPostCompletionTasks({
    enrichedPilgrims,
    organizationId: context.organizationId,
    tripId: context.tripId,
    bookingId: rpcResult.booking_id,
  });

  return buildCompletionResult(rpcResult);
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
    throw new BookingTokenError('Invalid or expired token');
  }
  validateTokenNotUsed(data.used_at);
  validateTokenNotExpired(data.expires_at);

  return extractTokenContext(data);
}

function validateTokenNotUsed(usedAt: string | null): void {
  if (usedAt) {
    throw new BookingTokenError('Token has already been used');
  }
}

function validateTokenNotExpired(expiresAt: string): void {
  if (new Date(expiresAt) < new Date()) {
    throw new BookingTokenError('Token has expired');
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
  const emails = collectDistinctEmails(input.pilgrims);
  const authIdByEmail = await batchFindAuthUserIds(emails);
  const mainBookerBookingPilgrimId = await findMainBookerBookingPilgrimId(input.pilgrims);

  // Pass 1: create/find auth users and public users for every pilgrim that
  // has an email. Email-less pilgrims come back with auth_user_id = null and
  // no auth account / users row of their own.
  const enrichedPilgrims = await Promise.all(
    input.pilgrims.map((pilgrim) =>
      enrichSinglePilgrim({
        pilgrim,
        organizationId: input.organizationId,
        authIdByEmail,
      }),
    ),
  );

  // Pass 2: dependents (use_main_booker_data + no email) inherit the main
  // booker's auth_user_id so they resolve to the same login without an
  // account or users row of their own.
  const mainBookerAuthId = resolveMainBookerAuthId(enrichedPilgrims, mainBookerBookingPilgrimId);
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

function collectDistinctEmails(pilgrims: PilgrimCompletionData[]): string[] {
  const set = new Set<string>();
  for (const pilgrim of pilgrims) {
    const email = pilgrim.email?.trim();
    if (email) {
      set.add(email.toLowerCase());
    }
  }
  return Array.from(set);
}

async function batchFindAuthUserIds(emails: string[]): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  if (!emails.length) {
    return result;
  }
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('users')
    .select('email, auth_user_id')
    .in('email', emails)
    .not('auth_user_id', 'is', null);

  if (error || !data) {
    return result;
  }
  for (const row of data) {
    const email = (row.email as string | null)?.toLowerCase();
    const authId = row.auth_user_id as string | null;
    if (email && authId && !result.has(email)) {
      result.set(email, authId);
    }
  }
  return result;
}

async function enrichSinglePilgrim(input: {
  pilgrim: PilgrimCompletionData;
  organizationId: string;
  authIdByEmail: Map<string, string>;
}): Promise<PilgrimCompletionData> {
  const enriched = { ...input.pilgrim };
  const email = input.pilgrim.email?.trim() || null;

  if (email) {
    await enrichPilgrimWithAuthUser({
      enriched,
      email,
      organizationId: input.organizationId,
      prefetchedAuthId: input.authIdByEmail.get(email.toLowerCase()) || null,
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
  prefetchedAuthId: string | null;
}): Promise<void> {
  const authUserId = await findOrCreateAuthUser(input.email, input.prefetchedAuthId);
  input.enriched.auth_user_id = authUserId;
  await ensurePublicUser({
    authUserId,
    email: input.email,
    organizationId: input.organizationId,
    firstName: input.enriched.first_name,
    lastName: input.enriched.last_name,
  });
}

// --- Auth user management ---

async function findOrCreateAuthUser(
  email: string,
  prefetchedAuthId: string | null,
): Promise<string> {
  if (prefetchedAuthId) {
    return prefetchedAuthId;
  }
  const existingId = await findAuthUserByEmail(email);
  if (existingId) {
    return existingId;
  }
  return createAuthUser(email);
}

async function findAuthUserByEmail(email: string): Promise<string | null> {
  const fastMatch = await findAuthUserIdViaUsersTable(email);
  if (fastMatch) {
    return fastMatch;
  }
  const slowMatch = await findAuthUserBySlowScan(email);
  if (slowMatch) {
    return slowMatch;
  }
  return findAuthUserViaMagicLink(email);
}

async function findAuthUserViaMagicLink(email: string): Promise<string | null> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.auth.admin.generateLink({
    type: 'magiclink',
    email,
  });
  if (error || !data?.user?.id) {
    return null;
  }
  return data.user.id;
}

async function findAuthUserIdViaUsersTable(email: string): Promise<string | null> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('users')
    .select('auth_user_id')
    .ilike('email', email)
    .not('auth_user_id', 'is', null)
    .limit(1)
    .maybeSingle();

  if (error || !data) {
    return null;
  }
  return (data.auth_user_id as string) || null;
}

async function findAuthUserBySlowScan(email: string): Promise<string | null> {
  const supabase = getSupabaseAdmin();
  const target = email.toLowerCase();
  const perPage = 1000;
  let page = 1;

  while (true) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage });
    if (error) {
      break;
    }

    const found = data.users.find((user) => (user.email || '').toLowerCase() === target);
    if (found) {
      return found.id;
    }
    if (data.users.length < perPage) {
      break;
    }
    page++;
  }
  return null;
}

async function createAuthUser(email: string): Promise<string> {
  const supabase = getSupabaseAdmin();
  const RADIX_BASE_36 = 36;
  const PASSWORD_SUFFIX_LENGTH = -12;
  const password = `Temp${Math.random().toString(RADIX_BASE_36).slice(PASSWORD_SUFFIX_LENGTH)}!`;

  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });

  if (error) {
    return handleAuthUserCreationError(error, email);
  }
  if (!data.user?.id) {
    throw new BookingRpcError('No user ID returned from auth user creation');
  }
  return data.user.id;
}

async function handleAuthUserCreationError(
  error: { message: string },
  email: string,
): Promise<string> {
  const isAlreadyExists =
    error.message.includes('already exists') ||
    error.message.includes('already registered') ||
    error.message.includes('User already registered');

  if (isAlreadyExists) {
    const retryId = await findAuthUserByEmail(email);
    if (retryId) {
      return retryId;
    }
  }
  throw new BookingRpcError(`Failed to create auth user: ${error.message}`);
}

// --- Public user management ---

interface EnsurePublicUserInput {
  authUserId: string;
  email: string;
  organizationId: string;
  firstName: string;
  lastName: string;
}

// One auth user owns one users row per organization, so an auth user that
// already has a row at another organization still gets a row here.
async function ensurePublicUser(input: EnsurePublicUserInput): Promise<void> {
  const existing = await findExistingPublicUser({
    organizationId: input.organizationId,
    email: input.email,
  });

  if (existing) {
    await updateAuthUserIdIfNeeded({
      existingUserId: existing.id,
      existingAuthId: existing.auth_user_id,
      newAuthId: input.authUserId,
    });
    return;
  }

  await insertPublicUser(input);
}

interface ExistingUser {
  id: string;
  auth_user_id: string | null;
}

async function findExistingPublicUser(input: {
  organizationId: string;
  email: string;
}): Promise<ExistingUser | null> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('users')
    .select('id, auth_user_id')
    .eq('organization_id', input.organizationId)
    .eq('email', input.email)
    .maybeSingle();

  if (error && error.code !== 'PGRST116') {
    throw new BookingRpcError(`Failed to check existing user: ${error.message}`);
  }
  return data as ExistingUser | null;
}

async function updateAuthUserIdIfNeeded(input: {
  existingUserId: string;
  existingAuthId: string | null;
  newAuthId: string;
}): Promise<void> {
  if (input.existingAuthId === input.newAuthId) {
    return;
  }

  const supabase = getSupabaseAdmin();
  const { error } = await supabase
    .from('users')
    .update({ auth_user_id: input.newAuthId })
    .eq('id', input.existingUserId);

  if (error) {
    throw new BookingRpcError(`Failed to update auth_user_id: ${error.message}`);
  }
}

async function insertPublicUser(input: EnsurePublicUserInput): Promise<void> {
  const supabase = getSupabaseAdmin();
  const { error } = await supabase
    .from('users')
    .insert({
      auth_user_id: input.authUserId,
      organization_id: input.organizationId,
      email: input.email,
      first_name: input.firstName?.trim() || null,
      last_name: input.lastName?.trim() || null,
      role: ['pilgrim'],
      status: 'active',
    })
    .select()
    .single();

  if (error) {
    await handlePublicUserInsertError(error, input);
  }
}

async function handlePublicUserInsertError(
  error: { code: string; message: string },
  input: EnsurePublicUserInput,
): Promise<void> {
  if (!isUniqueViolation(error)) {
    throw new BookingRpcError(`Failed to create public user: ${error.message}`);
  }
  const found = await findExistingPublicUser({
    organizationId: input.organizationId,
    email: input.email,
  });
  if (!found) {
    warnUsersRowEmailConflict(input);
  }
}

function isUniqueViolation(error: { code: string; message: string }): boolean {
  return (
    error.code === '23505' ||
    error.message.includes('unique_user_email_per_org') ||
    error.message.includes('duplicate key')
  );
}

// The (organization_id, lower(email)) index holds a row the exact-case lookup
// missed. Booking completion must not fail for this, so surface it and go on.
function warnUsersRowEmailConflict(input: EnsurePublicUserInput): void {
  console.warn('[booking-completion] users row not created: email already taken in organization', {
    organizationId: input.organizationId,
    email: input.email,
    authUserId: input.authUserId,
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
    throwCompletionRpcError(error.message);
  }
  if (!data || data.length === 0) {
    throw new BookingRpcError('No result returned from completion RPC');
  }
  return data[0] as RpcCompletionResult;
}

function throwCompletionRpcError(message: string | undefined): never {
  if (message?.includes('Token')) {
    throw new BookingTokenError(message);
  }
  if (message?.includes('Version mismatch')) {
    throw new BookingConflictError(
      'Booking was modified concurrently. Please refresh and try again.',
    );
  }
  if (message?.includes('BOOKING_PILGRIM_COUNT_MISMATCH')) {
    throw new BookingValidationError(
      'Number of provided pilgrims does not match the booking. Please provide data for all pilgrims.',
    );
  }
  if (message?.includes('ROOM_TYPE_BOOKED_MISMATCH')) {
    throw new BookingValidationError('Room type mismatch detected. Please contact support.');
  }
  throw new BookingRpcError(`Failed to complete booking: ${message || 'Unknown error'}`);
}

// --- Post-completion tasks ---

interface PostCompletionInput {
  enrichedPilgrims: PilgrimCompletionData[];
  organizationId: string;
  tripId: string;
  bookingId: string;
}

interface PostCompletionContext {
  input: PostCompletionInput;
  bookingPilgrims: BookingPilgrimRecord[];
  tripName: string;
  tripId: string | null;
  tripStartDate: string | null;
  tripEndDate: string | null;
  branding: EmailBranding;
}

async function runPostCompletionTasks(input: PostCompletionInput): Promise<void> {
  const context = await buildPostCompletionContext(input);
  await Promise.all([
    timeTask('wheelchairAlert', () => createWheelchairAlertIfNeeded(input)),
    timeTask('migrateDraftDocuments', () => migrateDraftDocuments(context)),
    timeTask('activatePilgrims', () => activatePilgrims(context)),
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
  id: string | null;
  startDate: string | null;
  endDate: string | null;
}

function extractTripInfo(bookingData: Record<string, unknown> | null): TripInfo {
  const trip = bookingData?.trip as Record<string, unknown> | null | undefined;
  return {
    name: (trip?.trip_name as string) || 'uw reis',
    id: (trip?.id as string) || null,
    startDate: (trip?.start_date as string) || null,
    endDate: (trip?.end_date as string) || null,
  };
}

function assemblePostCompletionContext(args: {
  input: PostCompletionInput;
  bookingData: Record<string, unknown> | null;
  brandingResult: BrandingResult;
}): PostCompletionContext {
  const tripInfo = extractTripInfo(args.bookingData);
  return {
    input: args.input,
    bookingPilgrims: (args.bookingData?.booking_pilgrims as BookingPilgrimRecord[]) || [],
    tripName: tripInfo.name,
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
  await supabase.from('org_alerts').insert({
    organization_id: input.organizationId,
    trip_id: input.tripId,
    booking_id: input.bookingId,
    category: 'operational',
    urgency: 'medium',
    title: 'Speciale zorg: Rolstoel',
    message: `Rolstoel nodig voor: ${names}. Regel assistentie op locatie.`,
    action_link: `/dashboard/organisator/boekingen/${input.bookingId}`,
    is_resolved: false,
  });
}

// --- Draft document migration ---

async function migrateDraftDocuments(context: PostCompletionContext): Promise<void> {
  const candidates = collectPilgrimsWithDraftDocuments(context.bookingPilgrims);
  if (!candidates.length) {
    return;
  }

  const supabase = getSupabaseAdmin();
  await Promise.all(candidates.map((pilgrim) => migrateSingleDraftDocument(supabase, pilgrim)));
}

interface PilgrimWithDraftDoc {
  id: string;
  pilgrim_id: string;
  passport_document_url: string;
}

function collectPilgrimsWithDraftDocuments(
  bookingPilgrims: BookingPilgrimRecord[],
): PilgrimWithDraftDoc[] {
  const result: PilgrimWithDraftDoc[] = [];
  for (const bp of bookingPilgrims) {
    if (!bp.passport_document_url) {
      continue;
    }
    if (!bp.pilgrim_id) {
      continue;
    }
    result.push({
      id: bp.id,
      pilgrim_id: bp.pilgrim_id,
      passport_document_url: bp.passport_document_url,
    });
  }
  return result;
}

async function migrateSingleDraftDocument(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  pilgrim: PilgrimWithDraftDoc,
): Promise<void> {
  const draftPath = extractDraftPath(pilgrim.passport_document_url);
  if (!draftPath) {
    return;
  }

  const finalPath = buildFinalDocumentPath({
    pilgrimId: pilgrim.pilgrim_id,
    draftPath,
  });

  const moved = await moveDraftToFinal({ supabase, draftPath, finalPath });
  if (!moved) {
    return;
  }

  const finalUrl = getFinalDocumentUrl(supabase, finalPath);

  const recordCreated = await createPilgrimDocumentRecord({
    supabase,
    pilgrimId: pilgrim.pilgrim_id,
    fileName: draftPath.split('/').pop() || `passport_${Date.now()}.pdf`,
    documentUrl: finalUrl,
  });
  if (!recordCreated) {
    return;
  }

  await clearPilgrimDraftUrl(supabase, pilgrim.id);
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
}): Promise<boolean> {
  const { error } = await input.supabase
    .from('pilgrim_documents')
    .insert({
      pilgrim_id: input.pilgrimId,
      document_name: input.fileName,
      document_url: input.documentUrl,
      document_type: 'passport',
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
  bookingPilgrimId: string,
): Promise<void> {
  await supabase
    .from('booking_pilgrims')
    .update({ passport_document_url: null })
    .eq('id', bookingPilgrimId);
}

// --- Pilgrim activation ---

async function activatePilgrims(context: PostCompletionContext): Promise<void> {
  if (!context.bookingPilgrims.length) {
    return;
  }

  await Promise.all(
    context.bookingPilgrims.map((pilgrim) =>
      processSinglePilgrimActivation({
        pilgrim,
        organizationId: context.input.organizationId,
        bookingId: context.input.bookingId,
        tripName: context.tripName,
        tripStartDate: context.tripStartDate,
        tripEndDate: context.tripEndDate,
        tripId: context.tripId,
        branding: context.branding,
      }),
    ),
  );
}

interface BookingPilgrimRecord {
  id: string;
  type: string;
  first_name: string;
  last_name: string;
  email: string | null;
  pilgrim_id: string | null;
  passport_document_url: string | null;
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
        id, type, first_name, last_name, email, pilgrim_id, passport_document_url,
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
  organizationId: string;
  bookingId: string;
  tripName: string;
  tripStartDate: string | null;
  tripEndDate: string | null;
  tripId: string | null;
  branding: EmailBranding;
}

async function processSinglePilgrimActivation(input: PilgrimActivationInput): Promise<void> {
  if (!input.pilgrim.pilgrim_id) {
    return;
  }

  const email = resolvePilgrimEmail(input.pilgrim);
  if (!email) {
    return;
  }

  const userRecord = await findPilgrimUserRecord({
    pilgrimId: input.pilgrim.pilgrim_id,
    organizationId: input.organizationId,
  });
  if (!userRecord) {
    return;
  }

  await updatePilgrimStatus(userRecord.id, input.organizationId);
  const isActive = await checkUserIsActive(userRecord.id);

  const emailTask = isActive
    ? sendActivationEmail({
        email,
        firstName: input.pilgrim.first_name,
        tripName: input.tripName,
        tripStartDate: input.tripStartDate,
        tripEndDate: input.tripEndDate,
        organizationId: input.organizationId,
        branding: input.branding,
      })
    : Promise.resolve();

  const passportTask = maybeCreatePassportExpiryAlert(input);
  const visaTask = createVisaAlertForPilgrim(input);

  await Promise.all([emailTask, passportTask, visaTask]);
}

async function maybeCreatePassportExpiryAlert(input: PilgrimActivationInput): Promise<void> {
  if (!input.tripEndDate || !input.pilgrim.pilgrim_id) {
    return;
  }
  const expiryDate = input.pilgrim.pilgrims?.passport_expiry_date;
  if (!expiryDate) {
    return;
  }
  if (!isPassportExpiringSoon({ expiryDate, tripEndDate: input.tripEndDate })) {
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
  if (!email || !input.tripEndDate) {
    return;
  }
  const PASSPORT_VALIDITY_MONTHS = 6;
  const requiredDate = new Date(input.tripEndDate);
  requiredDate.setMonth(requiredDate.getMonth() + PASSPORT_VALIDITY_MONTHS);
  await sendBrandedPassportExpiryAlert({
    to: email,
    pilgrimName,
    tripName: input.tripName,
    passportExpiryDate: formatDateNL(expiryDate),
    requiredExpiryDate: formatDateNL(requiredDate.toISOString()),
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
  await supabase.from('org_alerts').insert({
    organization_id: input.organizationId,
    trip_id: input.tripId,
    booking_id: input.bookingId,
    pilgrim_id: input.pilgrim.pilgrim_id,
    category: 'operational',
    urgency: 'medium',
    title: 'Visum aanvraag starten',
    message: `Gegevens compleet voor pelgrim ${fullName}. Start de visumprocedure.`,
    action_link: `/dashboard/organisator/pelgrims/${input.pilgrim.pilgrim_id}`,
    is_resolved: false,
  });
}

function resolvePilgrimEmail(pilgrim: BookingPilgrimRecord): string | null {
  const raw = ((pilgrim.pilgrims as Record<string, unknown>)?.email as string) || pilgrim.email;
  return raw?.trim() || null;
}

interface UserRecord {
  id: string;
  status: string;
}

async function findPilgrimUserRecord(input: {
  pilgrimId: string;
  organizationId: string;
}): Promise<UserRecord | null> {
  const supabase = getSupabaseAdmin();
  const { data: pilgrimRecord } = await supabase
    .from('pilgrims')
    .select('auth_user_id')
    .eq('id', input.pilgrimId)
    .single();

  if (!pilgrimRecord?.auth_user_id) {
    return null;
  }

  const { data: userRecord } = await supabase
    .from('users')
    .select('id, status')
    .eq('auth_user_id', pilgrimRecord.auth_user_id)
    .eq('organization_id', input.organizationId)
    .single();

  return userRecord as UserRecord | null;
}

async function updatePilgrimStatus(userId: string, organizationId: string): Promise<void> {
  const supabase = getSupabaseAdmin();
  await supabase.rpc('update_pilgrim_status_for_user', {
    p_user_id: userId,
    p_organization_id: organizationId,
  });
}

async function checkUserIsActive(userId: string): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  const { data } = await supabase.from('users').select('status').eq('id', userId).single();
  return data?.status === 'active';
}

// --- Activation email ---

export function buildPilgrimActivationEmailPayload(input: {
  email: string;
  firstName: string;
  tripName: string;
  tripStartDate: string | null;
  tripEndDate: string | null;
  activationLink: string;
  organizationId: string;
  branding: EmailBranding;
}): Parameters<typeof sendBrandedActivationEmail>[0] {
  return {
    to: input.email,
    firstName: input.firstName || 'Beste klant',
    tripName: input.tripName,
    tripStartDate: formatDateDutch(input.tripStartDate) || undefined,
    tripEndDate: formatDateDutch(input.tripEndDate) || undefined,
    activationLink: input.activationLink,
    branding: input.branding,
    ccOrganization: true,
    organizationId: input.organizationId,
    isOrganizer: false,
  };
}

async function sendActivationEmail(input: {
  email: string;
  firstName: string;
  tripName: string;
  tripStartDate: string | null;
  tripEndDate: string | null;
  organizationId: string;
  branding: EmailBranding;
}): Promise<void> {
  const activationLink = await generateActivationLink(input.email);
  if (!activationLink) {
    return;
  }

  await sendBrandedActivationEmail(
    buildPilgrimActivationEmailPayload({
      email: input.email,
      firstName: input.firstName,
      tripName: input.tripName,
      tripStartDate: input.tripStartDate,
      tripEndDate: input.tripEndDate,
      activationLink,
      organizationId: input.organizationId,
      branding: input.branding,
    }),
  );
}

async function generateActivationLink(email: string): Promise<string | null> {
  const supabase = getSupabaseAdmin();
  const siteUrl =
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL?.replace('/supabase', '') ||
    'https://rihlaah.com';

  const { data, error } = await supabase.auth.admin.generateLink({
    type: 'recovery',
    email,
    options: { redirectTo: `${siteUrl}/reset-password` },
  });

  if (error || !data?.properties?.action_link) {
    return null;
  }
  return data.properties.action_link;
}

// --- Passport expiry check ---

function isPassportExpiringSoon(input: { expiryDate: string; tripEndDate: string }): boolean {
  const tripEnd = new Date(input.tripEndDate);
  tripEnd.setHours(0, 0, 0, 0);
  const required = new Date(tripEnd);
  const PASSPORT_VALIDITY_MONTHS = 6;
  required.setMonth(required.getMonth() + PASSPORT_VALIDITY_MONTHS);

  const expiry = new Date(input.expiryDate);
  expiry.setHours(0, 0, 0, 0);
  return expiry <= required;
}

async function createPassportExpiryAlert(input: {
  supabase: ReturnType<typeof getSupabaseAdmin>;
  organizationId: string;
  tripId: string;
  bookingId: string;
  pilgrimId: string;
  pilgrimName: string;
  tripName: string;
}): Promise<void> {
  await input.supabase.from('org_alerts').insert({
    organization_id: input.organizationId,
    trip_id: input.tripId,
    booking_id: input.bookingId,
    pilgrim_id: input.pilgrimId,
    category: 'documentation',
    urgency: 'high',
    title: 'Paspoort risico (Early Warning)',
    message: `Pelgrim ${input.pilgrimName} heeft zojuist gegevens ingevuld. Het paspoort verloopt echter binnen 6 maanden na terugkomst van reis: ${input.tripName}.`,
    action_link: `/dashboard/organisator/pelgrims/${input.pilgrimId}`,
    is_resolved: false,
  });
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
