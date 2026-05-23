import { getOrganizationBranding } from '@/lib/actions/branding';
import { sendBrandedActivationEmail } from '@/lib/email';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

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

async function enrichPilgrimsWithAuth(input: {
  pilgrims: PilgrimCompletionData[];
  organizationId: string;
}): Promise<PilgrimCompletionData[]> {
  return Promise.all(
    input.pilgrims.map((pilgrim) =>
      enrichSinglePilgrim({ pilgrim, organizationId: input.organizationId }),
    ),
  );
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

function normalizeMedicalConditions(
  conditions: string[] | string | null | undefined,
): string[] | string | null {
  if (Array.isArray(conditions)) {
    return conditions;
  }
  if (conditions) {
    return conditions;
  }
  return null;
}

async function enrichPilgrimWithAuthUser(input: {
  enriched: PilgrimCompletionData;
  email: string;
  organizationId: string;
}): Promise<void> {
  const authUserId = await findOrCreateAuthUser(input.email);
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

async function findOrCreateAuthUser(email: string): Promise<string> {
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
  return findAuthUserBySlowScan(email);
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
  let page = 0;
  const perPage = 1000;

  while (true) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage });
    if (error) {
      break;
    }

    const found = data.users.find((user) => user.email === email);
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

async function ensurePublicUser(input: EnsurePublicUserInput): Promise<void> {
  const supabase = getSupabaseAdmin();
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

  await createPublicUserIfPossible({ ...input, supabase });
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

async function createPublicUserIfPossible(
  input: EnsurePublicUserInput & { supabase: ReturnType<typeof getSupabaseAdmin> },
): Promise<void> {
  const isAuthIdTaken = await checkAuthUserIdTaken(input.authUserId);
  if (isAuthIdTaken) {
    return;
  }

  await insertPublicUser(input);
}

async function checkAuthUserIdTaken(authUserId: string): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('users')
    .select('id')
    .eq('auth_user_id', authUserId)
    .maybeSingle();

  if (error && error.code !== 'PGRST116') {
    return false;
  }
  return Boolean(data);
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
  const isDuplicate =
    error.code === '23505' ||
    error.message.includes('unique_user_email_per_org') ||
    error.message.includes('duplicate key');

  if (isDuplicate) {
    const found = await findExistingPublicUser({
      organizationId: input.organizationId,
      email: input.email,
    });
    if (found) {
      return;
    }
  }
  throw new BookingRpcError(`Failed to create public user: ${error.message}`);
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

async function runPostCompletionTasks(input: PostCompletionInput): Promise<void> {
  await Promise.all([
    createWheelchairAlertIfNeeded(input),
    migrateDraftDocuments(input.bookingId),
    activatePilgrims(input),
    updateDocumentVerificationStatus(input.bookingId),
  ]);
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

async function migrateDraftDocuments(bookingId: string): Promise<void> {
  const supabase = getSupabaseAdmin();
  const pilgrims = await fetchPilgrimsWithDraftDocuments(supabase, bookingId);
  if (!pilgrims.length) {
    return;
  }

  await Promise.all(pilgrims.map((pilgrim) => migrateSingleDraftDocument(supabase, pilgrim)));
}

interface PilgrimWithDraftDoc {
  id: string;
  pilgrim_id: string;
  passport_document_url: string;
}

async function fetchPilgrimsWithDraftDocuments(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  bookingId: string,
): Promise<PilgrimWithDraftDoc[]> {
  const { data, error } = await supabase
    .from('booking_pilgrims')
    .select('id, pilgrim_id, passport_document_url')
    .eq('booking_id', bookingId)
    .not('passport_document_url', 'is', null);

  if (error) {
    console.error('[process-completion] fetchPilgrimsWithDraftDocuments query failed', error);
    return [];
  }
  const filtered = (data || []).filter((bp): bp is PilgrimWithDraftDoc =>
    Boolean(bp.passport_document_url && bp.pilgrim_id),
  );
  const dropped = (data || []).length - filtered.length;
  if (dropped > 0) {
    console.error('[process-completion] dropped booking_pilgrims rows with null pilgrim_id', {
      bookingId,
      dropped,
    });
  }
  return filtered;
}

async function migrateSingleDraftDocument(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  pilgrim: PilgrimWithDraftDoc,
): Promise<void> {
  const draftPath = extractDraftPath(pilgrim.passport_document_url);
  if (!draftPath) {
    console.error('[process-completion] extractDraftPath returned null', {
      bookingPilgrimId: pilgrim.id,
      url: pilgrim.passport_document_url,
    });
    return;
  }

  const fileData = await downloadDraftFile(supabase, draftPath);
  if (!fileData) {
    return;
  }

  const finalPath = buildFinalDocumentPath({
    pilgrimId: pilgrim.pilgrim_id,
    draftPath,
  });

  const uploaded = await uploadFinalDocument({
    supabase,
    finalPath,
    fileData,
  });
  if (!uploaded) {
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

  await cleanupDraftFile(supabase, draftPath);
  await clearPilgrimDraftUrl(supabase, pilgrim.id);
}

function extractDraftPath(url: string): string | null {
  const parts = url.split('/pilgrim-documents/');
  if (parts.length < 2) {
    return null;
  }
  const path = parts[1];
  return path.startsWith('drafts/') ? path : null;
}

async function downloadDraftFile(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  draftPath: string,
): Promise<Blob | null> {
  const { data, error } = await supabase.storage.from('pilgrim-documents').download(draftPath);
  if (error || !data) {
    console.error('[process-completion] draft download failed', { draftPath, error });
    return null;
  }
  return data;
}

function buildFinalDocumentPath(input: { pilgrimId: string; draftPath: string }): string {
  const fileName = input.draftPath.split('/').pop() || `passport_${Date.now()}.pdf`;
  return `${input.pilgrimId}_${Date.now()}_${fileName}`;
}

async function uploadFinalDocument(input: {
  supabase: ReturnType<typeof getSupabaseAdmin>;
  finalPath: string;
  fileData: Blob;
}): Promise<boolean> {
  const arrayBuffer = await input.fileData.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  const { error } = await input.supabase.storage
    .from('pilgrim-documents')
    .upload(input.finalPath, buffer, {
      contentType: input.fileData.type || 'application/pdf',
      upsert: false,
    });

  if (error) {
    console.error('[process-completion] final document upload failed', {
      finalPath: input.finalPath,
      error,
    });
  }
  return !error;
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
    console.error('[process-completion] pilgrim_documents insert failed', {
      pilgrimId: input.pilgrimId,
      fileName: input.fileName,
      error,
    });
    await input.supabase.storage
      .from('pilgrim-documents')
      .remove([input.documentUrl.split('/pilgrim-documents/').pop() || '']);
    return false;
  }
  return true;
}

async function cleanupDraftFile(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  draftPath: string,
): Promise<void> {
  await supabase.storage.from('pilgrim-documents').remove([draftPath]);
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

async function activatePilgrims(input: PostCompletionInput): Promise<void> {
  const supabase = getSupabaseAdmin();
  const bookingData = await fetchBookingWithPilgrims(supabase, input.bookingId);
  if (!bookingData) {
    return;
  }

  const orgData = await fetchOrganizationData(supabase, input.organizationId);
  const tripName =
    ((bookingData.trip as Record<string, unknown>)?.trip_name as string) || 'uw reis';
  const allPilgrims = (bookingData.booking_pilgrims as BookingPilgrimRecord[]) || [];

  await Promise.all(
    allPilgrims.map((pilgrim) =>
      processSinglePilgrimActivation({
        pilgrim,
        organizationId: input.organizationId,
        bookingId: input.bookingId,
        tripName,
        bookingData,
        orgData,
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
        id, type, first_name, last_name, email, pilgrim_id,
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

interface OrganizationData {
  company_name: string;
  email: string;
  phone: string;
}

async function fetchOrganizationData(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  organizationId: string,
): Promise<OrganizationData | null> {
  const { data } = await supabase
    .from('organizations')
    .select('company_name, email, phone')
    .eq('id', organizationId)
    .single();

  return data as OrganizationData | null;
}

interface PilgrimActivationInput {
  pilgrim: BookingPilgrimRecord;
  organizationId: string;
  bookingId: string;
  tripName: string;
  bookingData: Record<string, unknown>;
  orgData: OrganizationData | null;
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
        organizationId: input.organizationId,
      })
    : Promise.resolve();

  const passportTask = checkPassportExpiry({
    pilgrimId: input.pilgrim.pilgrim_id,
    pilgrimFirstName: input.pilgrim.first_name,
    pilgrimLastName: input.pilgrim.last_name,
    bookingData: input.bookingData,
    organizationId: input.organizationId,
    bookingId: input.bookingId,
  });

  const visaTask = createVisaApplicationAlert({
    pilgrimId: input.pilgrim.pilgrim_id,
    pilgrimFirstName: input.pilgrim.first_name,
    pilgrimLastName: input.pilgrim.last_name,
    bookingData: input.bookingData,
    organizationId: input.organizationId,
    bookingId: input.bookingId,
  });

  await Promise.all([emailTask, passportTask, visaTask]);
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

async function sendActivationEmail(input: {
  email: string;
  firstName: string;
  tripName: string;
  organizationId: string;
}): Promise<void> {
  const activationLink = await generateActivationLink(input.email);
  if (!activationLink) {
    return;
  }

  const { branding } = await getOrganizationBranding(input.organizationId);

  await sendBrandedActivationEmail({
    to: input.email,
    firstName: input.firstName || 'Beste klant',
    tripName: input.tripName,
    activationLink,
    branding,
    ccOrganization: true,
    organizationId: input.organizationId,
  });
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

interface PassportCheckInput {
  pilgrimId: string;
  pilgrimFirstName: string;
  pilgrimLastName: string;
  bookingData: Record<string, unknown>;
  organizationId: string;
  bookingId: string;
}

async function checkPassportExpiry(input: PassportCheckInput): Promise<void> {
  const trip = input.bookingData.trip as Record<string, unknown> | null;
  if (!trip?.end_date) {
    return;
  }

  const supabase = getSupabaseAdmin();
  const { data } = await supabase
    .from('pilgrims')
    .select('passport_expiry_date, first_name, last_name')
    .eq('id', input.pilgrimId)
    .single();

  if (!data?.passport_expiry_date) {
    return;
  }

  const isExpiringSoon = isPassportExpiringSoon({
    expiryDate: data.passport_expiry_date as string,
    tripEndDate: trip.end_date as string,
  });

  if (!isExpiringSoon) {
    return;
  }

  const pilgrimName = buildPilgrimName({
    dbFirst: data.first_name as string,
    dbLast: data.last_name as string,
    fallbackFirst: input.pilgrimFirstName,
    fallbackLast: input.pilgrimLastName,
  });

  await createPassportExpiryAlert({
    supabase,
    organizationId: input.organizationId,
    tripId: trip.id as string,
    bookingId: input.bookingId,
    pilgrimId: input.pilgrimId,
    pilgrimName,
    tripName: (trip.trip_name as string) || 'uw reis',
  });
}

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

function buildPilgrimName(input: {
  dbFirst: string;
  dbLast: string;
  fallbackFirst: string;
  fallbackLast: string;
}): string {
  const first = input.dbFirst || input.fallbackFirst || '';
  const last = input.dbLast || input.fallbackLast || '';
  return `${first} ${last}`.trim();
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

// --- Visa application alert ---

interface VisaAlertInput {
  pilgrimId: string;
  pilgrimFirstName: string;
  pilgrimLastName: string;
  bookingData: Record<string, unknown>;
  organizationId: string;
  bookingId: string;
}

async function createVisaApplicationAlert(input: VisaAlertInput): Promise<void> {
  const supabase = getSupabaseAdmin();
  const trip = input.bookingData.trip as Record<string, unknown> | null;

  const fullName = await resolvePilgrimFullName({
    pilgrimId: input.pilgrimId,
    fallbackFirst: input.pilgrimFirstName,
    fallbackLast: input.pilgrimLastName,
  });
  if (!fullName) {
    return;
  }

  await supabase.from('org_alerts').insert({
    organization_id: input.organizationId,
    trip_id: (trip?.id as string) || null,
    booking_id: input.bookingId,
    pilgrim_id: input.pilgrimId,
    category: 'operational',
    urgency: 'medium',
    title: 'Visum aanvraag starten',
    message: `Gegevens compleet voor pelgrim ${fullName}. Start de visumprocedure.`,
    action_link: `/dashboard/organisator/pelgrims/${input.pilgrimId}`,
    is_resolved: false,
  });
}

async function resolvePilgrimFullName(input: {
  pilgrimId: string;
  fallbackFirst: string;
  fallbackLast: string;
}): Promise<string | null> {
  const supabase = getSupabaseAdmin();
  const { data } = await supabase
    .from('pilgrims')
    .select('first_name, last_name')
    .eq('id', input.pilgrimId)
    .single();

  const first = data?.first_name || input.fallbackFirst || '';
  const last = data?.last_name || input.fallbackLast || '';
  const full = `${first} ${last}`.trim();
  return full || null;
}

// --- Document verification status ---

async function updateDocumentVerificationStatus(bookingId: string): Promise<void> {
  const supabase = getSupabaseAdmin();
  const pilgrimIds = await fetchBookingPilgrimIds(supabase, bookingId);
  if (!pilgrimIds.length) {
    return;
  }

  await supabase
    .from('pilgrims')
    .update({
      document_verification_status: 'Complete',
      updated_at: new Date().toISOString(),
    })
    .in('id', pilgrimIds);
}

async function fetchBookingPilgrimIds(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  bookingId: string,
): Promise<string[]> {
  const { data } = await supabase
    .from('booking_pilgrims')
    .select('pilgrim_id')
    .eq('booking_id', bookingId)
    .not('pilgrim_id', 'is', null);

  if (!data) {
    return [];
  }
  return data.map((bp) => bp.pilgrim_id).filter(Boolean) as string[];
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
