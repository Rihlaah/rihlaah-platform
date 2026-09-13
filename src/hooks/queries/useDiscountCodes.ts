'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import {
  deleteDiscountCode,
  getDiscountCodes,
  upsertDiscountCode,
} from '@/lib/actions/organizer/discount-codes';
import { queryKeys, staleTimes } from '@/lib/query-keys';

import type { DiscountCodeFormData } from '@/lib/types';

// --- Read/write helpers (unwrap the server-action result envelopes) ---

async function fetchDiscountCodes(organizationId: string) {
  const result = await getDiscountCodes(organizationId);
  if (!result.success) {
    throw new Error(result.error || 'Fout bij ophalen van kortingscodes');
  }
  return result.data ?? [];
}

interface UpsertDiscountCodeVars {
  data: DiscountCodeFormData;
  organizationId: string;
  codeId?: string;
}

async function upsertDiscountCodeOrThrow(vars: UpsertDiscountCodeVars) {
  const result = await upsertDiscountCode(vars.data, vars.organizationId, vars.codeId);
  if (!result.success) {
    throw new Error(result.error || 'Fout bij opslaan van kortingscode');
  }
  return result;
}

async function deleteDiscountCodeOrThrow(vars: { codeId: string; organizationId: string }) {
  const result = await deleteDiscountCode(vars.codeId, vars.organizationId);
  if (!result.success) {
    throw new Error(result.error || 'Fout bij verwijderen van kortingscode');
  }
  return result;
}

// --- Query hook ---

/** Discount codes (with trips + usage totals) for one org. */
export function useDiscountCodes(organizationId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.discountCodes.list(organizationId ?? ''),
    queryFn: () => fetchDiscountCodes(organizationId!),
    enabled: Boolean(organizationId),
    staleTime: staleTimes.standard,
  });
}

// --- Mutation hooks ---

/** Create or update a discount code. */
export function useUpsertDiscountCode() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: UpsertDiscountCodeVars) => upsertDiscountCodeOrThrow(vars),
    onSuccess: (_data, vars) =>
      queryClient.invalidateQueries({
        queryKey: queryKeys.discountCodes.list(vars.organizationId),
      }),
  });
}

/** Delete a discount code. */
export function useDeleteDiscountCode() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { codeId: string; organizationId: string }) =>
      deleteDiscountCodeOrThrow(vars),
    onSuccess: (_data, vars) =>
      queryClient.invalidateQueries({
        queryKey: queryKeys.discountCodes.list(vars.organizationId),
      }),
  });
}
