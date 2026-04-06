import { getOrganizationBranding } from '@/lib/actions/branding';
import { sendBrandedActivationEmail } from '@/lib/email';
import {
  checkPassportEarlyWarning,
  createVisaApplicationAlert,
  createWheelchairAlert,
} from '@/lib/services/booking/completion-alert-service';
import {
  type EnrichedPilgrim,
  enrichPilgrims,
} from '@/lib/services/booking/completion-enrichment-service';
import { markDocumentsComplete } from '@/lib/services/document/document-status-service';
import { migrateDraftDocuments } from '@/lib/services/storage/document-migration-service';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { SupabaseClient } from '@supabase/supabase-js';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const HTTP_BAD_REQUEST = 400;
const HTTP_CONFLICT = 409;
const HTTP_INTERNAL = 500;

// ---------------------------------------------------------------------------
// Error classes
// ---------------------------------------------------------------------------

export class CompletionTokenError extends Error {
  statusCode: number;
  constructor(message: string, statusCode: number) {
    super(message);
    this.name = 'CompletionTokenError';
    this.statusCode = statusCode;
  }
}

export class CompletionRpcError extends Error {
  statusCode: number;
  constructor(message: string, statusCode: number) {
    super(message);
    this.name = 'CompletionRpcError';
    this.statusCode = statusCode;
  }
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface TokenContext {
  bookingId: string;
  organisationId: string;
  bookingVersion: number | null;
  tripId: string | null;
}

interface RpcResult {
  booking_id: string;
  booking_number: string;
  pilgrims_processed: number;
  version: number;
}

export interface CompletionResult {
  bookingId: string;
  bookingNumber: string;
  pilgrimsProcessed: number;
  version: number;
}

interface CompletionParams {
  token: string;
  pilgrims: Record<string, unknown>[];
}

interface BookingPilgrimForActivation {
  id: string;
  type: string;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  pilgrim_id: string | null;
  pilgrims: { email: string | null; paspoort_vervaldatum: string | null } | null;
}

interface TripInfo {
  id: string;
  reisnaam: string | null;
  startdatum: string | null;
  einddatum: string | null;
}

// ---------------------------------------------------------------------------
// Token validation
// ---------------------------------------------------------------------------

async function validateToken(supabase: SupabaseClient, token: string): Promise<TokenContext> {
  const { data, error } = await supabase
    .from('booking_completion_tokens')
    .select(
      `
      booking_id,
      expires_at,
      used_at,
      bookings!inner(
        organisation_id,
        version,
        trip_id
      )
    `,
    )
    .eq('token', token)
    .single();

  if (error || !data) {
    throw new CompletionTokenError('Invalid or expired token', HTTP_BAD_REQUEST);
  }

  if (data.used_at) {
    throw new CompletionTokenError('Token has already been used', HTTP_BAD_REQUEST);
  }

  if (new Date(data.expires_at) < new Date()) {
    throw new CompletionTokenError('Token has expired', HTTP_BAD_REQUEST);
  }

  const bookings = data.bookings as Record<string, unknown>;

  return {
    bookingId: data.booking_id,
    organisationId: bookings.organisation_id as string,
    bookingVersion: (bookings.version as number) ?? null,
    tripId: (bookings.trip_id as string) ?? null,
  };
}

// ---------------------------------------------------------------------------
// RPC call
// ---------------------------------------------------------------------------

function mapRpcErrorToResponse(message: string): CompletionRpcError {
  if (message.includes('Token')) {
    return new CompletionRpcError(message, HTTP_BAD_REQUEST);
  }
  if (message.includes('Version mismatch')) {
    return new CompletionRpcError(
      'Booking was modified concurrently. Please refresh and try again.',
      HTTP_CONFLICT,
    );
  }
  if (message.includes('BOOKING_PILGRIM_COUNT_MISMATCH')) {
    return new CompletionRpcError(
      'Number of provided pilgrims does not match the booking. Please provide data for all pilgrims.',
      HTTP_BAD_REQUEST,
    );
  }
  if (message.includes('ROOM_TYPE_BOOKED_MISMATCH')) {
    return new CompletionRpcError(
      'Room type mismatch detected. Please contact support.',
      HTTP_BAD_REQUEST,
    );
  }
  return new CompletionRpcError(`Failed to complete booking: ${message}`, HTTP_INTERNAL);
}

interface CallRpcParams {
  supabase: SupabaseClient;
  token: string;
  enrichedPilgrims: EnrichedPilgrim[];
  expectedVersion: number | null;
}

async function callCompletionRpc(params: CallRpcParams): Promise<RpcResult> {
  const { data, error } = await params.supabase.rpc('rpc_complete_booking_with_pilgrims', {
    p_token: params.token,
    p_pilgrims_data: params.enrichedPilgrims,
    p_expected_version: params.expectedVersion,
  });

  if (error) {
    throw mapRpcErrorToResponse(error.message ?? 'Unknown error');
  }

  if (!data || data.length === 0) {
    throw new CompletionRpcError('No result returned from completion RPC', HTTP_INTERNAL);
  }

  return data[0] as RpcResult;
}

// ---------------------------------------------------------------------------
// Activation email flow
// ---------------------------------------------------------------------------

interface ActivationFlowParams {
  supabase: SupabaseClient;
  bookingId: string;
  organisationId: string;
}

async function fetchBookingForActivation(
  params: ActivationFlowParams,
): Promise<{ pilgrims: BookingPilgrimForActivation[]; trip: TripInfo | null } | null> {
  const { data, error } = await params.supabase
    .from('bookings')
    .select(
      `
      id,
      trip_id,
      trip:trips!left(id, reisnaam, startdatum, einddatum),
      booking_pilgrims!inner(
        id, type, first_name, last_name, email, pilgrim_id,
        pilgrims!left(email, paspoort_vervaldatum)
      )
    `,
    )
    .eq('id', params.bookingId)
    .single();

  if (error) {
    console.error('[completion] Error fetching booking for activation:', error);
    return null;
  }

  return {
    pilgrims: (data.booking_pilgrims ?? []) as unknown as BookingPilgrimForActivation[],
    trip: (data.trip as unknown as TripInfo) ?? null,
  };
}

function resolvePilgrimEmail(pilgrim: BookingPilgrimForActivation): string | null {
  const rawEmail = pilgrim.pilgrims?.email || pilgrim.email;
  return rawEmail?.trim() || null;
}

interface SendActivationParams {
  supabase: SupabaseClient;
  pilgrim: BookingPilgrimForActivation;
  email: string;
  organisationId: string;
  tripName: string;
}

async function findAuthUserIdForPilgrim(
  supabase: SupabaseClient,
  pilgrimId: string,
): Promise<string | null> {
  const { data, error } = await supabase
    .from('pilgrims')
    .select('auth_user_id')
    .eq('id', pilgrimId)
    .single();

  if (error || !data?.auth_user_id) {
    return null;
  }

  return data.auth_user_id as string;
}

interface UserStatusResult {
  userId: string;
  status: string;
}

async function updateAndGetUserStatus(
  supabase: SupabaseClient,
  authUserId: string,
  organisationId: string,
): Promise<UserStatusResult | null> {
  const { data: userRecord, error: userError } = await supabase
    .from('users')
    .select('id, status')
    .eq('auth_user_id', authUserId)
    .eq('organisatie_id', organisationId)
    .single();

  if (userError || !userRecord) {
    return null;
  }

  await supabase.rpc('update_pilgrim_status_for_user', {
    p_user_id: userRecord.id,
    p_organisatie_id: organisationId,
  });

  const { data: updated } = await supabase
    .from('users')
    .select('status')
    .eq('id', userRecord.id)
    .single();

  if (!updated) {
    return null;
  }

  return { userId: userRecord.id, status: updated.status as string };
}

async function generateAndSendActivation(params: SendActivationParams): Promise<void> {
  const siteUrl =
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL?.replace('/supabase', '') ||
    'https://rihlaah.com';

  const redirectUrl = `${siteUrl}/reset-password`;

  const { data: linkData, error: linkError } = await params.supabase.auth.admin.generateLink({
    type: 'recovery',
    email: params.email,
    options: { redirectTo: redirectUrl },
  });

  if (linkError || !linkData?.properties?.action_link) {
    console.error('[completion] Error generating activation link:', linkError);
    return;
  }

  const { branding } = await getOrganizationBranding(params.organisationId);

  await sendBrandedActivationEmail({
    to: params.email,
    firstName: params.pilgrim.first_name || 'Beste klant',
    tripName: params.tripName,
    activationLink: linkData.properties.action_link,
    branding,
    ccOrganisation: true,
    organisationId: params.organisationId,
  });
}

async function processActivationForPilgrim(params: SendActivationParams): Promise<void> {
  if (!params.pilgrim.pilgrim_id) {
    return;
  }

  const authUserId = await findAuthUserIdForPilgrim(params.supabase, params.pilgrim.pilgrim_id);
  if (!authUserId) {
    return;
  }

  const result = await updateAndGetUserStatus(params.supabase, authUserId, params.organisationId);
  if (!result || result.status !== 'actief') {
    return;
  }

  await generateAndSendActivation(params);
}

// ---------------------------------------------------------------------------
// Post-completion side effects
// ---------------------------------------------------------------------------

interface AlertContext {
  organisationId: string;
  tripId: string | null;
  bookingId: string;
}

interface PostCompletionAlertParams {
  alertContext: AlertContext;
  enrichedPilgrims: EnrichedPilgrim[];
  trip: TripInfo | null;
  bookingPilgrims: BookingPilgrimForActivation[];
}

async function runPostCompletionAlerts(params: PostCompletionAlertParams): Promise<void> {
  try {
    await createWheelchairAlert(params.alertContext, params.enrichedPilgrims);
  } catch (error) {
    console.error('[completion] Wheelchair alert failed:', error);
  }

  for (const pilgrim of params.bookingPilgrims) {
    if (!pilgrim.pilgrim_id) {
      continue;
    }

    const pilgrimRef = {
      pilgrim_id: pilgrim.pilgrim_id,
      first_name: pilgrim.first_name,
      last_name: pilgrim.last_name,
    };

    try {
      if (params.trip) {
        await checkPassportEarlyWarning(params.alertContext, pilgrimRef, params.trip);
      }
    } catch (error) {
      console.error('[completion] Passport alert failed:', error);
    }

    try {
      await createVisaApplicationAlert(params.alertContext, pilgrimRef);
    } catch (error) {
      console.error('[completion] Visa alert failed:', error);
    }
  }
}

interface ActivationEmailFlowParams {
  supabase: SupabaseClient;
  organisationId: string;
  bookingPilgrims: BookingPilgrimForActivation[];
  tripName: string;
}

async function runActivationEmailFlow(params: ActivationEmailFlowParams): Promise<void> {
  for (const pilgrim of params.bookingPilgrims) {
    const email = resolvePilgrimEmail(pilgrim);
    if (!email) {
      continue;
    }

    try {
      await processActivationForPilgrim({
        supabase: params.supabase,
        pilgrim,
        email,
        organisationId: params.organisationId,
        tripName: params.tripName,
      });
    } catch (error) {
      console.error(`[completion] Activation failed for ${email}:`, error);
    }
  }
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Orchestrates the full booking completion flow:
 * 1. Validate token
 * 2. Enrich pilgrims (create auth/public users)
 * 3. Call RPC to complete booking
 * 4. Side effects: alerts, migration, activation emails, doc status
 */
export async function processCompletion(params: CompletionParams): Promise<CompletionResult> {
  const supabase = getSupabaseAdmin();

  const context = await validateToken(supabase, params.token);

  const enrichedPilgrims = await enrichPilgrims({
    pilgrims: params.pilgrims as Record<string, unknown>[],
    organisationId: context.organisationId,
  });

  const rpcResult = await callCompletionRpc({
    supabase,
    token: params.token,
    enrichedPilgrims,
    expectedVersion: context.bookingVersion,
  });

  // Non-critical side effects — errors logged but don't fail the request
  await runSideEffects({
    supabase,
    tokenContext: context,
    rpcResult,
    enrichedPilgrims,
  });

  return {
    bookingId: rpcResult.booking_id,
    bookingNumber: rpcResult.booking_number,
    pilgrimsProcessed: rpcResult.pilgrims_processed,
    version: rpcResult.version,
  };
}

interface SideEffectParams {
  supabase: SupabaseClient;
  tokenContext: TokenContext;
  rpcResult: RpcResult;
  enrichedPilgrims: EnrichedPilgrim[];
}

async function runSideEffects(params: SideEffectParams): Promise<void> {
  const { supabase, tokenContext, rpcResult, enrichedPilgrims } = params;
  const bookingId = rpcResult.booking_id;

  const alertContext: AlertContext = {
    organisationId: tokenContext.organisationId,
    tripId: tokenContext.tripId,
    bookingId,
  };

  await safeMigrateDrafts(bookingId);

  const bookingData = await fetchBookingForActivation({
    supabase,
    bookingId,
    organisationId: tokenContext.organisationId,
  });

  if (bookingData) {
    await safeRunAlerts(alertContext, enrichedPilgrims, bookingData);
    await safeRunActivations(supabase, tokenContext.organisationId, bookingData);
  }

  await safeMarkDocumentsComplete(bookingId);
}

async function safeMigrateDrafts(bookingId: string): Promise<void> {
  try {
    await migrateDraftDocuments(bookingId);
  } catch (error) {
    console.error('[completion] Draft migration failed:', error);
  }
}

interface BookingDataResult {
  pilgrims: BookingPilgrimForActivation[];
  trip: TripInfo | null;
}

async function safeRunAlerts(
  alertContext: AlertContext,
  enrichedPilgrims: EnrichedPilgrim[],
  bookingData: BookingDataResult,
): Promise<void> {
  try {
    await runPostCompletionAlerts({
      alertContext,
      enrichedPilgrims,
      trip: bookingData.trip,
      bookingPilgrims: bookingData.pilgrims,
    });
  } catch (error) {
    console.error('[completion] Alerts failed:', error);
  }
}

async function safeRunActivations(
  supabase: SupabaseClient,
  organisationId: string,
  bookingData: BookingDataResult,
): Promise<void> {
  try {
    const tripName = bookingData.trip?.reisnaam || 'uw reis';
    await runActivationEmailFlow({
      supabase,
      organisationId,
      bookingPilgrims: bookingData.pilgrims,
      tripName,
    });
  } catch (error) {
    console.error('[completion] Activation email flow failed:', error);
  }
}

async function safeMarkDocumentsComplete(bookingId: string): Promise<void> {
  try {
    await markDocumentsComplete(bookingId);
  } catch (error) {
    console.error('[completion] Document status update failed:', error);
  }
}
