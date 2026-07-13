import { revalidatePath } from 'next/cache';

import { z } from 'zod';

import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { canAccessOrganization, getAuthenticatedOrganizer } from './organizer-auth';

import type { UpsertDiscountCodeResult } from '@/lib/actions/organizer/discount-code-types';
import type { DiscountCode, DiscountCodeFormData } from '@/lib/types';

const DISCOUNT_CODES_PATH = '/dashboard/organisator/boekingen/kortingscodes';
const MAX_CODE_LENGTH = 50;
const MIN_VALUE = 0.01;

const DUPLICATE_CODE_ERROR =
  'Naam van kortingscode reeds gebruikt door een actieve kortingscode. Verander de naam, of deactiveer de andere kortingscode.';

const DiscountCodeFormSchema = z.object({
  code: z
    .string()
    .min(1, 'Code is verplicht')
    .max(MAX_CODE_LENGTH, 'Code mag maximaal 50 karakters zijn')
    .refine((val) => !/\s/.test(val), 'Code mag geen spaties bevatten'),
  value: z.number().min(MIN_VALUE, 'Waarde moet groter zijn dan 0'),
  discount_type: z.enum(['fixed', 'percentage']),
  discount_scope: z.enum(['total', 'per_pax']),
  applies_to_all_trips: z.boolean(),
  is_active: z.boolean().optional().default(true),
  min_booking_amount: z.number().nullable().optional(),
  max_uses: z.number().int().positive().nullable().optional(),
  starts_at: z.string().nullable().optional(),
  expires_at: z.string().nullable().optional(),
  trip_ids: z.array(z.string().uuid()).optional(),
});

function isDuplicateCodeError(
  errorMessage: string | undefined,
  errorCode: string | undefined,
): boolean {
  return Boolean(
    errorMessage?.includes('DUPLICATE_ACTIVE_CODE') ||
    errorCode === '23505' ||
    errorMessage?.includes('Een actieve kortingscode met deze naam bestaat al'),
  );
}

function buildDiscountCodeData(params: {
  validatedData: z.infer<typeof DiscountCodeFormSchema>;
  organizationId: string;
}) {
  return {
    organization_id: params.organizationId,
    code: params.validatedData.code.trim().toUpperCase(),
    value: params.validatedData.value,
    discount_type: params.validatedData.discount_type,
    discount_scope: params.validatedData.discount_scope,
    applies_to_all_trips: params.validatedData.applies_to_all_trips,
    is_active: params.validatedData.is_active ?? true,
    min_booking_amount: params.validatedData.min_booking_amount || null,
    max_uses: params.validatedData.max_uses || null,
    starts_at: params.validatedData.starts_at || null,
    expires_at: params.validatedData.expires_at || null,
  };
}

async function updateExistingCode(
  codeData: ReturnType<typeof buildDiscountCodeData>,
  codeId: string,
): Promise<UpsertDiscountCodeResult> {
  const { data, error } = await getSupabaseAdmin()
    .from('discount_codes')
    .update(codeData)
    .eq('id', codeId)
    .eq('organization_id', codeData.organization_id)
    .select()
    .single();

  if (error) {
    if (isDuplicateCodeError(error.message, error.code)) {
      return { success: false, error: DUPLICATE_CODE_ERROR };
    }
    return { success: false, error: `Database error: ${error.message}` };
  }

  if (!data) {
    return { success: false, error: 'Kortingscode niet gevonden' };
  }

  await deleteOldTripRelationships(codeId);
  return { success: true, data: data as DiscountCode };
}

async function deleteOldTripRelationships(codeId: string): Promise<void> {
  const { error } = await getSupabaseAdmin()
    .from('discount_code_trips')
    .delete()
    .eq('discount_code_id', codeId);

  if (error) {
    console.error('[upsertDiscountCode] Error deleting old trip relationships:', error);
  }
}

async function createNewCode(
  codeData: ReturnType<typeof buildDiscountCodeData>,
): Promise<UpsertDiscountCodeResult> {
  const { data, error } = await getSupabaseAdmin()
    .from('discount_codes')
    .insert({ ...codeData, used_count: 0 })
    .select()
    .single();

  if (error) {
    if (isDuplicateCodeError(error.message, error.code)) {
      return { success: false, error: DUPLICATE_CODE_ERROR };
    }
    return { success: false, error: `Database error: ${error.message}` };
  }

  if (!data) {
    return { success: false, error: 'Fout bij aanmaken van kortingscode' };
  }

  return { success: true, data: data as DiscountCode };
}

async function insertTripRelationships(discountCodeId: string, tripIds: string[]): Promise<void> {
  const relationships = tripIds.map((tripId) => ({
    discount_code_id: discountCodeId,
    trip_id: tripId,
  }));

  const { error } = await getSupabaseAdmin().from('discount_code_trips').insert(relationships);

  if (error) {
    console.error('[upsertDiscountCode] Error creating trip relationships:', error);
  }
}

interface UpsertParams {
  data: DiscountCodeFormData;
  organizationId: string;
  codeId?: string;
}

async function executeUpsert(
  validatedData: z.infer<typeof DiscountCodeFormSchema>,
  params: UpsertParams,
): Promise<UpsertDiscountCodeResult> {
  const codeData = buildDiscountCodeData({
    validatedData,
    organizationId: params.organizationId,
  });

  const result = params.codeId
    ? await updateExistingCode(codeData, params.codeId)
    : await createNewCode(codeData);

  if (!result.success || !result.data) {
    return result;
  }

  const hasTripIds = !validatedData.applies_to_all_trips && validatedData.trip_ids?.length;
  if (hasTripIds) {
    await insertTripRelationships(result.data.id, validatedData.trip_ids!);
  }

  revalidatePath(DISCOUNT_CODES_PATH);
  return result;
}

export async function upsertDiscountCode(params: UpsertParams): Promise<UpsertDiscountCodeResult> {
  try {
    const validatedData = DiscountCodeFormSchema.parse(params.data);

    const organizer = await getAuthenticatedOrganizer(params.organizationId);
    if (!organizer) {
      return { success: false, error: 'Niet geautoriseerd' };
    }

    if (!canAccessOrganization(organizer, params.organizationId)) {
      return {
        success: false,
        error: 'Je kunt alleen kortingscodes van je eigen organisatie beheren',
      };
    }

    return executeUpsert(validatedData, params);
  } catch (error: unknown) {
    if (error instanceof z.ZodError) {
      return { success: false, error: error.issues[0]?.message || 'Validatiefout' };
    }
    console.error('[upsertDiscountCode] Unexpected error:', error);
    const message =
      error instanceof Error ? error.message : 'Er is een onverwachte fout opgetreden';
    return { success: false, error: message };
  }
}
