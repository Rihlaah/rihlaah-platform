'use server';

import { getBookingsByDiscountCode as getBookings } from '@/lib/services/discount/discount-code-bookings';
import { deleteDiscountCode as deleteCode } from '@/lib/services/discount/discount-code-deleter';
import { getDiscountCodes as getCodes } from '@/lib/services/discount/discount-code-fetcher';
import { upsertDiscountCode as upsertCode } from '@/lib/services/discount/discount-code-upsert';

import type { DiscountCodeFormData } from '@/lib/types';

export async function getDiscountCodes(organisatieId: string) {
  return getCodes(organisatieId);
}

export async function upsertDiscountCode(
  data: DiscountCodeFormData,
  organisatieId: string,
  codeId?: string,
) {
  return upsertCode({ data, organisatieId, codeId });
}

export async function getBookingsByDiscountCode(discountCodeId: string, organisatieId: string) {
  return getBookings(discountCodeId, organisatieId);
}

export async function deleteDiscountCode(codeId: string, organisatieId: string) {
  return deleteCode(codeId, organisatieId);
}
